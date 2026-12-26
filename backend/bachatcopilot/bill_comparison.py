"""Compare reconciled document versions without inferring payments."""

from collections import defaultdict
import re
import unicodedata

from .bills import analyze_bill


def normalized_label(value):
    text = unicodedata.normalize("NFKC", value or "").casefold()
    return " ".join(re.findall(r"[^\W_]+", text))


def sku(row):
    return row.get("facts", {}).get("sku")


def compare_documents(original, revised, links):
    for doc in (original, revised):
        if doc.get("incomplete") or analyze_bill(doc, [])["status"] != "ready":
            raise ValueError("Review and reconcile both documents before comparing.")

    before = {row["id"]: row for row in original["lines"]}
    after = {row["id"]: row for row in revised["lines"]}
    if (set(links) - before.keys() or set(links.values()) - after.keys()
            or len(set(links.values())) != len(links)):
        raise ValueError("Each confirmed match must link one original line to a distinct revised line.")
    matches = {key: (value, "confirmed") for key, value in links.items()}
    used = set(links.values())

    for source, identity in (("sku", sku), ("description", lambda row: normalized_label(row.get("description")))):
        left, right = defaultdict(list), defaultdict(list)
        for key, row in before.items():
            if key not in matches and identity(row):
                left[identity(row)].append(key)
        for key, row in after.items():
            if key not in used and identity(row):
                right[identity(row)].append(key)
        for label, original_ids in left.items():
            revised_ids = right.get(label, [])
            if len(original_ids) == len(revised_ids) == 1:
                a, b = original_ids[0], revised_ids[0]
                if sku(before[a]) and sku(after[b]) and sku(before[a]) != sku(after[b]):
                    continue
                matches[a] = (b, source)
                used.add(b)

    lines = []
    for key, row in before.items():
        if key not in matches:
            lines.append({"original_id": key, "revised_id": None, "status": "original_only",
                          "delta_paise": -row["line_paise"]})
            continue
        revised_id, source = matches[key]
        new = after[revised_id]
        changed = []
        if normalized_label(row["description"]) != normalized_label(new["description"]):
            changed.append("description")
        if row["quantity"] is not None and new["quantity"] is not None and row["quantity"] != new["quantity"]:
            changed.append("quantity")
        if not row.get("amount_only") and not new.get("amount_only") and row["unit_paise"] != new["unit_paise"]:
            changed.append("unit_price")
        delta = new["line_paise"] - row["line_paise"]
        if delta:
            changed.append("amount")
        lines.append({"original_id": key, "revised_id": revised_id, "match": source,
                      "status": "changed" if changed else "unchanged", "changed": changed, "delta_paise": delta})

    for key, row in after.items():
        if key not in used:
            lines.append({"original_id": None, "revised_id": key, "status": "revised_only",
                          "delta_paise": row["line_paise"]})

    def adjustment_total(doc):
        return doc["printed_total_paise"] - sum(row["line_paise"] for row in doc["lines"])

    original_total, revised_total = original["printed_total_paise"], revised["printed_total_paise"]
    warnings = []
    if original.get("currency_assumed") or revised.get("currency_assumed"):
        warnings.append("Confirm both documents use INR.")
    if (original.get("merchant") and revised.get("merchant")
            and normalized_label(original["merchant"]) != normalized_label(revised["merchant"])):
        warnings.append("Merchant names differ. Confirm that these documents cover the same job or purchase.")
    if lines and not matches:
        warnings.append("No line matches were identified. Check that the documents cover the same job or purchase.")
    return {
        "original_paise": original_total, "revised_paise": revised_total,
        "delta_paise": revised_total - original_total,
        "lines": lines, "warnings": warnings,
        "original_adjustments_paise": adjustment_total(original),
        "revised_adjustments_paise": adjustment_total(revised),
    }
