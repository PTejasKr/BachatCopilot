import pytest
from fastapi.testclient import TestClient

from app import sarvam
from bachatcopilot.api import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def configuration(monkeypatch):
    monkeypatch.setenv("APP_ACCESS_CODE", "test-code")
    monkeypatch.setenv("SARVAM_API_KEY", "server-test-key")
    monkeypatch.delenv("APP_ENV", raising=False)


def test_verify():
    for code, status in [("test-code", 200), ("wrong", 403), ("", 403)]:
        assert client.post("/api/access/verify", json={"code": code}).status_code == status


def test_access_check_requires_provider_success(monkeypatch):
    from types import SimpleNamespace
    import bachatcopilot.api as api

    def complete(**_kwargs):
        if sarvam.request_key.get() == "server-test-key":
            return SimpleNamespace(choices=[SimpleNamespace(finish_reason="length")])
        raise ValueError("Provider rejected the key")

    monkeypatch.setattr(api, "make_client", lambda: SimpleNamespace(chat=SimpleNamespace(completions_v2=complete)))
    assert client.post("/api/access/check", headers={"X-Access-Code": "wrong"}).status_code == 401
    failed = client.post("/api/access/check", headers={"X-Sarvam-Api-Key": "invalid-test-key"})
    assert failed.status_code == 503
    assert "invalid-test-key" not in failed.text
    connected = client.post("/api/access/check", headers={"X-Access-Code": "test-code"})
    assert connected.json() == {"connected": True}


def test_no_default_access_code_in_development(monkeypatch):
    monkeypatch.delenv("APP_ACCESS_CODE")
    assert client.post("/api/access/verify", json={"code": "bachat-dev"}).status_code == 403
    monkeypatch.setenv("APP_ENV", "development")
    assert client.post("/api/access/verify", json={"code": "bachat-dev"}).status_code == 403


@pytest.mark.parametrize(("headers", "expected"), [
    ({}, None),
    ({"X-Access-Code": "wrong"}, None),
    ({"X-Access-Code": "test-code"}, "server-test-key"),
    ({"X-Sarvam-Api-Key": "personal-test-key", "X-Access-Code": "test-code"}, "personal-test-key"),
])
def test_request_key_selection(monkeypatch, headers, expected):
    seen = []

    def provider(api_subscription_key, timeout):
        seen.append(api_subscription_key)
        return None

    monkeypatch.setattr(sarvam, "SarvamAI", provider)
    body = {"text": "Rent is ₹500.", "source_language": "en-IN", "target_language": "hi-IN"}
    response = client.post("/api/translate", json=body, headers=headers)
    assert response.status_code == 200
    assert response.json()["mode"] == "offline"
    assert seen == ([expected] if expected else [])
    client.post("/api/translate", json=body)
    assert seen == ([expected] if expected else [])


def test_live_scan_audio_needs_credentials_on_each_play(monkeypatch):
    from time import monotonic
    from app.sarvam import scans

    monkeypatch.setitem(scans.scans, "test-audio", {
        "status": "ready", "mode": "live", "expires": monotonic() + 60,
        "scripts": {"en-IN": {"polite": "Test response"}}, "trace": {"speech": {}},
    })
    seen = []
    monkeypatch.setattr(sarvam, "SarvamAI", lambda api_subscription_key, timeout: api_subscription_key)

    def audio(client, *args):
        seen.append(client)
        yield b"sample"

    monkeypatch.setattr(scans, "stream_audio", audio)
    path = "/api/scans/test-audio/speech"
    assert client.get(path, headers={"X-Sarvam-Api-Key": "personal-test-key"}).content == b"sample"
    assert client.get(path).status_code == 503
    assert client.get(path, headers={"X-Access-Code": "wrong"}).status_code == 503
    assert client.get(path, headers={"X-Access-Code": "test-code"}).content == b"sample"
    assert seen == ["personal-test-key", "server-test-key"]
