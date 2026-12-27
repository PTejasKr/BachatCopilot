from io import BytesIO

from reportlab.pdfgen import canvas

from app.sarvam.evidence import crops, provider_locations


def test_pdf_highlights_only_the_printed_amount_column():
    output = BytesIO()
    pdf = canvas.Canvas(output)
    pdf.drawString(40, 700, "Workshop labour")
    pdf.drawString(325, 700, "50.00")
    pdf.drawString(480, 700, "100.00")
    pdf.save()
    row = {"id": "labour", "description": "Workshop labour", "line_paise": 5000}
    bill = {"lines": [row]}
    assert not crops(output.getvalue(), "application/pdf", bill)
    row["line_paise"] = 10000
    assert "labour" in crops(output.getvalue(), "application/pdf", bill)


def test_shared_or_table_sized_provider_boxes_are_not_exact_evidence():
    def field(box):
        return {"confidence": 1, "page_num": 1, "bbox_norm": box}

    def row(id, amount):
        return {"id": id, "evidence": {"item_name": field([.1,.2,.2,.22]), "amount": field(amount)}}

    exact = [.85,.2,.9,.22]
    assert provider_locations({"lines": [row("one", exact)]}, 1)
    assert not provider_locations({"lines": [row("one", exact), row("two", exact)]}, 1)
    assert not provider_locations({"lines": [row("one", [.1,.1,.95,.55])]}, 1)

def test_pdf_total_resolves_to_labelled_total_row():
    output = BytesIO()
    pdf = canvas.Canvas(output)
    pdf.drawString(40, 700, "Workshop labour")
    pdf.drawString(480, 700, "100.00")
    pdf.drawString(40, 665, "Grand Total")
    pdf.drawString(480, 665, "100.00")
    pdf.save()
    bill = {"lines": [{"id": "labour", "description": "Workshop labour", "line_paise": 10000}],
            "printed_total_paise": 10000}
    result = crops(output.getvalue(), "application/pdf", bill)
    assert result["printed_total"] != result["labour"]
