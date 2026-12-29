"""Reconcile normalized INR bills and evaluate an explicit set of user choices."""

import re
from collections import Counter
from datetime import date

from .common import applicable, integer, ist_today, reliable, unique_ids


def rate(amount, basis_points):
    """Round a nonnegative percentage to the nearest paisa, half up."""
    return (amount * basis_points + 5000) // 10000


def line_total(row):
    quantity = integer(row["quantity"], "whole units", minimum=1)
    base = quantity * integer(row["unit_paise"], "unit price")
    discount = integer(row.get("discount_paise", 0), "line discount", maximum=base)
    net = base - discount
    tax = integer(row.get("exclusive_tax_bps", 0), "exclusive tax", maximum=10000)
    return net + rate(net, tax)


def bill_total(subtotal, adjustments, roundoff):
    total = subtotal
    for item in adjustments:
        kind = item["kind"]
        if kind in {"fixed_fee", "unallocated_charge"}:
            total += integer(item["paise"], kind)
        elif kind in {"fixed_discount", "unallocated_discount"}:
            total -= integer(item["paise"], kind)
        elif kind in {"tax_bps", "discount_bps"}:
            amount = rate(integer(total, "adjustment basis"), integer(item["bps"], kind, maximum=10000))
            total += amount if kind == "tax_bps" else -amount
        else:
            raise ValueError(f"Unknown adjustment {kind}")
    return integer(total + integer(roundoff, "round-off", minimum=-99, maximum=99), "bill total")


def inspect_row(doc, row, corpus, as_of):
    facts = {**row.get("facts", {}), "city": doc.get("city")}
    refs = [
        ref for ref in corpus
        if ref["domain"] == doc["domain"] and "criteria" in ref
        and (ref["kind"] != "provider_listing" or ref["id"] in doc.get("listing_reference_ids", []))
        and applicable(ref, facts, as_of)
        and (ref["kind"] not in {"mrp", "provider_listing"} or (row["quantity"] and not doc.get("currency_assumed")))
    ]
    prices = [ref for ref in refs if ref["kind"] in {"mrp", "provider_listing"}]
    question = next((ref["question"] for ref in refs if ref["kind"] == "service_question"), None)
    result = {"id": row["id"], "color": "grey", "reason": "No comparable price reference.",
              "references": [], "allowed_actions": ["keep"], "reference_total_paise": None}
    if question:
        result.update(color="yellow", reason=question)
        result["references"].extend(ref["id"] for ref in refs if ref["kind"] == "service_question")
    if len(prices) == 1:
        ref = prices[0]
        result["references"].append(ref["id"])
        result["price_reference_id"] = ref["id"]
        limit = ref["max_paise"] * row["quantity"]
        delta = row["line_paise"] - limit
        result["comparison_delta_paise"] = delta
        if ref["kind"] == "provider_listing":
            result.update(color="yellow", reason=question or "Confirm service scope against this provider's listing.")
        elif not row.get("exclusive_tax_bps") and not any(
            adj["kind"] in {"tax_bps", "discount_bps", "fixed_discount", "unallocated_discount", "unallocated_charge"}
            for adj in doc.get("adjustments", [])
        ):
            # MRP is inclusive of tax. Never reapply tax to this figure.
            threshold = rate(limit, ref["red_margin_bps"])
            if delta > threshold and doc.get("document_kind") == "invoice":
                result.update(color="yellow", reason="Above the matching published MRP. Ask the seller to clarify the difference.")
            elif delta > threshold:
                result.update(color="red", reason="Above the matching published MRP.",
                              reference_total_paise=limit)
                result["allowed_actions"].append("reference")
            elif delta <= 0:
                result.update(color="green", reason="At or below the matching published MRP.")
            else:
                result.update(color="yellow", reason="Within the configured review margin.")
        else:
            result.update(color="yellow", reason="Confirm tax and discount allocation before comparing the MRP.")
            result.pop("comparison_delta_paise")
    if row.get("optional_confirmed") is True and doc.get("document_kind") != "invoice":
        result["allowed_actions"].append("skip")
        if result["color"] == "grey":
            result.update(color="yellow", reason="The document identifies this work as elective.")
    return result


def analyze_bill(doc, corpus, actions=None, *, as_of=None):
    """Pass choices afresh on every call. Grey and untouched items retain their full cost."""
    if doc["domain"] not in {"two_wheeler", "ac", "general"}:
        raise ValueError("Unsupported document category")
    as_of = as_of or ist_today()
    if actions is None:
        actions = {}
    rows = doc["lines"]
    unique_ids(rows)
    if set(actions) - {row["id"] for row in rows}:
        raise ValueError("Choice refers to an unknown row")
    issues = []
    if doc.get("currency") != "INR":
        issues.append("This scanner supports INR documents only")
    subtotal = 0
    if not rows:
        issues.append("No line items")
    for row in rows:
        if not reliable(row):
            issues.append(f"Check extracted fields on {row['id']}")
        if row.get("line_paise") is not None:
            subtotal += integer(row["line_paise"], "printed line amount")
        if row.get("amount_only"):
            if row.get("line_paise") is None:
                issues.append(f"Missing amount on {row['id']}")
            continue
        if any(row.get(key) is None for key in ("quantity", "unit_paise", "line_paise")):
            issues.append(f"Missing amount or quantity on {row['id']}")
            continue
        if line_total(row) != row["line_paise"]:
            issues.append(f"Line arithmetic differs on {row['id']}")
    adjustments = doc.get("adjustments", [])
    for adj in adjustments:
        if not reliable(adj):
            issues.append("Check adjustment")
    complete = bool(rows) and all(row.get("line_paise") is not None for row in rows)
    total = None
    if complete and all(reliable(adj) for adj in adjustments):
        try:
            total = bill_total(subtotal, adjustments, doc.get("roundoff_paise", 0))
        except ValueError:
            issues.append("Check the total after the printed discounts and fees")
    printed = doc.get("printed_total_paise")
    if printed is None or not reliable(doc, "printed_total_confidence_bps"):
        issues.append("Confirm printed total")
    if printed is not None and integer(printed, "printed total") != total:
        issues.append("Line sum differs from printed total")
    result = {"status": "review" if issues else "ready", "issues": issues,
              "original_paise": printed, "computed_paise": total, "findings": [],
              "proposed_paise": None, "potential_difference_paise": None,
              "estimate_reduction_percent": None}
    if issues:
        return result
    descriptions = Counter(
        (" ".join((row.get("description") or "").casefold().split()), row["line_paise"])
        for row in rows
    )
    revised = 0
    reductions = {"reference": 0, "skip": 0}
    for row in rows:
        finding = inspect_row(doc, row, corpus, as_of)
        label = " ".join((row.get("description") or "").casefold().split())
        finding["questions"] = []
        if label and descriptions[(label, row["line_paise"])] > 1:
            finding["questions"].append("This description and amount repeat. Confirm that both entries are intentional.")
        if not label or label in {"other", "misc", "miscellaneous", "charges", "service charge"} or label.startswith("miscellaneous "):
            finding["questions"].append("Ask what this charge covers.")
        if doc.get("document_kind") == "estimate" and re.search(r"\(optional\)", label):
            finding["questions"].append("The estimate labels this optional. Ask what changes if you decline it.")
        if doc["domain"] == "ac" and re.search(r"\b(refrigerant|gas)\s+(refill|charging|recharge)\b", label):
            finding["questions"].append("Ask what refrigerant and quantity are included, and whether a leak test is included.")
        action = actions.get(row["id"], "keep")
        if action not in finding["allowed_actions"]:
            raise ValueError(f"Unsupported action for {row['id']}: {action}")
        amount = row["line_paise"]
        if action == "reference":
            amount = finding["reference_total_paise"]
        elif action == "skip":
            amount = 0
        if action in reductions:
            reductions[action] += row["line_paise"] - amount
        revised += amount
        result["findings"].append({**finding, "action": action, "selected_paise": amount})
    if revised != subtotal and (doc.get("roundoff_paise") or any(
        adj["kind"].startswith("unallocated_") for adj in adjustments
    )):
        result.update(status="review_adjustments", issues=["Confirm revised adjustments or round-off"])
        return result
    if revised != subtotal and any(a["kind"] == "fixed_discount" for a in adjustments):
        if sum(a["paise"] for a in adjustments if a["kind"] == "fixed_discount") > revised:
            result.update(status="review_adjustments", issues=["Confirm discount on the selected work"])
            return result
    proposed = bill_total(revised, adjustments, doc.get("roundoff_paise", 0))
    difference = printed - proposed
    result.update(line_reductions_paise=reductions, proposed_paise=proposed, potential_difference_paise=difference,
                  estimate_reduction_percent=(difference * 100 + printed // 2) // printed if printed else None)
    return result


def record_payment(analysis, paid_paise):
    """Describe a confirmed payment relative to the verified original scope."""
    if analysis["status"] != "ready":
        raise ValueError("Confirm the bill before recording a payment")
    paid = integer(paid_paise, "confirmed payment")
    difference = analysis["original_paise"] - paid
    return {"paid_paise": paid, "difference_from_original_paise": difference,
            "skipped_line_ids": [row["id"] for row in analysis["findings"] if row["action"] == "skip"]}
