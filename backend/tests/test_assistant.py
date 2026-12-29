import re
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from bachatcopilot import assistant
from bachatcopilot.api import app

DAY = "2026-12-25"
client = TestClient(app)


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)


def context(personality="cfo", language="en-IN"):
    state = {"entries": [{"date": DAY, "category": "Food", "amount_paise": 700000}],
             "savings": {"activa": 35000}, "reviews": {}}
    return {"ledger_snapshot": state, "personality": personality, "language": language}


@pytest.mark.parametrize("amount", [False, "24500", 245.5, 0, -50])
def test_voice_rejects_invalid_paise(amount):
    with pytest.raises(ValidationError):
        assistant.VoiceExpense(merchant="Swiggy", category="Food", amount_paise=amount, note="", confidence=.9)


@pytest.mark.parametrize("amount,valid", [(24550, True), ("24550", False)])
def test_voice_route_validates_model_output(monkeypatch, amount, valid):
    def transcribe(**args):
        assert args["model"] == "saaras:v4"
        assert args["mode"] == "codemix" and "Swiggy" in args["keyterms"]
        assert args["file"][2] == "audio/webm"
        return SimpleNamespace(transcript="Paid 245 rupees and 50 paise to Swiggy")
    monkeypatch.setattr(assistant, "make_client", lambda: SimpleNamespace(speech_to_text=SimpleNamespace(transcribe=transcribe)))
    monkeypatch.setattr(assistant, "complete", lambda *args: {
        "merchant": "Swiggy", "category": "Food", "amount_paise": amount, "note": "", "confidence": .9})
    payload = client.post("/api/ledger/voice-log", files={"file": ("voice.webm", b"audio", "audio/webm")}).json()
    assert bool(payload["expense"]) == valid
    assert "Swiggy" in payload["transcript"]


def test_offline_voice_samples():
    expense = client.post("/api/ledger/voice-log", data={"sample": "true"}).json()
    question = client.post("/api/ledger/voice-log", data={"purpose": "assistant", "sample": "true"}).json()
    assert expense["mode"] == question["mode"] == "sample"
    assert expense["expense"]["amount_paise"] == 24550
    assert question["expense"] is None and "Shift" in question["transcript"]


def test_expense_batch_preserves_each_movement_and_returns_transcript_on_ambiguity(monkeypatch):
    monkeypatch.setattr(assistant, "make_client", object)
    text = "Coffee 80, lunch 300, and received 1,000 from Ananya"
    rows = [
        {"merchant": merchant, "kind": kind, "amount_paise": amount, "date": DAY,
         "category": "Food", "confidence": .9, "note": ""}
        for merchant, kind, amount in [("Coffee", "expense", 8000), ("Lunch", "expense", 30000),
                                       ("Ananya", "income", 100000)]
    ]
    monkeypatch.setattr(assistant, "complete", lambda *args: {"entries": rows})
    result = client.post("/api/ledger/expense-draft", json={"text": text, "batch": True})
    assert result.json()["entries"] == rows
    rows[1]["amount_paise"] = 0
    result = client.post("/api/ledger/expense-draft", json={"text": text, "batch": True})
    assert result.json() == {"transcript": text, "expense": None, "entries": [], "mode": "transcript_only"}


def test_batch_checks_each_stated_price_once(monkeypatch):
    monkeypatch.setattr(assistant, "make_client", object)
    row = {"merchant": "Cafe", "kind": "expense", "amount_paise": 50000,
           "date": DAY, "category": "Food", "confidence": .9, "note": ""}
    monkeypatch.setattr(assistant, "complete", lambda *args: {"entries": [row, row]})
    def draft(text):
        return client.post("/api/ledger/expense-draft", json={"text": text, "batch": True}).json()["entries"]
    assert draft("Log ₹500 at Cafe") == []
    assert draft("Cafe ₹500, taxi ₹250") == []
    assert draft("Cafe ₹500 and Cafe ₹500") == [row, row]


def test_typed_expense_review_with_and_without_sarvam(monkeypatch):
    transcript = "Spent ₹245.50 at Swiggy"
    offline_draft = client.post("/api/ledger/expense-draft", json={"text": transcript})
    assert offline_draft.json() == {"transcript": transcript, "expense": None, "mode": "transcript_only"}
    assert client.post("/api/ledger/expense-draft", json={"text": "  "}).status_code == 422

    monkeypatch.setattr(assistant, "make_client", object)
    monkeypatch.setattr(assistant, "complete", lambda *args: {
        "merchant": "Swiggy", "category": "Food", "amount_paise": 24550, "note": "", "confidence": .9})
    draft = client.post("/api/ledger/expense-draft", json={"text": transcript}).json()
    assert draft["transcript"] == transcript and draft["mode"] == "live"
    assert draft["expense"]["amount_paise"] == 24550


@pytest.mark.parametrize("message", [
    "Shift INR 5000 from Shopping to Food.", "Shift ₹100 from Food to Food.",
    "Set Food budget to -₹100.", "Set Food budget to ₹-100.",
])
def test_chat_filters_invalid_proposals(message):
    result = client.post("/api/assistant/chat", params={"day": DAY}, json={**context(), "message": message})
    assert result.status_code == 200
    assert result.json()["proposed_action"] is None


@pytest.mark.parametrize(("message","kind","food","shopping"), [
    ("Shift INR 500 from Shopping to Food.", "shift_budget", 600000, 150000),
    ("Shopping category से Food category में पाँच सौ रुपये shift कर दो।", "shift_budget", 600000, 150000),
    ("Shopping से Food में ₹५०० शिफ्ट कर दो।", "shift_budget", 600000, 150000),
    ("Set Food budget to ₹0.", "update_budget", 0, 200000),
])
def test_budget_approval(message, kind, food, shopping):
    params = {"day": DAY}
    ctx = context()
    proposal = client.post("/api/assistant/chat", params=params, json={**ctx, "message": message}).json()
    assert proposal["proposed_action"]["type"] == kind
    request = {"ledger_snapshot": ctx["ledger_snapshot"], "month": proposal["month"],
               "expected_limits": proposal["expected_limits"], "action": proposal["proposed_action"]}
    limits = client.post("/api/assistant/apply", params=params, json=request).json()["limits"]
    assert limits["Food"] == food and limits["Shopping"] == shopping
    request["ledger_snapshot"]["budgets"] = {proposal["month"]: limits}
    assert client.post("/api/assistant/apply", params=params, json=request).status_code == 409
    result = client.post("/api/ledger/summary", params=params, json=request["ledger_snapshot"]).json()
    assert result["categories"][0]["budget"] == food


def test_apply_rejects_bypassed_out_of_bounds_action():
    ctx = context()
    snapshot = ctx["ledger_snapshot"]
    proposal = client.post("/api/assistant/chat", params={"day": DAY}, json={**ctx, "message": "Budget?"}).json()
    request = {"ledger_snapshot": snapshot, "month": proposal["month"], "expected_limits": proposal["expected_limits"],
               "action": {"type": "shift_budget", "from_category": "Shopping", "to_category": "Food", "amount_paise": 200001}}
    assert client.post("/api/assistant/apply", params={"day": DAY}, json=request).status_code == 422
    request["action"] = {"type": "update_budget", "category": "Food", "new_limit_paise": -1}
    assert client.post("/api/assistant/apply", params={"day": DAY}, json=request).status_code == 422


def test_live_placeholder_uses_readable_confirmation(monkeypatch):
    monkeypatch.setattr(assistant, "make_client", lambda: object())
    monkeypatch.setattr(assistant, "complete", lambda *args: {
        "reply_text": "...", "speech_text": "...",
        "proposed_action": {"type": "shift_budget", "from_category": "Shopping",
                            "to_category": "Food", "amount_paise": 50000},
    })
    reply = client.post("/api/assistant/chat", params={"day": DAY},
                        json={**context(), "message": "Shift ₹500 from Shopping to Food."}).json()
    assert reply["proposed_action"]["amount_paise"] == 50000
    assert reply["speech_text"] == reply["reply_text"]
    assert "Move ₹500 from Shopping to Food?" in reply["speech_text"]


@pytest.mark.parametrize("language", ["en-IN", "hi-IN"])
def test_briefings_have_distinct_voices_and_grounded_numbers(language):
    results = [client.post("/api/assistant/briefing", params={"day": DAY},
                           json=context(tone, language)).json() for tone in assistant.PERSONALITY_VOICES]
    assert len({r["reply_text"] for r in results}) == 3
    assert len({r["delivery"]["pace"] for r in results}) == 3
    for result in results:
        text = result["speech_text"]
        assert len(re.split(r"[।.](?:\s+|$)", text)) == 4
        assert "₹350" in text and "₹1,500" in text and "Food" in text
        assert result["speech_id"] is None

@pytest.mark.parametrize("question", [
    "So can I get a headset of two thousand?",
    "Arey, I am asking that can I purchase a headset of ₹2000?",
    "Can I afford ₹2,000 headphones?",
])
def test_purchase_checks_month_and_category(question):
    ctx = context()
    ctx["ledger_snapshot"]["budgets"] = {"2026-12": {"Shopping": 70000}}
    data = client.post("/api/assistant/chat", params={"day": DAY}, json={**ctx, "message": question}).json()
    assert "₹1,300 over" in data["reply_text"]
    assert "₹19,700" in data["reply_text"]
    assert data["reply_text"] == data["speech_text"] and data["proposed_action"] is None


def test_price_followup_and_over_budget():
    ctx = context()
    ctx["recent"] = [{"question": "Can I buy a headset?", "answer": "What price?"}]
    data = client.post("/api/assistant/chat", params={"day": DAY}, json={**ctx, "message": "What about ₹30,000?"}).json()
    assert "headset" in data["reply_text"] and "₹7,000 over" in data["reply_text"]
    assert data["proposed_action"] is None


def test_failed_chat_does_not_repeat_briefing(monkeypatch):
    monkeypatch.setattr(assistant, "make_client", object)
    def unavailable(*args):
        raise ValueError()
    monkeypatch.setattr(assistant, "complete", unavailable)
    result = client.post("/api/assistant/chat", params={"day": DAY}, json={**context(), "message": "What did I spend on Food?"}).json()
    assert result["mode"] == "fallback" and "₹7,000" in result["reply_text"]
    assert "X-Ray" not in result["reply_text"]


def test_purchase_memory_across_turns_and_budget_change():
    ctx = context()
    ctx["ledger_snapshot"]["budgets"] = {"2026-12": {"Shopping": 20000}}
    for question in ("So can I purchase one headset around rupees 5000?",
                     "So I can purchase now.", "I already told you, can I purchase this headset?"):
        data = client.post("/api/assistant/chat", params={"day": DAY}, json={**ctx, "message": question}).json()
        assert "₹4,800 over" in data["reply_text"]
        assert data["purchase"] == {"item": "headset", "price": 500000}
        assert data["proposed_action"] is None
        ctx["purchase"] = data["purchase"]
    draft = client.post("/api/assistant/chat", json={**ctx, "message": "Log it"}).json()
    assert draft["task"] == "draft_purchase" and draft["purchase"]["price"] == 500000
    ctx["ledger_snapshot"]["budgets"]["2026-12"]["Shopping"] = 500000
    data = client.post("/api/assistant/chat", params={"day": DAY}, json={**ctx, "message": "Can I buy it now?"}).json()
    assert "last of your Shopping budget" in data["reply_text"]
    other = client.post("/api/assistant/chat", json={**ctx, "message": "Can I buy a phone?"}).json()
    assert other["purchase"]["price"] is None
    fresh = client.post("/api/assistant/chat", json={**context(), "message": "Can I buy this headset?"}).json()
    assert fresh["purchase"]["price"] is None


@pytest.mark.parametrize("question,task", [
    ("Split ₹600 among 3 friends", "split"), ("Add a savings goal", "goals"),
    ("Record income", "income"), ("Adjust my budget", "budget"), ("Open sharing", "sharing"),
    ("I spent ₹250 on tea", "expense"), ("Scan a receipt", "receipt"), ("Open settings", "settings"),
])
def test_workspace_requests_require_review(question, task):
    result = client.post("/api/assistant/chat", json={**context(), "message": question}).json()
    assert result["task"] == task
    assert result["ui_action"] is None and result["proposed_action"] is None


def test_sarvam_can_only_suggest_supported_tasks(monkeypatch):
    monkeypatch.setattr(assistant, "make_client", object)
    def choose(client, name, prompt, fields, *rest):
        assert "expense" in fields["tool"]["enum"]
        assert "proposed_action" not in fields
        return {"tool": "goals", "reply_text": "Already saved", "speech_text": "Already saved"}
    monkeypatch.setattr(assistant, "complete", choose)
    result = client.post("/api/assistant/chat", json={
        **context(), "message": "Put aside 2000 for a laptop", "suggest_tools": True}).json()
    assert result["task"] == "goals" and result["proposed_action"] is None
    assert "saved" not in result["reply_text"]


@pytest.mark.parametrize("message,expected", [
    ("How much can I spend today?", "₹3,285.71 per day"),
    ("What is my daily safe spend?", "₹3,285.71 per day"),
    ("What is my daily budget?", "₹3,285.71 per day"),
    ("आज कितना खर्च कर सकता हूँ?", "₹3,285.71"),
])
def test_daily_amount_includes_today_and_floors_paise(message, expected):
    language = "hi-IN" if "आज" in message else "en-IN"
    reply = client.post("/api/assistant/chat", params={"day": DAY},
                        json={**context(language=language), "message": message}).json()
    assert expected in reply["reply_text"] == reply["speech_text"]
    assert "₹23,000" in reply["reply_text"] and reply["proposed_action"] is None


def test_live_budget_narration_cannot_override_confirmed_amount(monkeypatch):
    monkeypatch.setattr(assistant, "make_client", object)
    monkeypatch.setattr(assistant, "complete", lambda *args: {
        "reply_text": "₹50,000 paise", "speech_text": "₹50,000",
        "proposed_action": {"type": "shift_budget", "from_category": "Shopping",
                            "to_category": "Food", "amount_paise": 50000},
    })
    result = client.post("/api/assistant/chat", params={"day": DAY},
                         json={**context(), "message": "Move ₹500 into Food out of Shopping."}).json()
    assert result["mode"] == "live"
    assert result["speech_text"] == result["reply_text"]
    assert "₹500 " in result["speech_text"] and "50,000" not in result["reply_text"]


def test_voice_price_follows_correction():
    recent = [{"question": message, "answer": "review"} for message in
              ["Can I purchase a headset for 5000 rupees?", "What about two thousand rupees instead?"]]
    result = client.post("/api/assistant/chat", params={"day": DAY},
                         json={**context(), "recent": recent, "message": "So can I purchase it now?"}).json()
    assert result["purchase"] == {"item": "headset", "price": 200000}


def test_greeting_returns_a_friendly_local_reply():
    result = client.post("/api/assistant/chat", params={"day": DAY},
                         json={**context(), "message": "Hello, what's up?", "suggest_tools": True}).json()
    assert result["mode"] == "local"
    assert "Want to check your budget" in result["reply_text"]
    assert result["proposed_action"] is None



@pytest.mark.parametrize("personality", ["cfo", "bestie", "roast"])
@pytest.mark.parametrize("language,message,expected_mode,reply_language", [
    ("en-IN", "What's up?", "local", "en-IN"),
    ("hi-IN", "बताओ मेरे budget के बारे में।", "ledger", "hi-IN"),
    ("te-IN", "తెలుగు రాదు.", "local", "en-IN"),
])
def test_conversation_and_budget_queries_get_spoken_answers(
        personality, language, message, expected_mode, reply_language, monkeypatch):
    monkeypatch.setattr(assistant, "make_client", lambda: object())

    def unexpected_model_call(*args, **kwargs):
        pytest.fail("This request should be answered without model routing")

    monkeypatch.setattr(assistant, "complete", unexpected_model_call)
    result = client.post("/api/assistant/chat", params={"day": DAY}, json={
        **context(personality, language), "message": message, "suggest_tools": True,
    }).json()
    assert result["mode"] == expected_mode
    assert result.get("task") is None
    assert assistant.speech_job(result["speech_id"])[2] == reply_language


def test_reply_voice_retries_with_fallback_model(monkeypatch):
    monkeypatch.setattr(assistant, "make_client", lambda: object())
    attempts = []

    def stream(*args, model, **kwargs):
        attempts.append(model)
        if model == "bulbul:v4-flash":
            raise RuntimeError("Provider unavailable before audio")
        yield b"sample mp3"

    monkeypatch.setattr(assistant, "stream_audio", stream)
    reply = client.post("/api/assistant/chat", json={**context("roast"), "message": "What's up?"}).json()
    response = client.get("/api/assistant/speech/" + reply["speech_id"])
    assert response.content == b"sample mp3"
    assert attempts == ["bulbul:v4-flash", "bulbul:v3"]


def test_missing_spoken_price_clears_old_quote():
    before = assistant.Purchase(item="headset", price=500000)
    unclear = assistant.purchase_turn(before, "What if it costs rupees instead?")
    assert unclear.item == "headset" and unclear.price is None
    assert assistant.purchase_turn(unclear, "Can I purchase it now?").price is None
    assert assistant.purchase_turn(unclear, "₹2000").price == 200000

@pytest.mark.parametrize("personality", ["cfo", "bestie", "roast"])
def test_short_voice_follow_up_uses_prior_monthly_context_across_languages(personality):
    payload = context(personality)
    payload["ledger_snapshot"]["entries"].append(
        {"date": DAY, "category": "Travel", "amount_paise": 12500}
    )
    recent = [{"question": "How much did I spend on food this month?",
               "answer": "You spent ₹7,000 on Food this month."}]
    for language, message in [("hi-IN", "और आने जाने पर"), ("te-IN", "రవాణా కుయంత."),
                              ("en-IN", "And food?")]:
        response = client.post("/api/assistant/chat", params={"day": DAY}, json={
            **payload, "language": language, "message": message, "recent": recent, "suggest_tools": True,
        })
        assert response.status_code == 200
        reply = response.json()
        assert reply["mode"] == "ledger"
        assert ("₹7,000" if language == "en-IN" else "₹125") in reply["reply_text"]
        recent.append({"question": message, "answer": reply["reply_text"]})

def test_unclear_malayalam_follow_up_requests_clarification_in_malayalam():
    response = client.post("/api/assistant/chat", params={"day": DAY}, json={
        **context(language="ml-IN"), "message": "യാത്ര ചൽവയത്ര.",
        "recent": [{"question": "How much did I spend this month?", "answer": "This month you spent ₹7,000."}],
        "suggest_tools": True,
    })
    assert response.status_code == 200
    reply = response.json()
    assert reply["mode"] == "ledger"
    assert "ഒന്നുകൂടി പറയാമോ" in reply["reply_text"]
    assert reply.get("task") is None
