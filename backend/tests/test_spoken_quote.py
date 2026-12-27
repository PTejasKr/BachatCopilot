from time import monotonic
from types import SimpleNamespace
from unittest.mock import Mock

from fastapi.testclient import TestClient
import pytest

from app.sarvam.scans import scans
from bachatcopilot.api import app
from bachatcopilot import spoken_quote


@pytest.fixture
def reviewed_scan(monkeypatch):
    key = "spoken-quote-review-scan"
    monkeypatch.setitem(scans, key, {
        "revision": 4, "status": "ready", "expires": monotonic() + 60,
        "document": {"currency": "INR", "printed_total_paise": 245000, "lines": [
            {"id": "parts", "description": "Parts", "line_paise": 95000},
        ]},
    })
    return f"/api/scans/{key}/spoken-quote"


def quote(**changes):
    return {
        "revision": 4, "transcript": "The workshop quoted ₹1,500 including parts and taxes.",
        "quote_excerpt": "quoted ₹1,500 including parts and taxes",
        "included_excerpt": "including parts and taxes", "lower": "1500",
        "quote_kind": "fixed", "speaker": "recap", "basis": "same_scope",
        "confirmed": True, **changes,
    }


def test_scopes_and_sources_control_whether_amounts_are_comparable(reviewed_scan):
    with TestClient(app) as client:
        comparable = client.post(reviewed_scan, json=quote()).json()
        assert comparable["status"] == "above"
        assert comparable["difference_low_paise"] == comparable["difference_high_paise"] == 95000
        extra = client.post(reviewed_scan, json=quote(
            transcript="The workshop quoted ₹1,500 plus parts.", quote_excerpt="quoted ₹1,500 plus parts",
            included_excerpt="", excluded_excerpt="plus parts", basis="parts_extra",
        )).json()
        assert extra["status"] == "scope_review" and extra["difference_low_paise"] is None
        contradictory = quote(transcript="The workshop quoted ₹1,500 plus parts.",
                              quote_excerpt="quoted ₹1,500 plus parts", included_excerpt="")
        assert client.post(reviewed_scan, json=contradictory).status_code == 422
        uncertain = client.post(reviewed_scan, json=quote(speaker="unclear")).json()
        assert uncertain["status"] == "scope_review"


def test_ranges_and_review_validation(reviewed_scan):
    with TestClient(app) as client:
        interval = client.post(reviewed_scan, json=quote(
            transcript="The quote was ₹2,200 to ₹2,500, all inclusive.", quote_excerpt="₹2,200 to ₹2,500",
            included_excerpt="all inclusive", quote_kind="range", lower="2200", upper="2500",
        )).json()
        assert interval["status"] == "within"
        assert (interval["difference_low_paise"], interval["difference_high_paise"]) == (-5000, 25000)
        assert client.post(reviewed_scan, json=quote(quote_kind="range", upper="1000")).status_code == 422
        assert client.post(reviewed_scan, json=quote(confirmed=False)).status_code == 422
        assert client.post(reviewed_scan, json=quote(revision=3)).status_code == 409
        assert client.post(reviewed_scan, json=quote(quote_excerpt="invented excerpt")).status_code == 422
        assert client.post(reviewed_scan, json=quote(related_line_id="invalid")).status_code == 422


def test_suggestion_uses_only_verbatim_price_evidence(monkeypatch):
    monkeypatch.setattr(spoken_quote, "make_client", lambda: object())
    monkeypatch.setattr(spoken_quote, "complete", lambda *args: {
        "quote_excerpt": "quoted ₹1,500 including parts and taxes",
        "lower_amount_excerpt": "₹1,500", "upper_amount_excerpt": "₹10,000",
        "included_excerpt": "including parts", "excluded_excerpt": "invented exclusion",
    })
    with TestClient(app) as client:
        response = client.post("/api/spoken-quote/suggest", json={"transcript": quote()["transcript"]})
    assert response.status_code == 200
    result = response.json()
    assert result["lower_paise"] == 150000 and result["upper_paise"] is None
    assert result["excluded_excerpt"] == ""


def test_message_uses_reviewed_amounts_and_uses_scope_wording(reviewed_scan, monkeypatch):
    provider = Mock()
    provider.text.translate.return_value = SimpleNamespace(translated_text="Numeric injection ₹999")
    monkeypatch.setattr(spoken_quote, "make_client", lambda: provider)
    with TestClient(app) as client:
        tamil = client.post(reviewed_scan + "/message",
                            json=quote(language="ta-IN", tone="firm", related_line_id="parts")).json()
        assert tamil["language"] == "en-IN" and tamil["mode"] == "fallback"
        assert all(value in tamil["text"] for value in ("₹1,500", "₹2,450", "₹950"))
        assert "₹999" not in tamil["text"]
        hindi = client.post(reviewed_scan + "/message",
                            json=quote(language="hi-IN", basis="parts_extra")).json()
        assert hindi["language"] == "hi-IN" and "पुर्ज़े" in hindi["text"]
        assert "₹1,500" in hindi["text"] and "₹2,450" in hindi["text"]


def test_quote_voice_sample_is_explicit_and_has_no_expense():
    with TestClient(app) as client:
        data = client.post("/api/ledger/voice-log", data={"sample": "true", "purpose": "quote"}).json()
    assert data["mode"] == "sample" and "₹1,000" in data["transcript"]
    assert data["expense"] is None


def test_transient_suggestion_error_only_recovers_a_single_anchored_amount(monkeypatch):
    monkeypatch.setattr(spoken_quote, "make_client", lambda: object())
    monkeypatch.setattr(spoken_quote, "complete", Mock(side_effect=ValueError("unavailable")))
    with TestClient(app) as client:
        result = client.post("/api/spoken-quote/suggest", json={"transcript": "The workshop quoted ₹1,000."}).json()
        assert result["mode"] == "manual_review" and result["lower_paise"] == 100000
        interval = client.post("/api/spoken-quote/suggest", json={"transcript": "The workshop quoted ₹1,000 to ₹1,500."}).json()
        assert interval["lower_paise"] is None
        unrelated = client.post("/api/spoken-quote/suggest", json={"transcript": "I have ₹1,000 in my wallet."}).json()
        assert unrelated["lower_paise"] is None
