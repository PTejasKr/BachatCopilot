"""Build a credential-free walkthrough from the production financial engines."""
import json
import shutil
from datetime import date
from types import SimpleNamespace
from bachatcopilot.common import ROOT
from bachatcopilot.bills import analyze_bill
from app.sarvam.evidence import crops
from bachatcopilot.bill_comparison import compare_documents
from bachatcopilot.evidence_report import render_evidence_report
from app.sarvam.payment_evidence import sms_fields, match_invoice

def export_judge():
    source = ROOT / "fixtures/phase1-validation"
    originals = json.loads((source / "expected.json").read_text())
    revisions = json.loads((source / "revised-expected.json").read_text())
    target = ROOT / "frontend/public/judge-assets"
    target.mkdir(parents=True, exist_ok=True)
    merchants = ["PEEPAL TWO-WHEELER WORKSHOP", "MONSOON COOLING SERVICES", "PIPAL STATIONERY SUPPLY"]
    names = ["Scooter repair", "AC service", "Retail invoice"]
    notes = [
        "Ask whether cosmetic polish is optional and request an explanation for the miscellaneous charge.",
        "Ask for the basis of the refrigerant charge and confirm the final discount.",
        "The estimate repeats packing tape. Ask whether both entries are intended. The revision adds envelopes and costs more overall.",
    ]
    cases = []
    for i, slug in enumerate(originals):
        docs = []
        for side, manifest, day in [("original", originals, "26"), ("revised", revisions, "27")]:
            item = manifest[slug]
            docs.append(dict(domain=["two_wheeler", "ac", "general"][i], currency="INR",
                document_kind="invoice" if side=="revised" else "estimate",
                merchant=merchants[i], document_date=f"2026-12-{day}",
                printed_total_paise=item["total_paise"], printed_total_confidence_bps=10000, adjustments=[dict(confidence_bps=10000,**a) for a in item["adjustments"]],
                lines=[dict(id=f"line-{n}", confidence_bps=10000, amount_only=row["unit_paise"] is None, **row) for n,row in enumerate(item["lines"])]))
        original, revised = docs
        links = {"scooter-estimate":{"line-0":"line-0"}, "retail-invoice":{"line-1":"line-1"}}.get(slug,{})
        comparison = compare_documents(original,revised,links)
        sms = (source / f"{slug}-payment-sms.txt").read_text()
        fields = sms_fields(SimpleNamespace(text=sms))
        checks = match_invoice(revised, fields, as_of=date(2026,12,27))
        assert all(checks.values()), (slug, checks)
        payment = dict(source="sms", amount_paise=fields["amount_paise"])
        (target / f"{slug}-report.pdf").write_bytes(render_evidence_report(original,revised,comparison,payment,synthetic=True))
        for suffix in [".pdf","-revised.pdf","-payment.png"]:
            shutil.copyfile(source / f"{slug}{suffix}",target / f"{slug}{suffix}")
        cases.append(dict(id=slug, name=names[i], original=original, revised=revised, comparison=comparison,
            checks=checks, sms=sms, note=notes[i], payment=payment,
            xray={"analysis": analyze_bill(original, []), "document": original,
                  "crops": crops((source / f"{slug}.pdf").read_bytes(), "application/pdf", original)}))
    out=ROOT / "frontend/generated/judge.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(cases),encoding="utf-8")

if __name__=="__main__":
    export_judge()
