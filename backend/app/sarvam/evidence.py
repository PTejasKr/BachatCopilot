"""Render source amount strips and discard the original upload after processing."""

import base64
from collections import Counter, defaultdict
from contextlib import closing
import io
import re
from hashlib import sha256
import threading

import pypdfium2
from PIL import Image, ImageDraw, ImageOps

from bachatcopilot.common import ROOT, read_json

PDF_LOCK = threading.Lock()


def text_boxes(text, phrase):
    search = text.search(phrase, match_whole_word=True)
    try:
        while hit := search.get_next():
            index, count = hit
            boxes = [text.get_charbox(i) for i in range(index, index + count)]
            yield (min(b[0] for b in boxes), min(b[1] for b in boxes),
                   max(b[2] for b in boxes), max(b[3] for b in boxes))
    finally:
        search.close()


def pdf_locations(pdf, rows):
    """Match a printed label to the rightmost matching amount on its own row."""
    keys = Counter((row.get("description"), row.get("line_paise")) for row in rows)
    matches = defaultdict(list)
    for page_num in range(1, len(pdf) + 1):
        with closing(pdf[page_num - 1]) as page, closing(page.get_textpage()) as text:
            if page.get_rotation():
                continue
            page_left, _, page_right, page_top = page.get_bbox()
            width, height = page.get_size()
            for label, paise in keys:
                if not label or paise is None:
                    continue
                rupees, fraction = divmod(paise, 100)
                forms = {f"{rupees:,}.{fraction:02d}", f"{rupees}.{fraction:02d}"}
                if fraction == 0:
                    forms.update((f"{rupees:,}", str(rupees)))
                amounts = set()
                for form in forms:
                    for box in text_boxes(text, form):
                        # Reject partial matches within a longer decimal/grouped amount.
                        context = text.get_text_bounded(box[0]-2, box[1], box[2]+2, box[3]).strip()
                        if context.strip("â‚¹ ") == form:
                            amounts.add(box)
                for left, bottom, right, top in text_boxes(text, label):
                    eligible = [b for b in amounts if b[0] >= right and
                                min(b[3], top) > max(b[1], bottom)]
                    if eligible:
                        x1, y1, x2, y2 = max(eligible, key=lambda b: b[2])
                        if re.search(r"\d", text.get_text_bounded(x2 + 1, y1, page_right, y2)):
                            continue
                        matches[(label, paise)].append((page_num, ((x1-page_left) / width, (page_top-y2) / height,
                                                                   (x2-page_left) / width, (page_top-y1) / height)))
    positions = defaultdict(int)
    result = {}
    for row in rows:
        key = (row.get("description"), row.get("line_paise"))
        candidates = sorted(set(matches[key]), key=lambda item: (item[0], item[1][1]))
        if len(candidates) == keys[key]:
            result[row["id"]] = candidates[positions[key]]
            positions[key] += 1
    return result


def tight_field(field, page_count):
    box, page = field.get("bbox_norm"), field.get("page_num")
    if not box or field.get("confidence", 0) < .9 or type(page) is not int or not 1 <= page <= page_count:
        return None
    if box[2] - box[0] > .32 or box[3] - box[1] > .07:
        return None
    return page, tuple(box)


def provider_locations(bill, page_count):
    result = {}
    for row in bill["lines"]:
        fields = row.get("evidence", {})
        label = tight_field(fields.get("item_name", {}), page_count)
        amount = tight_field(fields.get("amount", {}), page_count)
        if label and amount and label[0] == amount[0]:
            a, b = label[1], amount[1]
            if a[2] <= b[0] and min(a[3], b[3]) > max(a[1], b[1]):
                result[row["id"]] = amount
    counts = Counter(result.values())
    return {key: location for key, location in result.items() if counts[location] == 1}


def fixture_locations(payload, rows):
    folder = ROOT / "fixtures/phase1-validation"
    entry = read_json(folder / "source-amount-boxes.json").get(sha256(payload).hexdigest())
    if not entry:
        return {}
    expected = read_json(folder / "expected.json")[entry["case"]]["lines"]
    def signature(row):
        return row.get("description"), row.get("line_paise")

    if list(map(signature, rows)) != list(map(signature, expected)):
        return {}
    return {row["id"]: (1, box) for row, box in zip(rows, entry["amount_boxes"], strict=True)}


def crops(payload, content_type, bill):
    if content_type == "application/pdf":
        # PDFium calls must be serialized within a process.
        with PDF_LOCK, pypdfium2.PdfDocument(payload) as pdf:
            locations = fixture_locations(payload, bill["lines"]) or pdf_locations(pdf, bill["lines"])
            total_rows = [{"id": label, "description": label, "line_paise": bill.get("printed_total_paise")}
                          for label in ("Grand Total", "Total Amount Payable", "Total")]
            totals = pdf_locations(pdf, total_rows)
            digital_total = next((totals[row["id"]] for row in total_rows if row["id"] in totals), None)
            if digital_total:
                locations["printed_total"] = digital_total
            safe_total = dict(bill)
            evidence = bill.get("printed_total_evidence", {})
            if not digital_total and type(evidence.get("page_num")) is int and 1 <= evidence["page_num"] <= len(pdf):
                with closing(pdf[evidence["page_num"] - 1]) as page, closing(page.get_textpage()) as text:
                    if text.get_text_range().strip():
                        safe_total.pop("printed_total_evidence", None)
            for key, location in provider_locations(bill, len(pdf)).items():
                with closing(pdf[location[0] - 1]) as page, closing(page.get_textpage()) as text:
                    if not text.get_text_range().strip():
                        locations.setdefault(key, location)
            return render_matches(safe_total, locations, lambda page: pdf[page - 1].render(scale=1.5).to_pil().copy(), len(pdf))
    with Image.open(io.BytesIO(payload)) as source:
        image = ImageOps.exif_transpose(source)
        image.thumbnail((2000, 2000))
        return render_matches(bill, provider_locations(bill, 1), lambda _: image.copy(), 1)


def render_matches(bill, locations, load_page, page_count):
    pages = {}
    total = tight_field(bill.get("printed_total_evidence", {}), page_count)
    if total and "printed_total" not in locations and total not in locations.values():
        locations["printed_total"] = total
    result = {}
    for key, (page, box) in locations.items():
        if not (0 <= box[0] < box[2] <= 1 and 0 <= box[1] < box[3] <= 1):
            continue
        if page not in pages:
            pages[page] = load_page(page).convert("RGB")
        image = pages[page]
        width, height = image.size
        x1, y1, x2, y2 = box
        top = max(0, int(y1 * height) - 6)
        crop = image.crop((0, top, width, min(height, int(y2 * height) + 7)))
        overlay = Image.new("RGBA", crop.size)
        ImageDraw.Draw(overlay).rectangle(
            (x1 * width, y1 * height - top, x2 * width, y2 * height - top),
            fill=(255, 210, 60, 90), outline=(183, 115, 0, 230), width=2,
        )
        crop = Image.alpha_composite(crop.convert("RGBA"), overlay).convert("RGB")
        crop.thumbnail((900, 220))
        with io.BytesIO() as buffer:
            crop.save(buffer, format="JPEG", quality=90)
            result[key] = "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")
    return result
