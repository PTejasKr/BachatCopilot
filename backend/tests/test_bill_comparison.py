from copy import deepcopy
from time import monotonic

from fastapi.testclient import TestClient
import pytest

from app.sarvam.scans import scans
from bachatcopilot.api import app
from bachatcopilot.bill_comparison import compare_documents
from bachatcopilot.bills import analyze_bill


def test_comparison_tracks_both_directions_and_confirmed_rename(bike):
    revised = deepcopy(bike)
    revised["lines"] = [line for line in revised["lines"] if line["id"] != "polish"]
    revised["lines"][0]["description"] = "Workshop service labour"
    revised["lines"][1].update(line_paise=5400, unit_paise=5400)
    revised["lines"].append({**revised["lines"][0], "id": "pickup", "description": "Pickup fee",
                              "line_paise": 7500, "unit_paise": 7500})
    revised["printed_total_paise"] = 87900
    result = compare_documents(bike, revised, {"labour": "labour"})
    assert result["delta_paise"] == -27500
    by_original = {line["original_id"]: line for line in result["lines"]}
    assert by_original["labour"]["match"] == "confirmed"
    assert by_original["grip"]["delta_paise"] == -10000
    assert by_original["polish"]["status"] == "original_only"
    assert by_original[None]["status"] == "revised_only"
    assert sum(line["delta_paise"] for line in result["lines"]) == result["delta_paise"]


def test_duplicate_charge_needs_explicit_pairing(bike):
    duplicate = {**bike["lines"][0], "id": "repeat"}
    bike["lines"].append(duplicate)
    bike["printed_total_paise"] += duplicate["line_paise"]
    revised = deepcopy(bike)
    revised["lines"].pop()
    revised["printed_total_paise"] -= duplicate["line_paise"]
    result = compare_documents(bike, revised, {})
    assert next(x for x in result["lines"] if x["original_id"] == "labour")["status"] == "original_only"
    assert compare_documents(bike, revised, {"labour": "labour"})["lines"][0]["match"] == "confirmed"
    with pytest.raises(ValueError, match="distinct"):
        compare_documents(bike, revised, {"labour": "labour", "repeat": "labour"})


def test_api_ignores_proposed_total_and_rejects_stale_documents(bike, monkeypatch):
    for key in ("first", "second"):
        monkeypatch.setitem(scans, key, {"document": deepcopy(bike), "status": "ready", "revision": 3,
                            "expires": monotonic() + 60, "analysis": analyze_bill(bike, [])})
    scans["first"]["analysis"]["proposed_paise"] = 80400
    payload = {"original_id": "first", "revised_id": "second", "original_revision": 3, "revised_revision": 3}
    with TestClient(app) as client:
        response = client.post("/api/bill-comparison", json=payload)
        assert response.status_code == 200
        assert response.json()["delta_paise"] == 0
        scans["second"]["revision"] = 4
        assert client.post("/api/bill-comparison", json=payload).status_code == 409
        scans["second"]["revision"] = 3
        scans["second"]["status"] = "review"
        assert client.post("/api/bill-comparison", json=payload).status_code == 409
