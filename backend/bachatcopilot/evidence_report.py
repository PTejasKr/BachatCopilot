"""Build a redacted PDF from the reviewed numbers and comparison decisions."""

from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import LongTable, Paragraph, SimpleDocTemplate, TableStyle

from .bill_comparison import normalized_label


INK = colors.HexColor("#192840")
MUTED = colors.HexColor("#53647B")
RULE = colors.HexColor("#D9E2EA")
NAVY = colors.HexColor("#1E3552")
TEAL = colors.HexColor("#116152")
TINT = colors.HexColor("#EFF6F7")
AMBER = colors.HexColor("#F9F2E5")
PLAIN = colors.HexColor("#F4F7FA")

# Only these fixed categories can appear in an export. Source text never does.
ITEM_LABELS = (
    ("labour", "Labour"), ("labor", "Labour"), ("seat cover", "Seat cover"),
    ("grip cover", "Grip cover"), ("polish", "Polish"), ("pickup", "Pickup"),
    ("leak test", "Leak test"), ("refrigerant", "Refrigerant service"),
    ("cleaning", "Cleaning"), ("notebook", "Notebooks"), ("packing tape", "Packing tape"),
    ("envelope", "Envelopes"), ("miscellaneous", "Miscellaneous"),
)
STATUSES = {
    "changed": "Changed", "original_only": "Only on original", "revised_only": "Only on revised",
}
CHANGE_LABELS = {"description": "description", "quantity": "quantity", "unit_price": "unit price", "amount": "amount"}


def style(name, size, leading, **options):
    return ParagraphStyle(name, fontSize=size, leading=leading, textColor=INK, **options)


TITLE = style("Title", 28, 32, fontName="Helvetica-Bold", spaceAfter=6)
SECTION = style("Section", 13, 17, fontName="Helvetica-Bold", spaceBefore=13, spaceAfter=5, keepWithNext=True)
TEXT = style("Text", 9, 13, spaceAfter=7)
SMALL = ParagraphStyle("Small", parent=TEXT, fontSize=8, leading=11, textColor=MUTED)
CELL = style("Cell", 8.5, 11)
RIGHT = ParagraphStyle("Right", parent=CELL, alignment=TA_RIGHT)
HEAD = ParagraphStyle("Head", parent=CELL, textColor=colors.white, fontName="Helvetica-Bold")
METRIC = style("Metric", 15, 18, fontName="Helvetica-Bold", alignment=TA_CENTER)
METRIC_LABEL = ParagraphStyle("Metric label", parent=CELL, alignment=TA_CENTER, textColor=MUTED)
MATCH = ParagraphStyle("Match", parent=CELL, textColor=TEAL, fontName="Helvetica-Bold")


def amount(paise, *, signed=False):
    if paise is None:
        return "-"
    sign = "-" if paise < 0 else "+" if signed and paise else ""
    rupees, fraction = divmod(abs(paise), 100)
    return f"{sign}{rupees:,}.{fraction:02d}"


def category(row):
    label = normalized_label(row.get("description"))
    return next((safe for fragment, safe in ITEM_LABELS if fragment in label), "Item")


def indexed_lines(document, prefix):
    return {row["id"]: (f"{prefix}{number}", row) for number, row in enumerate(document["lines"], 1)}


def row_name(index, row_id):
    if row_id is None:
        return "-"
    mark, row = index[row_id]
    return f"<b>{mark}</b> {category(row)}"


def table(rows, widths, highlights=(), *, numeric_from=1):
    elements = [[Paragraph(str(value), HEAD) for value in rows[0]]]
    for row in rows[1:]:
        elements.append([Paragraph(value, RIGHT if pos >= numeric_from else CELL) for pos, value in enumerate(row)])
    result = LongTable(elements, colWidths=widths, repeatRows=1, hAlign="LEFT")
    commands = [
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, PLAIN]),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LINEBELOW", (0, -1), (-1, -1), 0.35, RULE),
    ]
    commands.extend(("BACKGROUND", (0, index), (-1, index), color) for index, color in highlights)
    result.setStyle(TableStyle(commands))
    return result


def displayed_adjustment(entry):
    kind = entry["kind"]
    negative = kind in {"fixed_discount", "unallocated_discount", "discount_bps"}
    label = "Discount" if negative else "Tax" if kind == "tax_bps" else "Tax or fee"
    if "paise" in entry:
        value = amount(-entry["paise"] if negative else entry["paise"], signed=True)
    else:
        value = f'{"-" if negative else "+"}{entry["bps"] / 100:g}%'
    return label, "-", "-", value


def document_table(index, document, width):
    rows = [("Line / item category", "Qty", "Unit INR", "Amount INR")]
    for mark, row in index.values():
        qty = row.get("quantity")
        unit = None if row.get("amount_only") else row.get("unit_paise")
        rows.append((f"<b>{mark}</b> {category(row)}", str(qty) if qty is not None else "-", amount(unit), amount(row["line_paise"])))
    rows.extend(displayed_adjustment(row) for row in document.get("adjustments", []))
    if document.get("roundoff_paise"):
        rows.append(("Round-off", "-", "-", amount(document["roundoff_paise"], signed=True)))
    rows.append(("<b>Grand total</b>", "-", "-", f'<b>{amount(document["printed_total_paise"])}</b>'))
    return table(rows, [width-186, 44, 68, 74], [(len(rows)-1, TINT)])


def render_evidence_report(original, revised, comparison, payment, *, synthetic=False):
    buffer = BytesIO()
    pdf = SimpleDocTemplate(
        buffer, pagesize=A4, leftMargin=39, rightMargin=39, topMargin=40, bottomMargin=47,
        title="Bill Check evidence report", author="BachatCopilot", subject="Redacted bill comparison",
    )
    width = pdf.width - 12  # Frame padding
    delta = comparison["delta_paise"]
    matched = payment and payment["amount_paise"] == comparison["revised_paise"]
    source = "Bank SMS" if matched and payment["source"] == "sms" else "UPI screenshot"
    before = indexed_lines(original, "O")
    after = indexed_lines(revised, "R")
    story = [
        Paragraph("SYNTHETIC JUDGE DEMO / NOT A REAL PAYMENT" if synthetic else "BACHATCOPILOT / BILL CHECK", SMALL),
        Paragraph("Redacted evidence report", TITLE),
        Paragraph("Reviewed financial extracts from the original and revised documents. "
                  "Line labels use categories. Source images, personal details and payment references are omitted.", SMALL),
    ]
    metrics = LongTable([
        [Paragraph(label, METRIC_LABEL) for label in ("Original total / INR", "Revised total / INR", "Invoice change / INR")],
        [Paragraph(value, METRIC) for value in (amount(comparison["original_paise"]), amount(comparison["revised_paise"]), amount(delta, signed=True))],
    ], colWidths=[width / 3] * 3, hAlign="LEFT")
    metrics.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), TINT),
                                 ("TOPPADDING", (0, 0), (-1, -1), 7),
                                 ("BOTTOMPADDING", (0, 0), (-1, -1), 7)]))
    story.extend([metrics, Paragraph("Payment evidence", SECTION)])
    if matched:
        story.append(Paragraph(f"Evidence matched / {source} / INR {amount(payment['amount_paise'])}", MATCH))
        story.append(Paragraph("The user confirmed an evidence match. Bank verification was not performed.", SMALL))
    else:
        story.append(Paragraph("No confirmed payment match. The figures below compare document totals.", TEXT))
    for warning in comparison["warnings"]:
        # Warnings from compare_documents are fixed messages.
        story.append(Paragraph(warning, SMALL))

    story.append(Paragraph("Highlighted changes", SECTION))
    changes = [("Finding", "Original line", "Revised line", "Change INR")]
    highlights = []
    for line in comparison["lines"]:
        if line["status"] == "unchanged":
            continue
        status = STATUSES[line["status"]]
        fields = ", ".join(CHANGE_LABELS[field] for field in line.get("changed", []))
        finding = f"<b>{status}</b>" + (f"<br/>{fields}" if fields else "")
        change = line["delta_paise"]
        highlights.append((len(changes), AMBER if change > 0 else TINT))
        changes.append((finding, row_name(before, line["original_id"]), row_name(after, line["revised_id"]), amount(change, signed=True)))
    adjustment_delta = comparison["revised_adjustments_paise"] - comparison["original_adjustments_paise"]
    if adjustment_delta:
        highlights.append((len(changes), AMBER if adjustment_delta > 0 else TINT))
        changes.append(("<b>Net adjustments</b>", amount(comparison["original_adjustments_paise"], signed=True),
                        amount(comparison["revised_adjustments_paise"], signed=True), amount(adjustment_delta, signed=True)))
    if len(changes) > 1:
        col = (width - 78) / 3
        story.append(table(changes, [col, col, col, 78], highlights, numeric_from=3))
    else:
        story.append(Paragraph("No line or net adjustment changes were identified.", TEXT))

    for name, index, doc in (
        ("Original estimate / bill", before, original),
        ("Revised invoice / bill", after, revised),
    ):
        story.append(Paragraph(name, SECTION))
        story.append(document_table(index, doc, width))

    def footer(canvas, doc):
        y = 31
        canvas.setStrokeColor(RULE)
        canvas.line(45, y + 8, A4[0] - 45, y + 8)
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(MUTED)
        canvas.drawString(45, y - 4, "BachatCopilot / Redacted document comparison")
        canvas.drawRightString(A4[0] - 45, y - 4, f"Page {doc.page}")

    pdf.build(story, onFirstPage=footer, onLaterPages=footer)
    return buffer.getvalue()
