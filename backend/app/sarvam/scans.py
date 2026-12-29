"""In-memory, expiring quote scans with server-owned review and speech."""

import asyncio
import io
import re
import time
from copy import deepcopy
from datetime import date
from hashlib import sha256
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from PIL import Image
from pydantic import BaseModel, Field
from pypdf import PdfReader
from starlette.concurrency import run_in_threadpool

from bachatcopilot.bill_comparison import compare_documents
from bachatcopilot.bills import analyze_bill
from bachatcopilot.common import ROOT, ist_today, load_corpus, read_json
from bachatcopilot.demos import load_demo

from . import make_client
from .evidence import crops
from .extract import extract_bill, set_line_price
from .llm import ELECTIVE, attach_part_identifiers, draft_openers, map_rows, scripts_for
from .prism import classify
from .tts import stream_audio

router = APIRouter(prefix="/api")
FIXTURE = ROOT / "fixtures/documents/activa-service.pdf"
REPLAY = ROOT / "fixtures/replays/activa-service.json"
MAX_UPLOAD = 5 * 1024 * 1024
SCAN_TTL = 20 * 60
scans = {}


class CorrectedRow(BaseModel):
    id: str | None = Field(default=None, min_length=1, max_length=64)
    description: str = Field(min_length=1, max_length=250, pattern=r"\S")
    quantity: int | None = Field(default=None, ge=1, le=10000)
    line_paise: int = Field(ge=0, le=10**10)
    unit_paise: int | None = Field(default=None, ge=0, le=10**10)


class CorrectedAdjustment(BaseModel):
    source_index: int | None = Field(default=None, ge=0, lt=50, strict=True)
    description: str | None = Field(default=None, max_length=250)
    kind: Literal["unallocated_charge", "unallocated_discount"]
    paise: int = Field(ge=0, le=10**10)


class Correction(BaseModel):
    revision: int | None = Field(default=None, ge=0, strict=True)
    lines: list[CorrectedRow] = Field(min_length=1, max_length=100)
    printed_total_paise: int = Field(ge=0, le=10**10)
    adjustments: list[CorrectedAdjustment] | None = Field(default=None, max_length=50)


def scan_by_id(scan_id):
    scan = scans.get(scan_id)
    if not scan or scan["expires"] <= time.monotonic():
        scans.pop(scan_id, None)
        raise HTTPException(404, "Scan expired or unavailable.")
    return scan


def public(scan):
    return {key: value for key, value in scan.items() if key not in {"client", "expires", "upload_fingerprint"} and not key.startswith("payment_")}


def elapsed(start):
    return round((time.perf_counter() - start) * 1000)


class QuoteChoices(BaseModel):
    revision: int = Field(ge=0, strict=True)
    actions: dict[str, Literal["keep", "reference", "skip"]]


def evaluate(scan, actions=None):
    corpus = load_corpus()
    if scan["mode"] == "live":
        corpus = [ref for ref in corpus if ref["kind"] != "mrp"
                  or ref.get("verified_listing_date")]
    bill = scan["document"]
    as_of = date.fromisoformat(bill["date"]) if scan["mode"] == "offline_fixture" else None
    analysis = analyze_bill(bill, corpus, actions, as_of=as_of)
    if bill.get("incomplete"):
        analysis.update(status="review", issues=["The document was only partially read. Upload it again."],
                        proposed_paise=None, potential_difference_paise=None, estimate_reduction_percent=None, findings=[])
    if actions and analysis["status"] != "ready":
        raise ValueError("These selections need a revised tax, discount or fee breakdown.")
    source_ids = {ref_id for finding in analysis["findings"] for ref_id in finding["references"]}
    scan.update(
        analysis=analysis, scripts=scripts_for(analysis, corpus, scan.get("openers", {})),
        status=analysis["status"], references=[ref for ref in corpus if ref["id"] in source_ids],
        revision=scan.get("revision", -1) + 1,
    )


class DocumentComparison(BaseModel):
    original_id: str = Field(min_length=1, max_length=64)
    revised_id: str = Field(min_length=1, max_length=64)
    original_revision: int = Field(ge=0, strict=True)
    revised_revision: int = Field(ge=0, strict=True)
    links: dict[str, str] = Field(default_factory=dict, max_length=100)


@router.post("/bill-comparison")
async def compare_scans(selection: DocumentComparison):
    if selection.original_id == selection.revised_id:
        raise HTTPException(422, "Upload the original and revised documents separately.")
    original = scan_by_id(selection.original_id)
    revised = scan_by_id(selection.revised_id)
    for scan, revision in ((original, selection.original_revision), (revised, selection.revised_revision)):
        if scan["status"] != "ready" or scan.get("revision") != revision:
            raise HTTPException(409, "Review and refresh both documents before comparing.")
    try:
        return compare_documents(original["document"], revised["document"], selection.links)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.post("/scans/{scan_id}/choices")
async def choose_scan(scan_id: str, choices: QuoteChoices):
    scan = scan_by_id(scan_id)
    if scan["status"] != "ready" or scan["mode"] == "live_replay" or scan["revision"] != choices.revision:
        raise HTTPException(409, "The quote has changed. Refresh before changing selections.")
    try:
        evaluate(scan, choices.actions)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    scan["trace"]["speech"] = {}
    return public(scan)


async def run_scan(scan, client, filename, payload, content_type, language):
    trace = scan["trace"]
    try:
        if client is None:
            scan["document"] = load_demo("activa-service", load_corpus())["document"]
            evaluate(scan)
            return
        start = time.perf_counter()
        bill = await extract_bill(client, filename, payload, content_type, scan["scan_id"], language, trace)
        trace["extract_ms"] = elapsed(start)
        scan["document"] = bill
        try:
            scan["crops"] = await asyncio.to_thread(crops, payload, content_type, bill)
        except Exception:
            trace["crops"] = "unavailable"
        del payload
        start = time.perf_counter()
        scan["analysis"] = analyze_bill(bill, [], as_of=ist_today())
        trace["checksum_ms"] = elapsed(start)
        if scan["analysis"]["status"] == "ready" and not bill["incomplete"]:
            await assess(scan, client)
        else:
            evaluate(scan)
    except Exception as exc:
        code = getattr(exc, "status_code", None)
        trace["error"] = {"type": type(exc).__name__, "provider_http_status": code}
        scan.update(status="failed", message="The scan could not finish. Try the synthetic sample or upload again.")


async def assess(scan, client):
    bill, trace = scan["document"], scan["trace"]
    attach_part_identifiers(bill["lines"], load_corpus())
    started = time.perf_counter()
    try:
        await asyncio.to_thread(map_rows, client, bill["lines"])
    except Exception as exc:
        trace["mapping_fallback"] = True
        if getattr(exc, "status_code", None) in (402, 429):
            evaluate(scan)
            return
    trace["mapping_ms"] = elapsed(started)
    if bill["domain"] == "ac" and (bill.get("equipment_brand") or "").upper() == "LG":
        for row in bill["lines"]:
            if re.search(r"\b(?:gas|refrigerant)\s+(?:re)?(?:fill|charg)", row["description"], re.I):
                row["facts"].update(brand="LG", service="gas_charging")
    started = time.perf_counter()
    try:
        decisions = await asyncio.to_thread(classify, client, bill["lines"])
    except Exception as exc:
        decisions = {}
        trace["prism_unavailable"] = True
        if getattr(exc, "status_code", None) in (402, 429):
            evaluate(scan)
            return
    trace.update(prism_ms=elapsed(started), prism=decisions)
    for row in bill["lines"]:
        row["optional_confirmed"] = (
            bill.get("document_kind") == "estimate"
            and row.get("canonical_key") == "cosmetic_polish"
            and bool(ELECTIVE.search(row["description"] or ""))
            and decisions.get(row["id"], {}).get("label") == "optional_upsell"
        )
    started = time.perf_counter()
    try:
        scan["openers"] = await asyncio.to_thread(draft_openers, client)
    except Exception:
        trace["script_template_fallback"] = True
    trace["script_ms"] = elapsed(started)
    evaluate(scan)


INVOICE_NUMBER = re.compile(
    r"\binvoice[ \t]+(?:number|no\.?|#)[ \t:]*([A-Z0-9][A-Z0-9/-]{4,63})\b",
    re.IGNORECASE,
)


def has_distinct_invoice_numbers(pages):
    identifiers = set()
    for page in pages:
        try:
            text = (page.extract_text(extraction_mode="layout") or "").replace("\xa0", " ")
        except Exception:
            # Image-only or unusual PDFs can still be checked by Document AI.
            continue
        page_ids = {match.upper() for match in INVOICE_NUMBER.findall(text)
                    if any(char.isdigit() for char in match)}
        if len(page_ids) == 1:
            identifiers.update(page_ids)
        if len(identifiers) > 1:
            return True
    return False


def check_upload(payload, content_type):
    try:
        if content_type == "application/pdf":
            pages = PdfReader(io.BytesIO(payload)).pages
            if not 1 <= len(pages) <= 3:
                raise HTTPException(422, "Upload a PDF with 1–3 pages. Split longer documents before uploading.")
            if len(pages) > 1 and has_distinct_invoice_numbers(pages):
                raise HTTPException(422, "This PDF contains different invoice numbers. Upload each invoice separately.")
        else:
            with Image.open(io.BytesIO(payload)) as image:
                if image.format != {"image/png": "PNG", "image/jpeg": "JPEG"}[content_type]:
                    raise ValueError()
                if image.width * image.height > 20_000_000:
                    raise ValueError()
                image.verify()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(422, "Use a valid PDF of up to three pages or a JPEG/PNG up to 20 megapixels.") from exc


@router.get("/scans/sample")
def sample():
    return FileResponse(FIXTURE, media_type="application/pdf", filename=FIXTURE.name)


@router.get("/activa-replay")
def activa_replay():
    if not REPLAY.exists():
        raise HTTPException(404, "A live replay has not been captured.")
    return read_json(REPLAY)


@router.get("/activa-replay/speech")
def activa_replay_speech():
    audio = REPLAY.with_suffix(".mp3")
    if not audio.exists():
        raise HTTPException(404, "Replay audio is unavailable.")
    return FileResponse(audio, media_type="audio/mpeg")


@router.post("/scans", status_code=202)
async def submit_scan(
    background_tasks: BackgroundTasks, file: Annotated[UploadFile, File()],
    language: Annotated[Literal["en-IN", "hi-IN"], Form()] = "en-IN",
):
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type not in {"application/pdf", "image/jpeg", "image/png"}:
        raise HTTPException(415, "Upload a PDF, JPEG or PNG.")
    payload = await file.read(MAX_UPLOAD + 1)
    await file.close()
    if not payload or len(payload) > MAX_UPLOAD:
        raise HTTPException(413, "Upload a nonempty file of up to 5 MB.")
    client = make_client()
    if client is None and payload != FIXTURE.read_bytes():
        raise HTTPException(503, "Live extraction is unavailable. Use the synthetic Activa sample.")
    await run_in_threadpool(check_upload, payload, content_type)
    now = time.monotonic()
    for old_id in list(scans):
        if scans[old_id]["expires"] <= now:
            del scans[old_id]
    if sum(scan["status"] == "processing" for scan in scans.values()) >= 3 or len(scans) >= 40:
        raise HTTPException(429, "Scan capacity reached. Try again later.")
    scan_id = uuid4().hex
    scan = {"scan_id": scan_id, "status": "processing",
            "mode": "live" if client else "offline_fixture", "expires": now + SCAN_TTL,
            "trace": {"speech": {}}, "crops": {}, "upload_fingerprint": sha256(payload).hexdigest()}
    scans[scan_id] = scan
    # Use a generic name so personal filenames never reach downstream services.
    extension = {"application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png"}[content_type]
    background_tasks.add_task(run_scan, scan, client, f"estimate.{extension}", payload, content_type, language)
    return {"scan_id": scan_id, "status": "processing"}


@router.get("/scans/{scan_id}")
async def get_scan(scan_id: str):
    return public(scan_by_id(scan_id))


@router.post("/scans/{scan_id}/review", status_code=202)
async def correct_scan(scan_id: str, correction: Correction, background_tasks: BackgroundTasks):
    scan = scan_by_id(scan_id)
    if (scan["status"] not in {"review", "ready"} or scan["mode"] == "live_replay"
            or scan["document"].get("incomplete")):
        raise HTTPException(409, "This scan cannot be corrected. Upload the document again.")
    if correction.revision is not None and correction.revision != scan["revision"]:
        raise HTTPException(409, "The bill changed. Refresh it before confirming edits.")

    previous = scan["document"]
    bill = deepcopy(previous)
    old_lines = {row["id"]: row for row in bill["lines"]}
    old_adjustments = bill.get("adjustments", [])
    existing_ids = [row.id for row in correction.lines if row.id is not None]
    structural_edit = correction.revision is not None
    if not structural_edit and [row.id for row in correction.lines] != list(old_lines):
        raise HTTPException(422, "Confirm each existing line in order.")
    if len(set(existing_ids)) != len(existing_ids) or set(existing_ids) - old_lines.keys():
        raise HTTPException(422, "Each existing line can appear only once.")
    if any(row.unit_paise is not None and row.quantity is None for row in correction.lines):
        raise HTTPException(422, "Enter a quantity when confirming a printed unit price.")

    revised_lines = []
    for corrected in correction.lines:
        if corrected.id is None:
            row = {"id": "manual-" + uuid4().hex, "facts": {}, "added_in_review": True}
        else:
            row = old_lines[corrected.id]
            if row["description"] != corrected.description:
                row["facts"] = {}
                row.pop("canonical_key", None)
                row.pop("optional_confirmed", None)
        row.update(corrected.model_dump(exclude={"id"}), confidence_bps=10000)
        row["amount_only"] = corrected.unit_paise is None
        if row["amount_only"]:
            set_line_price(row)
        revised_lines.append(row)

    if correction.adjustments is not None:
        indexes = [adj.source_index for adj in correction.adjustments]
        if not structural_edit:
            if len(indexes) != len(old_adjustments):
                raise HTTPException(422, "Confirm each existing adjustment in order.")
            indexes = list(range(len(indexes)))
        retained = [index for index in indexes if index is not None]
        if len(set(retained)) != len(retained) or any(index >= len(old_adjustments) for index in retained):
            raise HTTPException(422, "Each existing adjustment can appear only once.")
        revised_adjustments = []
        for index, corrected in zip(indexes, correction.adjustments, strict=True):
            item = old_adjustments[index] if index is not None else {"added_in_review": True}
            item.update(corrected.model_dump(exclude={"source_index"}, exclude_none=True), confidence_bps=10000)
            revised_adjustments.append(item)
        bill["adjustments"] = revised_adjustments
    bill.update(lines=revised_lines, printed_total_paise=correction.printed_total_paise,
                printed_total_confidence_bps=10000)
    client = make_client()
    # An edited description or amount may refer to a different printed charge.
    original_lines = {row["id"]: row for row in previous["lines"]}
    changed = {row["id"] for row in revised_lines if row["id"] in old_lines and
               any(row[key] != original_lines[row["id"]][key] for key in ("description", "line_paise"))}
    if previous["printed_total_paise"] != correction.printed_total_paise:
        changed.add("printed_total")
    scan["crops"] = {key: image for key, image in scan.get("crops", {}).items() if key not in changed}
    scan.setdefault("original_document", previous)
    scan["document"] = bill
    scan["trace"]["speech"] = {}
    if client is None or analyze_bill(bill, [])["status"] != "ready":
        evaluate(scan)
    else:
        scan["status"] = "processing"
        background_tasks.add_task(assess, scan, client)
    return {"scan_id": scan_id, "status": scan["status"]}


@router.get("/scans/{scan_id}/speech")
async def speech(scan_id: str, language: Literal["en-IN", "hi-IN"] = "en-IN",
                 tone: Literal["polite", "firm"] = "polite", revision: int | None = None):
    scan = scan_by_id(scan_id)
    if scan["status"] != "ready":
        raise HTTPException(409, "Review the bill before playing speech.")
    if revision is not None and revision != scan.get("revision"):
        raise HTTPException(409, "The counter-offer has changed.")
    client = make_client() if scan["mode"] == "live" else None
    if client is None:
        if scan["mode"] == "live_replay" and (language, tone) == ("en-IN", "polite"):
            audio = REPLAY.with_suffix(".mp3")
            if audio.exists():
                return FileResponse(audio, media_type="audio/mpeg")
        raise HTTPException(503, "Live speech is unavailable. Use the on-screen counter-offer.")
    script = scan.get("scripts", {}).get(language, {}).get(tone)
    if not script:
        raise HTTPException(409, "Counter-offer wording is unavailable for this language or tone.")
    timings = {}
    scan["trace"]["speech"][f"{language}/{tone}"] = timings
    iterator = stream_audio(client, script, language, tone, timings)
    # Prime one chunk to report upstream failures before committing audio headers.
    def first_chunk():
        return next(iterator, None)

    try:
        first = await run_in_threadpool(first_chunk)
    except Exception as exc:
        iterator.close()
        raise HTTPException(502, "Sarvam speech is temporarily unavailable.") from exc
    if first is None:
        iterator.close()
        raise HTTPException(502, "Sarvam returned no speech.")

    def chunks():
        try:
            yield first
            yield from iterator
        finally:
            iterator.close()

    return StreamingResponse(chunks(), media_type="audio/mpeg", headers={"Cache-Control": "no-store"})
