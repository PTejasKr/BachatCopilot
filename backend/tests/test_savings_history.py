import json
from datetime import date
from time import monotonic

import pytest
from fastapi.testclient import TestClient

from app.sarvam import payment_evidence
from app.sarvam.scans import scans
from bachatcopilot.api import app
from bachatcopilot.common import ROOT


FIXTURES = ROOT / "fixtures/phase1-validation"
ORIGINALS = json.loads((FIXTURES / "expected.json").read_text(encoding="utf8"))
REVISIONS = json.loads((FIXTURES / "revised-expected.json").read_text(encoding="utf8"))
MERCHANTS = {
    "scooter-estimate": "PEEPAL TWO-WHEELER WORKSHOP",
    "ac-quote": "MONSOON COOLING SERVICES",
    "retail-invoice": "PIPAL STATIONERY SUPPLY",
}


@pytest.mark.parametrize("slug", ORIGINALS)
def test_saved_case_requires_confirmed_payment_and_preserves_signed_amount(slug, monkeypatch):
    monkeypatch.setattr(payment_evidence, "match_invoice",
                        lambda doc, fields: evaluate_match(doc, fields, as_of=date(2026, 12, 27)))
    original_id, revised_id = f"{slug}-before", f"{slug}-after"
    for key, manifest, day in ((original_id, ORIGINALS, "26"), (revised_id, REVISIONS, "27")):
        fixture = manifest[slug]
        lines = [{"id": f"line-{i}", "confidence_bps": 10000,
                  "amount_only": row["unit_paise"] is None, **row} for i, row in enumerate(fixture["lines"])]
        doc = {
            "domain": "general", "currency": "INR", "document_kind": "invoice",
            "merchant": MERCHANTS[slug], "document_date": f"2026-12-{day}", "lines": lines,
            "printed_total_paise": fixture["total_paise"], "printed_total_confidence_bps": 10000,
            "adjustments": [{**item, "confidence_bps": 10000} for item in fixture["adjustments"]],
        }
        monkeypatch.setitem(scans, key, {"scan_id": key, "revision": 1, "status": "ready",
                            "document": doc, "expires": monotonic() + 60, "upload_fingerprint": f"file-{key}"})
    path = f"/api/scans/{revised_id}/payment"
    selection = {"original_id": original_id, "revised_id": revised_id, "original_revision": 1, "revised_revision": 1}
    with TestClient(app) as client:
        assert client.post(path + "/history-entry", json=selection).status_code == 409
        sms = (FIXTURES / f"{slug}-payment-sms.txt").read_text(encoding="utf8")
        candidate = client.post(path + "/sms", json={"text": sms, "revision": 1}).json()
        assert candidate["status"] == "ready_to_confirm"
        assert client.post(path + "/history-entry", json=selection).status_code == 409
        confirm = client.post(path + "/confirm", json={"revision": 1, "candidate_id": candidate["candidate_id"]})
        assert confirm.status_code == 200
        response = client.post(path + "/history-entry", json=selection)
        assert response.status_code == 200
        result = response.json()
        assert result["original"]["total_paise"] == ORIGINALS[slug]["total_paise"]
        assert result["revised"]["total_paise"] == result["payment"]["amount_paise"] == REVISIONS[slug]["total_paise"]
        assert result["delta_paise"] == result["revised"]["total_paise"] - result["original"]["total_paise"]
        assert len(result["id"]) == 64 and "reference" not in result["payment"]
        assert client.post(path + "/history-entry", json=selection).json()["id"] == result["id"]
        scans[revised_id]["revision"] = 2
        assert client.post(path + "/history-entry", json=selection).status_code == 409


evaluate_match = payment_evidence.match_invoice
