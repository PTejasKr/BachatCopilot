from fastapi.testclient import TestClient
from contextlib import contextmanager

import httpx

from bachatcopilot import buy_smart
from bachatcopilot.api import app


client = TestClient(app)
PRODUCT_ID = "COMABCDEFGHIJ123"
URL = "https://www.flipkart.com/example/p/itm123?pid=" + PRODUCT_ID


def test_only_exact_supported_listing_can_trigger_lookup(monkeypatch):
    def fail_if_called(*args, **kwargs):
        raise AssertionError("The app must not fetch a pasted site")

    monkeypatch.setattr(buy_smart.httpx, "stream", fail_if_called)
    monkeypatch.delenv("FLIPKART_AFFILIATE_TOKEN", raising=False)
    for url in ["https://www.flipkart.com.example.org/a/p/itm12?pid=" + PRODUCT_ID,
                "https://fake@www.flipkart.com/example/p/itm123?pid=" + PRODUCT_ID,
                "https://www.flipkart.com/search?pid=" + PRODUCT_ID, URL + "&pid=COMOTHER456"]:
        assert client.post("/api/buy-smart/listing", json={"url": url}).json() == {"status": "unsupported"}
    assert client.post("/api/buy-smart/listing", json={"url": URL}).json() == {"status": "unconfigured"}


def test_flipkart_lookup_checks_product_and_uses_ordinary_selling_price(monkeypatch):
    monkeypatch.setenv("FLIPKART_AFFILIATE_ID", "test-affiliate")
    monkeypatch.setenv("FLIPKART_AFFILIATE_TOKEN", "test-token")
    attributes = {"title": "Wireless Mouse", "inStock": True, "productUrl": URL + "&affid=test-affiliate",
                  "sellingPrice": {"amount": 699.25, "currency": "INR"}, "maximumRetailPrice": {"amount": 999}}

    @contextmanager
    def stream(method, url, **kwargs):
        assert method == "GET" and url == buy_smart.FLIPKART_API
        assert kwargs["params"] == {"id": PRODUCT_ID}
        assert kwargs["follow_redirects"] is False
        data = {"productBaseInfo": {"productIdentifier": {"productId": PRODUCT_ID}, "productAttributes": attributes}}
        yield httpx.Response(200, json=data, request=httpx.Request(method, url))

    monkeypatch.setattr(buy_smart.httpx, "stream", stream)
    response = client.post("/api/buy-smart/listing", json={"url": URL}).json()
    assert response["status"] == "found"
    assert response["offer"]["price_paise"] == 69925
    assert response["offer"]["stock"] == "listed"
    assert response["offer"]["url"].endswith("affid=test-affiliate")
    attributes["productUrl"] = URL.replace(PRODUCT_ID, "COMWRONGPRODUCT")
    assert client.post("/api/buy-smart/listing", json={"url": URL}).json() == {"status": "unavailable"}


def test_sarvam_suggestions_use_grounded_amounts_and_excerpts(monkeypatch):
    monkeypatch.setattr(buy_smart, "make_client", lambda: object())
    output = {"price": "₹749", "delivery": "free delivery", "model": "EP-T2510NBNGIN", "warranty": "one year"}
    monkeypatch.setattr(buy_smart, "complete", lambda *args: output)
    transcript = "EP-T2510NBNGIN ₹7490; this is not free delivery."
    response = client.post("/api/buy-smart/suggest", json={"transcript": transcript}).json()
    assert response["price_paise"] is None
    assert response["delivery_paise"] is None
    assert response["excerpts"]["warranty"] == ""

    transcript = "EP-T2510NBNGIN ₹749 with one year warranty.\nfree delivery"
    response = client.post("/api/buy-smart/suggest", json={"transcript": transcript}).json()
    assert response["price_paise"] == 74900
    assert response["delivery_paise"] == 0
    assert response["excerpts"]["model"] == "EP-T2510NBNGIN"


def test_shopping_voice_sample_does_not_create_expense():
    response = client.post("/api/ledger/voice-log", data={"purpose": "shopping", "sample": "true"}).json()
    assert response["mode"] == "sample" and response["expense"] is None
    assert "EP-T2510NBNGIN" in response["transcript"]
