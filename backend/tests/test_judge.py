from io import BytesIO
import json
from pypdf import PdfReader
from bachatcopilot.common import ROOT

def test_judge_build_uses_reconciled_fixtures_and_redacted_reports():
    from export_judge import export_judge
    export_judge()
    cases=json.loads((ROOT/"frontend/generated/judge.json").read_text())
    assert [c["comparison"]["delta_paise"] for c in cases]==[-35700,-15000,1180]
    for case in cases:
        assert all(case["checks"].values())
        path=ROOT/"frontend/public/judge-assets"/(case["id"]+"-report.pdf")
        reader=PdfReader(BytesIO(path.read_bytes()))
        text=" ".join(p.extract_text() for p in reader.pages)
        assert "SYNTHETIC JUDGE DEMO" in text
        assert "Evidence matched / Bank SMS" in text
        assert case["original"]["merchant"] not in text
        assert all(not p.images for p in reader.pages)
