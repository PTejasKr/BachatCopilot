"""FastAPI entry point for demo results and live Activa scans."""

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, SecretStr
from app.sarvam import make_client, request_key, select_key, valid_code
from app.sarvam.payment_evidence import router as payment_router
from app.sarvam.scans import router as scans_router

from .accounts import router as accounts_router
from .sharing import router as sharing_router
from .buy_smart import router as buy_smart_router
from .common import load_corpus
from .assistant import router as assistant_router
from .merchant_match import router as merchant_match_router
from .finance import router as finance_router
from .reminders import router as reminders_router
from .spoken_quote import router as spoken_quote_router
from .translation import router as translation_router
from .demos import DEMO_IDS, load_demo

app = FastAPI(title="BachatCopilot")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://localhost",
        "http://localhost",
        "capacitor://localhost",
        "http://127.0.0.1:3000",
        "http://localhost:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(accounts_router)
app.include_router(sharing_router)
app.include_router(scans_router)
app.include_router(payment_router)
app.include_router(finance_router)
app.include_router(spoken_quote_router)
app.include_router(assistant_router)
app.include_router(merchant_match_router)
app.include_router(translation_router)
app.include_router(reminders_router)
app.include_router(buy_smart_router)


class AccessRequest(BaseModel):
    code: SecretStr


@app.middleware("http")
async def bind_sarvam_key(request: Request, call_next):
    token = request_key.set(select_key(request.headers))
    try:
        response = await call_next(request)
        if request.url.path.startswith("/api/sharing/"):
            response.headers["Cache-Control"] = "private, no-store"
        return response
    finally:
        request_key.reset(token)


@app.post("/api/access/verify")
def verify_access(body: AccessRequest):
    if not valid_code(body.code.get_secret_value()):
        raise HTTPException(403, "Access code not recognized.")
    return {"verified": True}


@app.post("/api/access/check")
def check_access():
    """Check the request's credential using the same model as Ask Sarvam."""
    if not request_key.get():
        raise HTTPException(401, "Sarvam access is missing or the access code is invalid.")
    try:
        result = make_client().chat.completions_v2(
            model="sarvam-105b", messages=[{"role": "user", "content": "Reply with OK."}],
            reasoning_effort=None, max_tokens=16, request_options={"max_retries": 0},
        )
        # A capped completion may stop before emitting text. Its successful
        # response still verifies access to the model.
        if not result.choices or result.choices[0].finish_reason not in {"stop", "length"}:
            raise ValueError("Unexpected probe response.")
    except Exception:
        raise HTTPException(503, "Sarvam couldn’t verify this connection. Check your key or access code and try again.") from None
    return {"connected": True}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/api/demos/{demo_id}")
def demo(demo_id: str):
    if demo_id not in DEMO_IDS:
        raise HTTPException(status_code=404, detail="Unknown demo")
    return load_demo(demo_id, load_corpus())
