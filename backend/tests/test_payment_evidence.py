from io import BytesIO
from time import monotonic
from unittest.mock import AsyncMock, Mock

from fastapi.testclient import TestClient
from PIL import Image
import pytest

from app.sarvam import payment_evidence
from app.sarvam.scans import scans
from bachatcopilot.api import app


SMS = "INR 1,324.50 debited via UPI to PEEPAL TWO-WHEELER WORKSHOP on 2024-12-26. UPI Ref 123456789012"


@pytest.fixture
def invoice_ids(monkeypatch):
    for key in ("revised-first", "revised-second"):
        monkeypatch.setitem(scans, key, {
            "revision": 3, "status": "ready", "expires": monotonic() + 60,
            "document": {"document_kind": "invoice", "printed_total_paise": 132450,
                         "merchant": "Peepal Two-Wheeler Workshop", "document_date": "2024-12-26"},
        })
    return "/api/scans/revised-first/payment", "/api/scans/revised-second/payment"


def test_sms_evidence_confirmation_idempotence_and_cross_invoice_duplicate(invoice_ids):
    first, second = invoice_ids
    with TestClient(app) as client:
        good = client.post(first + "/sms", json={"text": SMS, "revision": 3}).json()
        concurrent = client.post(second + "/sms", json={"text": SMS, "revision": 3}).json()
        assert good["status"] == "ready_to_confirm"
        confirm = {"candidate_id": good["candidate_id"], "revision": 3}
        assert client.get(first, params={"revision": 3}).json() is None
        assert client.post(first + "/confirm", json=confirm).json()["status"] == "evidence_matched"
        assert client.post(first + "/confirm", json=confirm).status_code == 200
        assert client.post(second + "/confirm", json={
            "candidate_id": concurrent["candidate_id"], "revision": 3,
        }).status_code == 409
        assert client.post(second + "/sms", json={"text": SMS, "revision": 3}).json()["status"] == "duplicate"
        scan = client.get("/api/scans/revised-first").json()
        assert "payment_evidence" not in scan and "123456789012" not in str(scan)
        assert client.delete(first, params={"revision": 3}).status_code == 204
        assert client.get(first, params={"revision": 3}).json() is None


@pytest.mark.parametrize(("old", "replacement", "check"), [
    ("1,324.50", "1,320.50", "amount"),
    ("debited", "credited", "direction"),
    ("debited", "debited then reversed", "direction"),
    ("debited", "will be debited", "direction"),
    ("PEEPAL TWO-WHEELER WORKSHOP", "Another Workshop", "merchant"),
    ("2024-12-26", "2024-12-25", "date"),
    ("123456789012", "XXXXXXX89012", "reference"),
])
def test_sms_requires_all_checks(invoice_ids, old, replacement, check):
    with TestClient(app) as client:
        result = client.post(invoice_ids[0] + "/sms", json={"text": SMS.replace(old, replacement), "revision": 3}).json()
        assert result["status"] == "needs_review"
        assert not result["checks"][check]


def test_scan_revision_invalidates_preview_and_confirmed_evidence(invoice_ids):
    first, _ = invoice_ids
    with TestClient(app) as client:
        good = client.post(first + "/sms", json={"text": SMS, "revision": 3}).json()
        scans["revised-first"]["revision"] = 4
        assert client.post(first + "/confirm", json={"candidate_id": good["candidate_id"], "revision": 3}).status_code == 409
        assert client.get(first, params={"revision": 4}).json() is None


def test_screenshot_declines_low_confidence_and_uses_verified_fields(invoice_ids, monkeypatch):
    payload = {"amount": 1324.50, "currency": "INR", "payee": "Peepal Two-Wheeler Workshop",
               "paid_on": "2024-12-26", "direction": "debit", "status": "successful", "reference": "123456789012"}
    annotations = {key: {"confidence": 0.99} for key in payload}
    annotations["direction"]["confidence"] = 0.5
    mock = AsyncMock(return_value=(payload, annotations, True))
    monkeypatch.setattr(payment_evidence, "make_client", Mock(return_value=Mock()))
    monkeypatch.setattr(payment_evidence, "extract_document", mock)
    image = BytesIO()
    Image.new("RGB", (20, 20), "white").save(image, "PNG")
    files = {"file": ("receipt.png", image.getvalue(), "image/png")}
    with TestClient(app) as client:
        result = client.post(invoice_ids[0] + "/screenshot", data={"revision": 3}, files=files).json()
        assert not result["checks"]["direction"]
        assert result["status"] == "needs_review"
        annotations["direction"]["confidence"] = 0.99
        result = client.post(invoice_ids[0] + "/screenshot", data={"revision": 3}, files=files).json()
        assert result["status"] == "ready_to_confirm"
        assert all(result["checks"].values())
