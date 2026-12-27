"""Verify SDK boundaries, OCR review and the keyless API without paid requests."""

import asyncio
import json
from types import SimpleNamespace
from unittest.mock import Mock

from fastapi.testclient import TestClient

from app.sarvam.extract import extract_bill, normalize_bill
from app.sarvam.llm import complete, map_rows, scripts_for
from app.sarvam.prism import classify
from app.sarvam.scans import FIXTURE
from app.sarvam.tts import stream_audio
from bachatcopilot.api import app
from bachatcopilot.bills import analyze_bill


def annotation(confidence=0.99):
    return {"confidence": confidence, "sources": [{"page_num": 1, "region_norm": [0.1, 0.2, 0.3, 0.4]}]}


def test_extract_submission_and_field_annotations():
    provider = Mock()
    provider.doc_ai.extract.return_value.job_id = "job-test"
    provider.doc_ai.get_status.return_value.status = "completed"
    provider.doc_ai.get_results.return_value = SimpleNamespace(
        result={"items": [{"item_name": "Grip cover", "qty": 1, "amount": 154}], "printed_total": 154},
        annotations={"items": [{"item_name": annotation(), "qty": annotation(), "amount": annotation(0.2)}],
                     "printed_total": annotation()}, usage={"pages_total": 1},
    )
    trace = {}
    bill = asyncio.run(extract_bill(provider, "test.pdf", b"fixture", "application/pdf", "scan-test", "en-IN", trace))
    request = provider.doc_ai.extract.call_args.kwargs
    assert json.loads(request["schema"])["type"] == "object"
    assert request["idempotency_key"] == "scan-test"
    assert request["file"][0][::2] == ("test.pdf", "application/pdf")
    provider.doc_ai.get_results.assert_called_once_with(job_id="job-test")
    assert bill["lines"][0]["evidence"]["amount"] == {
        "confidence": 0.2, "page_num": 1, "bbox_norm": [0.1, 0.2, 0.3, 0.4],
    }
    assert analyze_bill(bill, [])["status"] == "review"
    assert trace["extract_usage"]["pages_total"] == 1


def test_null_amount_survives_to_review():
    bill = normalize_bill({"items": [{"item_name": "Grip", "qty": 1, "amount": None}]}, {})
    assert bill["lines"][0]["line_paise"] is None
    assert analyze_bill(bill, [])["proposed_paise"] is None


def test_prism_threshold_uses_probability():
    provider = Mock()
    provider.decisions.create.return_value.answers = {
        "a": SimpleNamespace(choice="optional_upsell", probabilities={"optional_upsell": 0.79}, confidence=0.99),
        "b": SimpleNamespace(choice="optional_upsell", probabilities={"optional_upsell": 0.92}, confidence=0.1),
    }
    results = classify(provider, [{"id": "a", "description": "One"}, {"id": "b", "description": "Two"}])
    request = provider.decisions.create.call_args.kwargs
    assert isinstance(request["state"], list)
    assert list(request["questions"]) == ["a", "b"]
    assert results["a"]["label"] == "unclear"
    assert results["b"]["label"] == "optional_upsell"


def test_explicitly_elective_polish_uses_alias_without_105b():
    provider = Mock()
    row = {"id": "a", "description": "Cosmetic polish (elective)", "facts": {}}
    map_rows(provider, [row])
    assert row["canonical_key"] == "cosmetic_polish"
    provider.chat.completions_v2.assert_not_called()


def test_105b_structured_response_and_bound_amounts(corpus):
    provider = Mock()
    provider.chat.completions_v2.return_value.choices = [
        SimpleNamespace(finish_reason="stop", message=SimpleNamespace(content='{"key":"unknown"}')),
    ]
    assert complete(provider, "mapping", "Map this.", {"key": {"type": "string"}}, 50) == {"key": "unknown"}
    request = provider.chat.completions_v2.call_args.kwargs
    assert request["reasoning_effort"] is None and request["max_tokens"] == 50
    assert request["response_format"]["json_schema"]["strict"]
    scripts = scripts_for({"status": "ready", "proposed_paise": 80400,
                           "findings": [{"action": "reference", "references": ["honda-grip-type2"]}]},
                          corpus, {"en-IN_firm": "Pay ₹9,000."})
    for variants in scripts.values():
        for line in variants.values():
            assert "₹54" in line and "₹804" in line and "₹9,000" not in line


def test_stream_timing_and_tone(monkeypatch):
    monkeypatch.delenv("SARVAM_TTS_MODEL", raising=False)
    provider = Mock()
    provider.text_to_speech.convert_stream.return_value = iter([b"", b"mp", b"3"])
    trace = {}
    assert b"".join(stream_audio(provider, "Could we review this?", "hi-IN", "firm", trace)) == b"mp3"
    request = provider.text_to_speech.convert_stream.call_args.kwargs
    assert request["speaker"] == "simran_enhi_banking_expressive"
    assert request["speech_sample_rate"] == 22050
    assert request["model"] == "bulbul:v4-flash" and request["enable_preprocessing"]
    assert request["language_code"] == "hi-IN"
    assert trace["status"] == "completed" and 0 <= trace["ttfb_ms"] <= trace["total_ms"]


def test_keyless_api_preserves_fixture(monkeypatch):
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    with TestClient(app) as client:
        assert client.get("/api/demos/activa-service").json()["analysis"]["proposed_paise"] == 80400
        start = client.post("/api/scans", files={"file": ("bill.pdf", FIXTURE.read_bytes(), "application/pdf")})
        assert start.status_code == 202 and start.json()["status"] == "processing"
        result = client.get("/api/scans/" + start.json()["scan_id"]).json()
        assert result["mode"] in {"offline_fixture", "live_replay"}
        assert result["status"] == "ready"
        assert client.post("/api/scans", files={"file": ("bill.pdf", b"other bill", "application/pdf")}).status_code == 503


def test_scan_choices_recalculate_without_provider_calls():
    with TestClient(app) as client:
        start = client.post("/api/scans", files={"file": ("sample.pdf", FIXTURE.read_bytes(), "application/pdf")})
        path = "/api/scans/" + start.json()["scan_id"]
        result = client.get(path).json()
        assert result["analysis"]["proposed_paise"] == 115400
        for actions, total in [
            ({"grip": "reference"}, 105400),
            ({"polish": "skip"}, 90400),
            ({"grip": "reference", "polish": "skip"}, 80400),
            ({}, 115400),
        ]:
            response = client.post(path + "/choices", json={"revision": result["revision"], "actions": actions})
            assert response.status_code == 200
            result = response.json()
            assert result["analysis"]["proposed_paise"] == total
            assert f"₹{total // 100:,}" in result["scripts"]["en-IN"]["polite"] or not actions
        for actions in [{"misc": "skip"}, {"unknown": "reference"}]:
            assert client.post(path + "/choices", json={"revision": result["revision"], "actions": actions}).status_code == 422
        assert client.post(path + "/choices", json={"revision": 0, "actions": {}}).status_code == 409


def test_generic_invoice_keeps_adjustments_and_flags_repeated_charges():
    data = {
        "domain": "general", "currency": "INR", "document_kind": "invoice",
        "items": [{"item_name": "Miscellaneous", "amount": 100}] * 2,
        "adjustments": [{"description": "GST", "kind": "charge", "amount": 36},
                        {"description": "Coupon", "kind": "discount", "amount": -6}],
        "printed_total": 230,
    }
    evidence = {key: annotation() for key in ("domain", "currency", "document_kind", "printed_total")}
    evidence["items"] = [{"item_name": annotation(), "amount": annotation()}] * 2
    evidence["adjustments"] = [{"kind": annotation(), "amount": annotation()}] * 2
    bill = normalize_bill(data, evidence)
    result = analyze_bill(bill, [])
    assert bill["domain"] == "general"
    assert result["status"] == "ready"
    assert result["proposed_paise"] == 23000
    assert all(len(finding["questions"]) == 2 for finding in result["findings"])
    data["printed_total"] = 231
    assert analyze_bill(normalize_bill(data, evidence), [])["proposed_paise"] is None
    evidence["adjustments"] = []
    assert analyze_bill(normalize_bill(data, evidence), [])["status"] == "review"


def test_catalog_matching_uses_new_exact_part_identifier(corpus, bike):
    from datetime import date
    from app.sarvam.llm import attach_part_identifiers

    grip = bike["lines"][1]
    grip["description"] = "Premium Seat Cover 08303K0PA10"
    grip["unit_paise"] = grip["line_paise"] = 64500
    bike["printed_total_paise"] += 49100
    attach_part_identifiers(bike["lines"], corpus)
    analysis = analyze_bill(bike, corpus, {"grip": "reference"}, as_of=date(2026, 12, 26))
    assert analysis["line_reductions_paise"]["reference"] == 10300
    assert analysis["findings"][1]["price_reference_id"] == "honda-seat-cover-premium-activa110"
    grip["facts"]["scope"] = "installed"
    assert analyze_bill(bike, corpus, as_of=date(2026, 12, 26))["findings"][1]["allowed_actions"] == ["keep"]


def test_independent_printed_unit_price_blocks_wrong_line_math():
    data = {"items": [{"item_name": "Filter", "qty": 2, "unit_price": 99, "amount": 200}],
            "printed_total": 200}
    evidence = {"items": [{key: annotation() for key in ("item_name", "qty", "unit_price", "amount")}],
                "printed_total": annotation()}
    result = analyze_bill(normalize_bill(data, evidence), [])
    assert "Line arithmetic differs on line-1" in result["issues"]
    assert result["proposed_paise"] is None


def test_ac_scan_uses_manufacturer_guidance(monkeypatch):
    from app.sarvam.scans import assess

    keys = ("domain", "equipment_brand", "currency", "document_kind", "printed_total")
    payload = {"domain": "ac", "equipment_brand": "LG", "currency": "INR",
               "document_kind": "estimate", "printed_total": 2500,
               "items": [{"item_name": "Gas refill", "amount": 2500}]}
    evidence = {key: annotation() for key in keys}
    evidence["items"] = [{"item_name": annotation(), "amount": annotation()}]
    scan = {"document": normalize_bill(payload, evidence), "trace": {}, "mode": "live"}
    monkeypatch.setattr("app.sarvam.scans.map_rows", Mock())
    monkeypatch.setattr("app.sarvam.scans.classify", Mock(return_value={}))
    monkeypatch.setattr("app.sarvam.scans.draft_openers", Mock(return_value={}))
    asyncio.run(assess(scan, Mock()))
    assert scan["status"] == "ready"
    assert scan["analysis"]["findings"][0]["references"] == ["lg-leak-check"]
    assert scan["analysis"]["findings"][0]["allowed_actions"] == ["keep"]


def test_review_recovers_missing_charge_and_removes_double_counted_adjustment(monkeypatch):
    from time import monotonic

    from app.sarvam.scans import scans
    from bachatcopilot.common import ROOT, read_json

    expected = read_json(ROOT / "fixtures/phase1-validation/revised-expected.json")["scooter-estimate"]
    rows = expected["lines"]
    extracted = [{**row, "id": f"line-{index}", "confidence_bps": 10000, "facts": {}}
                 for index, row in enumerate(rows)]
    # The pickup line is missing, and the miscellaneous line appeared again as a fee.
    extracted.pop(2)
    duplicate = {"kind": "unallocated_charge", "paise": 7250, "confidence_bps": 9900,
                 "description": "Miscellaneous workshop charge"}
    document = {"domain": "two_wheeler", "currency": "INR", "document_kind": "invoice",
                "lines": extracted, "adjustments": [duplicate],
                "printed_total_paise": expected["total_paise"], "printed_total_confidence_bps": 10000}
    response_before = analyze_bill(document, [])
    assert response_before["status"] == "review"
    scan_id = "review-missed-scooter-charge"
    monkeypatch.setitem(scans, scan_id, {"scan_id": scan_id, "revision": 0, "expires": monotonic() + 60,
                                       "mode": "live", "status": "review", "document": document, "trace": {}})
    payload = {"revision": 0, "lines": [{"id": "line-0", **rows[0]}, {"id": "line-1", **rows[1]},
                                     {"id": None, **rows[2]}, {"id": "line-3", **rows[3]}],
               "adjustments": [], "printed_total_paise": expected["total_paise"]}
    with TestClient(app) as client:
        path = "/api/scans/" + scan_id
        bad = {**payload, "lines": [{**payload["lines"][0], "id": "invented"}]}
        assert client.post(path + "/review", json=bad).status_code == 422
        assert client.post(path + "/review", json=payload).status_code == 202
        saved = client.get(path).json()
        assert saved["status"] == "ready"
        assert saved["analysis"]["computed_paise"] == 132450
        assert saved["document"]["adjustments"] == []
        manual_row = saved["document"]["lines"][2]
        assert manual_row["id"].startswith("manual-")
        assert manual_row["added_in_review"] and manual_row["facts"] == {}
        assert saved["original_document"]["adjustments"] == [duplicate]
        assert len(saved["original_document"]["lines"]) == 3
        assert client.post(path + "/review", json=payload).status_code == 409


def test_review_removes_duplicate_line_and_adds_missing_discount(monkeypatch):
    from time import monotonic

    from app.sarvam.scans import scans

    line = {"id": "first", "description": "Service labour", "quantity": 1, "unit_paise": 20000,
            "line_paise": 20000, "confidence_bps": 10000, "facts": {}}
    document = {"domain": "general", "currency": "INR", "lines": [line, {**line, "id": "duplicate"}],
                "adjustments": [], "printed_total_paise": 18000, "printed_total_confidence_bps": 10000}
    scan_id = "review-duplicate-line"
    monkeypatch.setitem(scans, scan_id, {"scan_id": scan_id, "revision": 1, "expires": monotonic() + 60,
                                       "mode": "live", "status": "review", "document": document, "trace": {}})
    payload = {"revision": 1, "lines": [line], "adjustments": [
        {"source_index": None, "kind": "unallocated_discount", "description": "Printed coupon", "paise": 2000}
    ], "printed_total_paise": 18000}
    with TestClient(app) as client:
        path = "/api/scans/" + scan_id
        assert client.post(path + "/review", json=payload).status_code == 202
        saved = client.get(path).json()
        assert saved["status"] == "ready"
        assert saved["analysis"]["computed_paise"] == 18000
        assert [row["id"] for row in saved["document"]["lines"]] == ["first"]
        assert saved["document"]["adjustments"][0]["added_in_review"] is True


def test_upload_checks_distinct_invoice_numbers_locally(monkeypatch):
    from io import BytesIO

    from reportlab.pdfgen.canvas import Canvas

    def invoice_pdf(numbers):
        stream = BytesIO()
        pdf = Canvas(stream)
        for number in numbers:
            pdf.drawString(180, 760, number)
            pdf.drawString(25, 760, "Tax invoice number:")
            pdf.drawString(25, 722, "INR 100.00")
            pdf.showPage()
        pdf.save()
        return stream.getvalue()

    from app.sarvam.scans import check_upload

    check_upload(invoice_pdf(["ABC-12345", "ABC-12345"]), "application/pdf")
    monkeypatch.setattr("app.sarvam.scans.make_client", lambda: object())
    with TestClient(app) as client:
        response = client.post("/api/scans", files={
            "file": ("packet.pdf", invoice_pdf(["ABC-12345", "XYZ-98765"]), "application/pdf"),
        })
    assert response.status_code == 422
    assert response.json()["detail"] == "This PDF contains different invoice numbers. Upload each invoice separately."
