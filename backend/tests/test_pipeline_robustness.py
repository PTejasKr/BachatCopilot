"""Comprehensive robustness tests across BachatCopilot backend pipelines."""

from contextlib import contextmanager
from datetime import date, datetime, timezone
from io import BytesIO
import json
from time import monotonic
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

from fastapi.testclient import TestClient
import httpx
from PIL import Image
import pytest

from app.sarvam import llm, payment_evidence, request_key, scans as scan_module
from app.sarvam.scans import scans
from bachatcopilot import assistant, buy_smart, common, reminders, translation
from bachatcopilot.api import app
from bachatcopilot.finance import Message


def _png_bytes(size=(16, 16)):
    buf = BytesIO()
    Image.new("RGB", size, "white").save(buf, "PNG")
    return buf.getvalue()


def test_ist_today_rolls_over_ahead_of_utc(monkeypatch):
    # 2026-12-27 19:30 UTC == 2026-12-28 01:00 IST
    class FixedDatetime(datetime):
        @classmethod
        def now(cls, tz=None):
            base = datetime(2026, 12, 27, 19, 30, tzinfo=timezone.utc)
            return base.astimezone(tz) if tz else base

    monkeypatch.setattr(common, "datetime", FixedDatetime)
    assert common.ist_today() == date(2026, 12, 28)


@pytest.mark.parametrize(("raw", "expected"), [
    ("2026-12-27", date(2026, 12, 27)),
    ("27-12-2026", date(2026, 12, 27)),
    ("27/12/2026", date(2026, 12, 27)),
    ("27-12-26", date(2026, 12, 27)),
    ("27/12/26", date(2026, 12, 27)),
    ("27-Dec-26", date(2026, 12, 27)),
    ("27 Dec, 2026", date(2026, 12, 27)),
    ("27 December 2026", date(2026, 12, 27)),
    ("32-12-2026", None),
    ("not-a-date", None),
    (None, None),
])
def test_payment_date_handles_common_indian_sms_formats(raw, expected):
    assert payment_evidence.payment_date(raw) == expected


@pytest.mark.parametrize("ref_text", [
    "UPI Ref 123456789012",
    "UPI Reference No.: 123456789012",
    "UPI/123456789012",
    "RRN: 123456789012",
    "UTR 123456789012",
    "Ref No. 123456789012",
])
def test_sms_fields_accepts_prefixed_12_digit_references(ref_text):
    msg = Message(text=f"INR 500.00 debited to Test Shop on 27-Dec-26. {ref_text}")
    fields = payment_evidence.sms_fields(msg)
    assert fields["reference"] == "123456789012"
    assert fields["paid_on"] == date(2026, 12, 27)
    assert fields["amount_paise"] == 50000


@pytest.mark.parametrize("bad_tail", [
    "Call 987654321012",
    "UPI Ref XXXXXXX89012",
    "UPI Ref 1234567890123",
    "status: RVS",
    "chargeback raised",
    "on hold",
])
def test_sms_fields_rejects_unanchored_refs_and_nonfinal_statuses(bad_tail):
    msg = Message(text=f"INR 500.00 debited to Test Shop on 2026-12-27. {bad_tail}")
    fields = payment_evidence.sms_fields(msg)
    assert fields.get("reference") is None or fields.get("direction") == "unknown"


def test_match_invoice_uses_ist_today_for_same_day_payment(monkeypatch):
    monkeypatch.setattr(payment_evidence, "ist_today", lambda: date(2026, 12, 28))
    doc = {"document_kind": "invoice", "printed_total_paise": 50000,
           "merchant": "Test Shop", "document_date": "2026-12-28"}
    fields = {"amount_paise": 50000, "currency": "INR", "payee": "Test Shop",
              "paid_on": date(2026, 12, 28), "direction": "debit", "status": "successful",
              "reference": "123456789012"}
    assert all(payment_evidence.match_invoice(doc, fields).values())


@pytest.mark.parametrize("bad_response", [
    SimpleNamespace(choices=[]),
    SimpleNamespace(choices=[SimpleNamespace(finish_reason="length", message=SimpleNamespace(content=None))]),
    SimpleNamespace(choices=[SimpleNamespace(finish_reason="stop", message=SimpleNamespace(content="not-json"))]),
    SimpleNamespace(choices=[SimpleNamespace(finish_reason="stop", message=SimpleNamespace(content='["a"]'))]),
    SimpleNamespace(choices=[SimpleNamespace(finish_reason="stop", message=SimpleNamespace(content='{"wrong": 1}'))]),
])
def test_llm_complete_rejects_malformed_provider_responses(bad_response):
    client = SimpleNamespace(chat=SimpleNamespace(completions_v2=lambda **_: bad_response))
    with pytest.raises(ValueError):
        llm.complete(client, "test_schema", "prompt", {"ok": {"type": "boolean"}}, 128)


def test_draft_openers_reserves_headroom_for_reasoning_tokens():
    captured = {}

    def fake_complete(**kwargs):
        captured.update(kwargs)
        props = kwargs["response_format"]["json_schema"]["schema"]["properties"]
        content = json.dumps({k: v["enum"][0] for k, v in props.items()})
        return SimpleNamespace(choices=[SimpleNamespace(finish_reason="stop", message=SimpleNamespace(content=content))])

    client = SimpleNamespace(chat=SimpleNamespace(completions_v2=fake_complete))
    result = llm.draft_openers(client)
    assert captured["max_tokens"] >= 512
    assert set(result) == {"en-IN_polite", "en-IN_firm", "hi-IN_polite", "hi-IN_firm"}


def test_run_scan_end_to_end_graceful_fallback_on_quota_error(monkeypatch):
    bill = {
        "domain": "two_wheeler", "document_kind": "estimate", "currency": "INR",
        "currency_assumed": False, "incomplete": False, "printed_total_paise": 65000,
        "printed_total_confidence_bps": 10000, "adjustments": [], "roundoff_paise": 0,
        "merchant": "Sample Garage", "document_date": "2026-12-27",
        "lines": [{"id": "l1", "description": "Scheduled service labour", "quantity": 1,
                   "unit_paise": 65000, "line_paise": 65000, "confidence_bps": 10000, "facts": {}}],
    }

    class QuotaError(Exception):
        status_code = 429

    monkeypatch.setattr(scan_module, "extract_bill", AsyncMock(return_value=bill))
    monkeypatch.setattr(scan_module, "crops", Mock(side_effect=RuntimeError("crop failed")))
    monkeypatch.setattr(scan_module, "map_rows", Mock(side_effect=QuotaError("rate limited")))
    scan = {"scan_id": "e2e-quota", "status": "processing", "mode": "live",
            "expires": monotonic() + 60, "trace": {"speech": {}}, "crops": {}}
    import asyncio
    asyncio.run(scan_module.run_scan(scan, object(), "estimate.png", _png_bytes(), "image/png", "en-IN"))
    assert scan["status"] == "ready"
    assert scan["trace"]["crops"] == "unavailable"
    assert scan["trace"]["mapping_fallback"] is True
    assert scan["scripts"]["en-IN"]["polite"]


def test_scan_speech_handles_missing_script_and_closes_failed_stream(monkeypatch):
    key = "speech-robust-scan"
    monkeypatch.setitem(scans, key, {
        "scan_id": key, "status": "ready", "mode": "live", "revision": 1,
        "expires": monotonic() + 60, "scripts": {}, "trace": {"speech": {}},
    })
    monkeypatch.setattr(scan_module, "make_client", lambda: object())
    with TestClient(app) as client:
        assert client.get(f"/api/scans/{key}/speech?language=en-IN&tone=polite").status_code == 409

        scans[key]["scripts"] = {"en-IN": {"polite": "Hello"}}
        closed = []

        def empty_stream(*args, **kwargs):
            try:
                if False:
                    yield b""
            finally:
                closed.append(True)

        monkeypatch.setattr(scan_module, "stream_audio", empty_stream)
        assert client.get(f"/api/scans/{key}/speech?language=en-IN&tone=polite").status_code == 502
        assert closed == [True]


def test_submit_scan_validation_and_capacity(monkeypatch):
    monkeypatch.setattr(scan_module, "make_client", lambda: object())
    monkeypatch.setattr(scan_module, "run_scan", AsyncMock(return_value=None))
    with TestClient(app) as client:
        assert client.post("/api/scans", files={"file": ("bad.txt", b"hello", "text/plain")}).status_code == 415
        assert client.post("/api/scans", files={"file": ("empty.png", b"", "image/png")}).status_code == 413
        for i in range(3):
            monkeypatch.setitem(scans, f"busy-{i}", {"status": "processing", "expires": monotonic() + 60})
        resp = client.post("/api/scans", files={"file": ("ok.png", _png_bytes(), "image/PNG; charset=binary")})
        assert resp.status_code == 429


def test_voice_log_reads_exact_bytes_when_file_size_missing(monkeypatch):
    captured = {}

    def transcribe(**kwargs):
        captured["size"] = len(kwargs["file"][1].read())
        return SimpleNamespace(transcript="Paid 240 for lunch")

    fake_client = SimpleNamespace(
        speech_to_text=SimpleNamespace(transcribe=transcribe),
        chat=SimpleNamespace(completions_v2=Mock(side_effect=RuntimeError("llm down"))),
    )
    monkeypatch.setattr(assistant, "make_client", lambda: fake_client)
    with TestClient(app) as client:
        resp = client.post("/api/ledger/voice-log", data={"purpose": "expense"},
                           files={"file": ("clip.webm", b"\x1a\x45\xdf\xa3data", "audio/webm")})
        assert resp.status_code == 200
        assert resp.json()["mode"] == "transcript_only"
        assert captured["size"] == 8
        empty = client.post("/api/ledger/voice-log", data={"purpose": "expense"},
                            files={"file": ("clip.webm", b"", "audio/webm")})
        assert empty.status_code == 422


def test_reminder_speech_closes_stream_on_error_and_selects_model(monkeypatch):
    monkeypatch.setattr(reminders, "make_client", lambda: object())
    seen = {}

    def good_stream(*args, **kwargs):
        seen["model"] = kwargs["model"]
        seen["speaker"] = kwargs["delivery"]["speaker"]
        yield b"mp3-chunk"

    monkeypatch.setattr(reminders, "stream_audio", good_stream)
    with TestClient(app) as client:
        assert client.post("/api/split/reminder/speech",
                           json={"text": "Pay via upi://pay?pa=a@b", "language": "en-IN"}).status_code == 422
        assert client.post("/api/split/reminder/speech",
                           json={"text": "Please send ₹180", "language": "te-IN"}).status_code == 200
        assert seen == {"model": "bulbul:v3", "speaker": "simran"}

        closed = []

        def failing_stream(*args, **kwargs):
            try:
                raise RuntimeError("boom")
                yield b""
            finally:
                closed.append(True)

        monkeypatch.setattr(reminders, "stream_audio", failing_stream)
        assert client.post("/api/split/reminder/speech",
                           json={"text": "Please send ₹180", "language": "hi-IN"}).status_code == 502
        assert closed == [True]


def test_translation_cache_isolation_pivot_and_fallbacks():
    calls = []

    def make_fake(prefix):
        def translate(**kwargs):
            calls.append((prefix, kwargs["source_language_code"], kwargs["target_language_code"]))
            return SimpleNamespace(translated_text=f"{prefix}:{kwargs['target_language_code']}:100")
        return SimpleNamespace(text=SimpleNamespace(translate=translate))

    translation.cache.clear()
    req = translation.Translation(text="Rent is 100.", source_language="hi-IN", target_language="te-IN")
    tok = request_key.set("key-one")
    try:
        r1 = translation.translate_text(req, make_fake("alpha"))
        r2 = translation.translate_text(req, make_fake("alpha"))
    finally:
        request_key.reset(tok)
    assert r1["mode"] == "live" and r1 == r2
    assert calls == [("alpha", "hi-IN", "en-IN"), ("alpha", "en-IN", "te-IN")]

    tok = request_key.set("key-two")
    try:
        r3 = translation.translate_text(req, make_fake("beta"))
    finally:
        request_key.reset(tok)
    assert r3["text"].startswith("beta:")
    assert len(calls) == 4

    long_req = translation.Translation(text="word " * 250, source_language="en-IN", target_language="hi-IN")
    assert translation.translate_text(long_req, make_fake("gamma"))["mode"] == "fallback"


def test_buy_smart_v1_upgrade_and_invalid_responses(monkeypatch):
    pid = "MOBABCDEFGHIJ123"
    url = f"https://www.flipkart.com/phone/p/itm1?pid={pid}"
    monkeypatch.setenv("FLIPKART_AFFILIATE_ID", "aff")
    monkeypatch.setenv("FLIPKART_AFFILIATE_TOKEN", "tok")

    def fake_stream(payload=None, status=200, raw=None):
        @contextmanager
        def _stream(method, target, **kwargs):
            if raw is not None:
                yield httpx.Response(status, content=raw, request=httpx.Request(method, target))
            else:
                yield httpx.Response(status, json=payload, request=httpx.Request(method, target))
        return _stream

    v1 = {"productBaseInfoV1": {
        "productId": pid, "title": "Phone", "inStock": True,
        "productUrl": f"http://www.flipkart.com/phone/p/itm1?pid={pid}&affid=aff",
        "flipkartSellingPrice": {"amount": 12999, "currency": "INR"},
    }}
    monkeypatch.setattr(buy_smart.httpx, "stream", fake_stream(v1))
    with TestClient(app) as client:
        found = client.post("/api/buy-smart/listing", json={"url": url}).json()
        assert found["status"] == "found"
        assert found["offer"]["url"].startswith("https://")
        assert found["offer"]["price_paise"] == 1299900

        v1["productBaseInfoV1"]["flipkartSellingPrice"]["amount"] = True
        assert client.post("/api/buy-smart/listing", json={"url": url}).json() == {"status": "unavailable"}

        monkeypatch.setattr(buy_smart.httpx, "stream", fake_stream(raw=b"x" * (600 * 1024)))
        assert client.post("/api/buy-smart/listing", json={"url": url}).json() == {"status": "unavailable"}
