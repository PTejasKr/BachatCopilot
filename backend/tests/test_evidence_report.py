from datetime import date
from io import BytesIO
import json
from time import monotonic

from fastapi.testclient import TestClient
from pypdf import PdfReader
import pytest

from app.sarvam import payment_evidence
from app.sarvam.scans import scans
from bachatcopilot.api import app
from bachatcopilot.common import ROOT


FIXTURES = ROOT / "fixtures/phase1-validation"
ORIGINALS = json.loads((FIXTURES / "expected.json").read_text(encoding="utf8"))
REVISIONS = json.loads((FIXTURES / "revised-expected.json").read_text(encoding="utf8"))
EXPECTED_CHANGES = {"scooter-estimate": "-357.00", "ac-quote": "-150.00", "retail-invoice": "+11.80"}
MERCHANTS = {
    "scooter-estimate": "PEEPAL TWO-WHEELER WORKSHOP",
    "ac-quote": "MONSOON COOLING SERVICES",
    "retail-invoice": "PIPAL STATIONERY SUPPLY",
}
PRIVATE_TEXT = "Kavya Private Name | 411122223333 | kavya@bank | 28 Private Street"


def fixture_scans(slug, *, private_text=False):
    result = {}
    for side, expected, day in (("original", ORIGINALS[slug], "26"), ("revised", REVISIONS[slug], "27")):
        scan_id = f"{slug}-{side}"
        rows = [{"id": f"line-{i}", "confidence_bps": 10000,
                 "amount_only": row["unit_paise"] is None, **row} for i, row in enumerate(expected["lines"])]
        if private_text:
            rows[0]["description"] += " " + PRIVATE_TEXT
        doc = {
            "domain": "general", "currency": "INR", "document_kind": "invoice" if side == "revised" else "estimate",
            "merchant": MERCHANTS[slug], "document_date": f"2026-12-{day}", "lines": rows,
            "printed_total_paise": expected["total_paise"], "printed_total_confidence_bps": 10000,
            "adjustments": [{**item, "confidence_bps": 10000} for item in expected["adjustments"]],
        }
        result[scan_id] = {"scan_id": scan_id, "revision": 1, "status": "ready",
                           "document": doc, "expires": monotonic() + 60}
    return result


def export_fixture(client, slug, *, match):
    original, revised = f"{slug}-original", f"{slug}-revised"
    payment = f"/api/scans/{revised}/payment"
    if match:
        sms = (FIXTURES / f"{slug}-payment-sms.txt").read_text(encoding="utf8")
        candidate = client.post(payment + "/sms", json={"text": sms, "revision": 1}).json()
        assert candidate["status"] == "ready_to_confirm"
        client.post(payment + "/confirm", json={"revision": 1, "candidate_id": candidate["candidate_id"]}).raise_for_status()
    return client.post(f"/api/scans/{revised}/evidence-report", json={
        "original_id": original, "revised_id": revised, "original_revision": 1, "revised_revision": 1,
        "links": {"scooter-estimate": {"line-0": "line-0"},
                  "retail-invoice": {"line-1": "line-1"}}.get(slug, {}),
    })


@pytest.mark.parametrize("slug", ORIGINALS)
def test_pdf_export_is_redacted_and_reconciled(slug, monkeypatch):
    evaluate = payment_evidence.match_invoice
    monkeypatch.setattr(payment_evidence, "match_invoice",
                        lambda doc, fields: evaluate(doc, fields, as_of=date(2026, 12, 27)))
    for key, state in fixture_scans(slug, private_text=True).items():
        monkeypatch.setitem(scans, key, state)
    with TestClient(app) as client:
        pending = export_fixture(client, slug, match=False)
        assert pending.status_code == 200
        pending_text = PdfReader(BytesIO(pending.content)).pages[0].extract_text()
        assert "No confirmed payment match" in pending_text
        report = export_fixture(client, slug, match=True)
        assert report.status_code == 200
        assert report.headers["content-type"] == "application/pdf"
        assert report.headers["content-disposition"].startswith("attachment")
        assert report.headers["cache-control"] == "no-store"
        reader = PdfReader(BytesIO(report.content))
        extracted = "\n".join(page.extract_text() for page in reader.pages)
        assert "Evidence matched / Bank SMS" in extracted
        assert "Original estimate / bill" in extracted and "Revised invoice / bill" in extracted
        assert EXPECTED_CHANGES[slug] in extracted
        for manifest in (ORIGINALS, REVISIONS):
            assert f'{manifest[slug]["total_paise"]/100:,.2f}' in extracted
            for row in manifest[slug]["lines"]:
                assert f'{row["line_paise"]/100:,.2f}' in extracted
        for secret in (MERCHANTS[slug], "Kavya", "411122223333", "kavya@bank", "Private Street",
                       "63458027139", f"{slug}-original", "2026-12-27"):
            assert secret not in extracted and secret not in str(reader.metadata)
        assert all(not page.images for page in reader.pages)
        scans[f"{slug}-revised"]["revision"] = 2
        assert export_fixture(client, slug, match=False).status_code == 409
