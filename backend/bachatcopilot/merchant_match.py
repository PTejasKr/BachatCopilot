"""Suggest an existing merchant from explicitly submitted labels."""

from math import isfinite, sqrt
from typing import Annotated

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, StringConstraints

from app.sarvam import request_key

router = APIRouter(prefix="/api")
Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
MODEL = "embeddinggemma-2"
MIN_SIMILARITY = 0.90
MIN_MARGIN = 0.025


class MerchantMatch(BaseModel):
    merchant: Label
    candidates: list[Label] = Field(max_length=30)
    sample: bool = False


def cosine(left, right):
    if len(left) != len(right) or not left:
        raise ValueError("Invalid embedding dimensions")
    length = sqrt(sum(x * x for x in left) * sum(y * y for y in right))
    score = sum(x * y for x, y in zip(left, right)) / length
    if not isfinite(score):
        raise ValueError("Invalid embedding score")
    return score


@router.post("/ledger/merchant-match")
def merchant_match(payload: MerchantMatch):
    merchant = payload.merchant.casefold()
    labels = {name.casefold(): name for name in reversed(payload.candidates)}
    if merchant in labels or not labels:
        return {"match": None, "mode": "local"}
    if payload.sample:
        # Keyless demo of a recorded match. Never send private labels in sample mode.
        match = labels.get("swiggy") if merchant == "swiggy order" and "swiggy instamart" not in labels else None
        return {"match": match, "mode": "sample"}

    key = request_key.get()
    if not key:
        raise HTTPException(503, "Connect Sarvam to check for merchant matches.")
    names = list(labels.values())
    try:
        response = httpx.post(
            "https://api.sarvam.ai/v2/embeddings",
            headers={"api-subscription-key": key},
            json={"model": MODEL, "input": [
                f"task: sentence similarity | query: {name}" for name in [payload.merchant, *names]
            ]},
            timeout=15,
        )
        response.raise_for_status()
        vectors = {item["index"]: item["embedding"] for item in response.json()["data"]}
        scores = sorted(
            ((cosine(vectors[0], vectors[i]), name) for i, name in enumerate(names, 1)),
            reverse=True,
        )
    except (httpx.HTTPError, ValueError, KeyError, TypeError, ArithmeticError) as exc:
        raise HTTPException(502, "Merchant matching is unavailable. You can save the name you entered.") from exc

    score, match = scores[0]
    close_second = len(scores) > 1 and score - scores[1][0] < MIN_MARGIN
    return {"match": match if score >= MIN_SIMILARITY and not close_second else None, "mode": "live"}
