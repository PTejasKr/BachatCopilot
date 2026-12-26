"""Submit one bill and normalize its field-level OCR evidence."""

import asyncio
import io
import json
import math
from decimal import Decimal, InvalidOperation

TERMINAL = {"completed", "partially_completed", "failed", "rejected"}
BILL_SCHEMA = {
    "type": "object",
    "properties": {
        "items": {
            "type": "array",
            "description": "All item charges in order. Exclude subtotals, totals, and document-level adjustments listed separately.",
            "items": {
                "type": "object",
                "properties": {
                    "item_name": {"type": "string", "description": "Verbatim description, including printed part number."},
                    "qty": {"type": "number", "description": "Printed quantity. Null if missing."},
                    "amount": {"type": "number", "description": "Printed line amount in INR, not unit price."},
                    "unit_price": {"type": "number", "description": "Printed per-unit INR price only where quantity times unit price should equal the printed line amount before any separate document-level adjustment. Otherwise null."},
                    "unit": {"type": "string", "description": "Printed unit, normalized to piece, job or unknown. Use piece only for an explicitly per-piece charge."},
                    "part_only": {"type": "boolean", "description": "True only when this row charges for a part alone, with any fitting explicitly charged separately or included in another row."},
                },
            },
        },
        "adjustments": {"type": "array", "description": "Separate after-subtotal entries only, in printed order. Include GST, fees, discounts and round-off when separately applied. Do not duplicate items.",
            "items": {"type": "object", "properties": {
                "description": {"type": "string"},
                "kind": {"type": "string", "enum": ["charge", "discount", "unknown"]},
                "amount": {"type": "number", "description": "Absolute printed INR amount. No calculations."}
            }}},
        "document_kind": {"type": "string", "enum": ["estimate", "invoice", "unknown"]},
        "domain": {"type": "string", "enum": ["two_wheeler", "ac", "general"], "description": "Only classify a vehicle or AC document if supported by its text."},
        "equipment_brand": {"type": "string", "description": "Equipment manufacturer only if printed on the document."},
        "merchant": {"type": "string", "description": "Printed seller name, if present."},
        "document_date": {"type": "string", "description": "Printed date in YYYY-MM-DD only when unambiguous."},
        "currency": {"type": "string", "description": "ISO code only if the document shows the currency, including INR for ₹. Otherwise null."},
        "printed_total": {"type": "number", "description": "Printed grand total in INR."},
        "tax_inclusive": {"type": "boolean", "description": "True only if the document explicitly says the line amounts include applicable taxes."},
    },
}


def request_extract(client, filename, payload, content_type, scan_id, language, schema):
    with io.BytesIO(payload) as fileobj:
        return client.doc_ai.extract(
            file=[(filename, fileobj, content_type)], schema=json.dumps(schema),
            idempotency_key=scan_id, language=language, mode="basic", output_format="json",
            request_options={"max_retries": 0},
        )


async def extract_document(client, filename, payload, content_type, scan_id, language, trace, schema):
    async with asyncio.timeout(150):
        job = await asyncio.to_thread(request_extract, client, filename, payload, content_type, scan_id, language, schema)
        delay = 0.75
        while True:
            status = await asyncio.to_thread(client.doc_ai.get_status, job_id=job.job_id, request_options={"max_retries": 0})
            if status.status in TERMINAL:
                break
            await asyncio.sleep(delay)
            delay = min(delay * 1.5, 4)
        trace["extract_status"] = status.status
        if status.status in {"failed", "rejected"}:
            raise RuntimeError("Sarvam could not extract this document.")
        results = await asyncio.to_thread(client.doc_ai.get_results, job_id=job.job_id)
    usage = results.usage
    trace["extract_usage"] = usage.model_dump(mode="json") if hasattr(usage, "model_dump") else usage
    return results.result or {}, results.annotations or {}, status.status == "completed"


async def extract_bill(client, filename, payload, content_type, scan_id, language, trace):
    result, annotations, complete = await extract_document(
        client, filename, payload, content_type, scan_id, language, trace, BILL_SCHEMA,
    )
    doc = normalize_bill(result, annotations)
    doc["incomplete"] = not complete or doc["incomplete"]
    return doc


def field_evidence(annotation):
    annotation = annotation or {}
    confidence = annotation.get("confidence")
    if not isinstance(confidence, (int, float)) or not math.isfinite(confidence):
        confidence = 0
    source = next(iter(annotation.get("sources") or []), {})
    box = source.get("bbox_norm") or source.get("region_norm")
    if not (
        isinstance(box, (tuple, list)) and len(box) == 4
        and all(isinstance(value, (int, float)) and 0 <= value <= 1 for value in box)
        and box[0] < box[2] and box[1] < box[3]
    ):
        box = None
    return {"confidence": max(0, min(1, confidence)), "page_num": source.get("page_num"), "bbox_norm": box}


def units(value, scale=1, minimum=0):
    try:
        amount = Decimal(str(value)) * scale
        if amount.is_finite() and minimum <= amount <= 10**10 and amount == amount.to_integral_value():
            return int(amount)
    except (InvalidOperation, ValueError):
        pass
    return None


def set_line_price(row):
    amount, qty = row["line_paise"], row["quantity"]
    row["unit_paise"] = amount // qty if amount is not None and qty and amount % qty == 0 else None


def normalize_bill(result, annotations):
    # The array and per-field annotations mirror the result by index and key.
    item_annotations = annotations.get("items") or []
    taxes = field_evidence(annotations.get("tax_inclusive"))
    rows = []
    extracted_items = result.get("items") or []
    for index, item in enumerate(extracted_items[:100]):
        item = item or {}
        annotation = (item_annotations[index] or {}) if isinstance(item_annotations, list) and index < len(item_annotations) else {}
        fields = {key: field_evidence(annotation.get(key)) for key in ("item_name", "qty", "amount", "part_only", "unit", "unit_price")}
        name = item.get("item_name")
        part_only = item.get("part_only") is True and fields["part_only"]["confidence"] >= 0.9
        row = {
            "id": f"line-{index + 1}", "description": name.strip() if isinstance(name, str) and name.strip() else None,
            "quantity": units(item.get("qty"), minimum=1), "line_paise": units(item.get("amount"), 100),
            "confidence_bps": round(10000 * min(fields[key]["confidence"] for key in ("item_name", "qty", "amount"))),
            "evidence": fields,
            "facts": {"scope": "part_only"} if part_only else {},
        }
        if item.get("unit") in {"piece", "job"} and fields["unit"]["confidence"] >= 0.9:
            row["facts"]["unit"] = item["unit"]
        if result.get("tax_inclusive") is True and taxes["confidence"] >= 0.9:
            row["facts"]["tax_basis"] = "inclusive"
        set_line_price(row)
        row["amount_only"] = True
        if fields["unit_price"]["confidence"] >= 0.9 and row["quantity"] is not None:
            printed_unit = units(item.get("unit_price"), 100)
            if printed_unit is not None:
                row.update(unit_paise=printed_unit, amount_only=False)
        if row["quantity"] is None and item.get("qty") is None:
            row["confidence_bps"] = round(10000 * min(fields[key]["confidence"] for key in ("item_name", "amount")))
        if row["description"] is None:
            row["confidence_bps"] = 0
        rows.append(row)
    total = field_evidence(annotations.get("printed_total"))
    adjustments = []
    entries = result.get("adjustments") or []
    adjustment_annotations = annotations.get("adjustments") or []
    for index, entry in enumerate(entries[:50]):
        annotation = adjustment_annotations[index] if isinstance(adjustment_annotations, list) and index < len(adjustment_annotations) else {}
        fields = {key: field_evidence((annotation or {}).get(key)) for key in ("kind", "amount")}
        kind = {"charge": "unallocated_charge", "discount": "unallocated_discount"}.get(entry.get("kind"))
        minimum = -(10**10) if kind == "unallocated_discount" else 0
        amount = units(entry.get("amount"), 100, minimum=minimum)
        if amount is not None:
            amount = abs(amount)
        confidence = round(10000 * min(field["confidence"] for field in fields.values()))
        adjustments.append({
            "kind": kind or "unallocated_charge", "paise": amount or 0,
            "description": entry.get("description"), "evidence": fields,
            "confidence_bps": confidence if kind and amount is not None else 0,
        })

    metadata = {}
    for key in ("domain", "document_kind", "equipment_brand", "merchant", "document_date", "currency"):
        evidence = field_evidence(annotations.get(key))
        if evidence["confidence"] >= 0.9 and isinstance(result.get(key), str):
            metadata[key] = result[key].strip()[:250]
    domain = metadata.get("domain")
    return {"domain": domain if domain in {"two_wheeler", "ac"} else "general",
            "currency": metadata.get("currency") or "INR", "currency_assumed": not metadata.get("currency"),
            "document_kind": metadata.get("document_kind", "unknown"),
            "equipment_brand": metadata.get("equipment_brand"),
            "merchant": metadata.get("merchant"), "document_date": metadata.get("document_date"),
            "lines": rows, "adjustments": adjustments,
            "printed_total_paise": units(result.get("printed_total"), 100),
            "printed_total_confidence_bps": round(total["confidence"] * 10000),
            "printed_total_evidence": total, "tax_evidence": taxes,
            "incomplete": len(extracted_items) > 100 or len(entries) > 50}
