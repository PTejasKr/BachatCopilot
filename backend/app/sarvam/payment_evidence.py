"""Read payment evidence and match it to a reviewed invoice."""

from datetime import date, datetime, timezone
from hashlib import sha256
import re
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from bachatcopilot.bill_comparison import normalized_label
from bachatcopilot.common import ist_today
from bachatcopilot.evidence_report import render_evidence_report
from bachatcopilot.finance import Message, parse_sms

from . import make_client
from .extract import extract_document, field_evidence, units
from .scans import DocumentComparison, MAX_UPLOAD, check_upload, compare_scans, scan_by_id, scans

router = APIRouter(prefix="/api/scans")

PAYMENT_SCHEMA = {
    "type": "object",
    "properties": {
        "amount": {"type": "number", "description": "Exact amount of the single payment. Null if unclear. Ignore balance."},
        "currency": {"type": "string", "description": "Printed ISO currency code. INR for the rupee symbol."},
        "payee": {"type": "string", "description": "Exact name under paid to or sent to. Ignore payer, account and phone."},
        "paid_on": {"type": "string", "description": "Verbatim transaction date as printed, without the field label or time. Do not reformat. Null if unclear."},
        "direction": {"type": "string", "enum": ["debit", "credit", "unknown"],
                      "description": "Debit only for an explicitly outgoing payment such as Paid to or Sent to."},
        "status": {"type": "string", "enum": ["successful", "failed", "pending", "reversed", "unknown"],
                   "description": "Successful only if success or completion appears on the receipt."},
        "reference": {"type": "string", "description": "Full 12-digit UPI reference or bank RRN. Null if redacted or missing."},
    },
}
REFERENCE = re.compile(
    r"\b(?:UPI(?:\s+(?:ref(?:erence)?|RRN)(?:\s+(?:no\.?|number))?\s*[:#.-]?\s*|/)"
    r"|(?:RRN|UTR|ref(?:erence)?\s+(?:no\.?|number))\s*[:#.-]?\s*)([0-9]{12})\b",
    re.I,
)
UNSUCCESSFUL_SMS = re.compile(
    r"(?<![A-Za-z0-9])(?:credited|received|pending|processing|scheduled|requested|refund(?:ed)?|"
    r"revers(?:ed|al)|rev|rvs|chargeback|cancel(?:led|ed)|on\s+hold|disputed|"
    r"failed|declined|will\s+be|would\s+be|not\s+(?:debited|paid|sent)|OTP)(?![A-Za-z0-9])",
    re.I,
)
TRANSACTION_DATE = re.compile(
    r"\b(?:on|dated)\s+(\d{4}-\d{2}-\d{2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}"
    r"|\d{1,2}[- ](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*,?[ -]\d{2,4})\b",
    re.I,
)


class SMSPayment(Message):
    revision: int = Field(ge=0, strict=True)


class ConfirmPayment(BaseModel):
    revision: int = Field(ge=0, strict=True)
    candidate_id: str = Field(pattern=r"^[0-9a-f]{32}$")


def current_invoice(scan_id, revision=None):
    scan = scan_by_id(scan_id)
    if scan["status"] != "ready" or (revision is not None and scan.get("revision") != revision):
        raise HTTPException(409, "Review and refresh the revised invoice first.")
    return scan


def payment_date(value):
    if not isinstance(value, str):
        return None
    cleaned = " ".join(value.replace(",", " ").split())
    for pattern in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%d-%m-%y", "%d/%m/%y",
                    "%d-%b-%Y", "%d %b %Y", "%d-%b-%y", "%d %b %y", "%d %B %Y"):
        try:
            return datetime.strptime(cleaned, pattern).date()
        except ValueError:
            continue
    return None


def sms_fields(message):
    if UNSUCCESSFUL_SMS.search(message.text):
        return {"direction": "unknown", "status": "unknown"}
    try:
        parsed = parse_sms(message)
    except HTTPException:
        return {}
    date_values = {payment_date(value) for value in TRANSACTION_DATE.findall(message.text)}
    references = set(REFERENCE.findall(message.text))
    return {
        "amount_paise": parsed["amount_paise"], "payee": parsed["merchant"], "currency": "INR",
        "direction": "debit", "status": "successful",
        "paid_on": next(iter(date_values)) if len(date_values) == 1 else None,
        "reference": next(iter(references)) if len(references) == 1 else None,
    }


def screenshot_fields(result, annotations, complete):
    if not complete:
        return {}
    values = {key: result.get(key) for key in PAYMENT_SCHEMA["properties"]
              if field_evidence(annotations.get(key))["confidence"] >= 0.9}
    values["amount_paise"] = units(values.pop("amount", None), 100)
    values["paid_on"] = payment_date(values.get("paid_on"))
    payee = values.get("payee")
    values["payee"] = payee.strip()[:100] if isinstance(payee, str) else None
    return values


def match_invoice(document, fields, as_of=None):
    as_of = as_of or ist_today()
    paid_on = fields.get("paid_on")
    invoice_date = payment_date(document.get("document_date"))
    payee = normalized_label(fields.get("payee"))
    merchant = normalized_label(document.get("merchant"))
    reference = fields.get("reference")
    has_reference = isinstance(reference, str) and bool(re.fullmatch(r"[0-9]{12}", reference))
    amount = document["printed_total_paise"]
    return {
        "amount": fields.get("currency") == "INR" and bool(amount) and fields.get("amount_paise") == amount,
        "direction": fields.get("direction") == "debit" and fields.get("status") == "successful",
        "merchant": bool(payee and merchant and payee == merchant),
        "date": bool(paid_on and invoice_date and paid_on == invoice_date and paid_on <= as_of),
        "reference": has_reference,
        "invoice": document.get("document_kind") == "invoice" and not document.get("currency_assumed"),
    }


def active_payment(scan):
    item = scan.get("payment_evidence")
    return item if item and item["revision"] == scan["revision"] else None


def reference_in_use(reference_hash, scan):
    for other_id in list(scans):
        try:
            other = scan_by_id(other_id)
        except HTTPException:
            continue
        existing = other.get("payment_evidence")
        if other is not scan and existing and existing["reference_hash"] == reference_hash:
            return True
    return False


def prepare_match(scan, fields, source):
    scan.pop("payment_candidate", None)
    checks = match_invoice(scan["document"], fields)
    token = uuid4().hex
    paid_on = fields.get("paid_on")
    payee = fields.get("payee")
    result = {
        "candidate_id": token, "source": source, "checks": checks,
        "amount_paise": fields.get("amount_paise") if fields.get("currency") == "INR" else None,
        "invoice_paise": scan["document"]["printed_total_paise"],
        "payee": payee if payee and "@" not in payee else None,
        "merchant": scan["document"].get("merchant"),
        "paid_on": paid_on.isoformat() if paid_on else None,
        "invoice_date": scan["document"].get("document_date"),
    }
    if all(checks.values()):
        reference_hash = sha256(fields["reference"].encode()).hexdigest()
        if reference_in_use(reference_hash, scan):
            return {**result, "status": "duplicate"}
        scan["payment_candidate"] = {"revision": scan["revision"], "reference_hash": reference_hash, "result": result}
        return {**result, "status": "ready_to_confirm"}
    return {**result, "status": "needs_review"}


@router.get("/{scan_id}/payment")
async def get_payment(scan_id: str, revision: int):
    scan = current_invoice(scan_id, revision)
    evidence = active_payment(scan)
    return evidence["result"] if evidence else None


@router.post("/{scan_id}/payment/sms")
async def read_payment_sms(scan_id: str, message: SMSPayment):
    scan = current_invoice(scan_id, message.revision)
    return prepare_match(scan, sms_fields(message), "sms")


@router.post("/{scan_id}/payment/screenshot")
async def read_payment_screenshot(scan_id: str, revision: Annotated[int, Form()], file: Annotated[UploadFile, File()]):
    scan = current_invoice(scan_id, revision)
    client = make_client()
    if client is None:
        raise HTTPException(503, "Live screenshot reading requires Sarvam access.")
    content_type = file.content_type
    if content_type not in {"image/png", "image/jpeg"}:
        raise HTTPException(415, "Use a PNG or JPEG screenshot.")
    payload = await file.read(MAX_UPLOAD + 1)
    await file.close()
    if not payload or len(payload) > MAX_UPLOAD:
        raise HTTPException(413, "Use a nonempty screenshot up to 5 MB.")
    if scan.get("payment_reading"):
        raise HTTPException(409, "A screenshot is already being read for this invoice.")
    scan["payment_reading"] = True
    try:
        await run_in_threadpool(check_upload, payload, content_type)
        extension = "png" if content_type == "image/png" else "jpg"
        result, annotations, complete = await extract_document(
            client, f"payment.{extension}", payload, content_type, uuid4().hex, "en-IN", {}, PAYMENT_SCHEMA,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(502, "Sarvam could not read the screenshot. Retry or use bank SMS.") from exc
    finally:
        scan.pop("payment_reading", None)
    current_invoice(scan_id, revision)
    return prepare_match(scan, screenshot_fields(result, annotations, complete), "screenshot")


@router.post("/{scan_id}/payment/confirm")
async def confirm_payment(scan_id: str, request: ConfirmPayment):
    scan = current_invoice(scan_id, request.revision)
    existing = active_payment(scan)
    if existing and existing["result"]["candidate_id"] == request.candidate_id:
        return existing["result"]
    candidate = scan.get("payment_candidate")
    if not candidate or candidate["revision"] != request.revision or candidate["result"]["candidate_id"] != request.candidate_id:
        raise HTTPException(409, "Check the payment evidence again.")
    if reference_in_use(candidate["reference_hash"], scan):
        raise HTTPException(409, "This payment was already attached to another invoice.")
    if existing and candidate["reference_hash"] != existing["reference_hash"]:
        raise HTTPException(409, "Clear the attached payment before confirming a different one.")
    confirmed = {**candidate["result"], "status": "evidence_matched"}
    scan["payment_evidence"] = {**candidate, "result": confirmed}
    scan.pop("payment_candidate", None)
    return confirmed


@router.delete("/{scan_id}/payment", status_code=204)
async def clear_payment(scan_id: str, revision: int):
    scan = current_invoice(scan_id, revision)
    if scan.get("payment_reading"):
        raise HTTPException(409, "Wait for screenshot reading to finish.")
    scan.pop("payment_candidate", None)
    scan.pop("payment_evidence", None)


def document_snapshot(scan):
    doc = scan["document"]
    return {
        "scan_id": scan["scan_id"], "fingerprint": scan.get("upload_fingerprint"),
        "merchant": doc["merchant"], "date": doc.get("document_date"),
        "kind": doc.get("document_kind"), "total_paise": doc["printed_total_paise"],
    }


@router.post("/{scan_id}/payment/history-entry")
async def create_history_entry(scan_id: str, selection: DocumentComparison):
    if scan_id != selection.revised_id:
        raise HTTPException(422, "Use the revised invoice that holds the matched payment.")
    comparison = await compare_scans(selection)
    original = current_invoice(selection.original_id, selection.original_revision)
    revised = current_invoice(scan_id, selection.revised_revision)
    payment = active_payment(revised)
    if not payment or payment["result"]["amount_paise"] != comparison["revised_paise"]:
        raise HTTPException(409, "Confirm payment evidence for the revised invoice before saving.")
    first, last = original["document"], revised["document"]
    merchant = normalized_label(first.get("merchant"))
    if not merchant or merchant != normalized_label(last.get("merchant")) or first.get("currency_assumed"):
        raise HTTPException(422, "Confirm the same merchant and INR on both documents before saving.")
    first_date, last_date = payment_date(first.get("document_date")), payment_date(last.get("document_date"))
    if first_date and last_date and first_date > last_date:
        raise HTTPException(422, "The original is dated after the revised invoice. Check the order.")
    if (original.get("upload_fingerprint")
            and original["upload_fingerprint"] == revised.get("upload_fingerprint")):
        raise HTTPException(422, "Use two versions of the bill before saving this comparison.")
    if not any(line.get("match") for line in comparison["lines"]):
        raise HTTPException(422, "Confirm at least one matching line before saving.")

    before = {row["id"]: row for row in first["lines"]}
    after = {row["id"]: row for row in last["lines"]}
    changes = [{
        "status": line["status"], "delta_paise": line["delta_paise"],
        "original_label": before.get(line["original_id"], {}).get("description"),
        "revised_label": after.get(line["revised_id"], {}).get("description"),
    } for line in comparison["lines"] if line["status"] != "unchanged"]
    result = payment["result"]
    return {
        "id": payment["reference_hash"], "recorded_at": datetime.now(timezone.utc).isoformat(),
        "original": document_snapshot(original), "revised": document_snapshot(revised),
        "payment": {"source": result["source"], "paid_on": result["paid_on"], "amount_paise": result["amount_paise"]},
        "delta_paise": comparison["delta_paise"], "changes": changes,
        "adjustment_delta_paise": comparison["revised_adjustments_paise"] - comparison["original_adjustments_paise"],
    }


@router.post("/{scan_id}/evidence-report", response_class=Response)
async def download_evidence_report(scan_id: str, selection: DocumentComparison):
    if scan_id != selection.revised_id:
        raise HTTPException(422, "Select the revised scan used for this comparison.")
    comparison = await compare_scans(selection)
    original = current_invoice(selection.original_id, selection.original_revision)
    revised = current_invoice(scan_id, selection.revised_revision)
    payment = active_payment(revised)
    content = await run_in_threadpool(
        render_evidence_report, original["document"], revised["document"],
        comparison, payment["result"] if payment else None,
    )
    return Response(
        content, media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="bachatcopilot-evidence-report.pdf"',
                 "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )
