"""Check the deployed app with the keyless Activa and spoken quote samples."""

import argparse
import json
from time import monotonic, sleep
from urllib.request import Request, urlopen


DEFAULT_URL = "https://bachatcopilot-43vn.onrender.com"


def read(base, path, *, payload=None, content_type=None):
    headers = {"Content-Type": content_type} if content_type else {}
    request = Request(base + path, data=payload, headers=headers)
    with urlopen(request, timeout=45) as response:
        return response.read()


def post_json(base, path, data):
    return json.loads(read(base, path, payload=json.dumps(data).encode(), content_type="application/json"))


def check(condition, message):
    if not condition:
        raise RuntimeError(message)


def scan_sample(base):
    pdf = read(base, "/api/scans/sample")
    check(pdf.startswith(b"%PDF"), "Sample endpoint did not return a PDF")
    boundary = "bachat-release-check-sample"
    payload = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="activa-service.pdf"\r\n'
        "Content-Type: application/pdf\r\n\r\n"
    ).encode() + pdf + f"\r\n--{boundary}--\r\n".encode()
    start = json.loads(read(base, "/api/scans", payload=payload,
                            content_type="multipart/form-data; boundary=" + boundary))
    path = "/api/scans/" + start["scan_id"]
    deadline = monotonic() + 30
    while monotonic() < deadline:
        scan = json.loads(read(base, path))
        if scan["status"] != "processing":
            check(scan["status"] == "ready" and scan["mode"] == "offline_fixture",
                  "The keyless sample scan was not ready")
            check(scan["analysis"]["computed_paise"] == 115400, "Unexpected Activa scan total")
            return path, scan
        sleep(1)
    raise TimeoutError("The keyless sample scan stayed in processing")


def smoke(base):
    check(json.loads(read(base, "/healthz")) == {"status": "ok"}, "Health endpoint did not report OK")
    for path in ("/", "/app"):
        check(b"BachatCopilot" in read(base, path), f"{path} did not return the app")
    demo = json.loads(read(base, "/api/demos/activa-service"))
    check(demo["analysis"]["proposed_paise"] == 80400, "Unexpected Activa replay counter-offer")
    print("PASS health, public pages, and Activa replay")

    path, scan = scan_sample(base)
    voice = json.loads(read(base, "/api/ledger/voice-log", payload=b"purpose=quote&sample=true",
                            content_type="application/x-www-form-urlencoded"))
    check(voice["mode"] == "sample" and voice["expense"] is None, "Voice sample was not isolated")
    quote = {"revision": scan["revision"], "transcript": voice["transcript"], "quote_kind": "fixed",
             "lower": "1000", "basis": "same_scope", "speaker": "recap", "confirmed": True}
    result = post_json(base, path + "/spoken-quote", quote)
    check(result["difference_low_paise"] == result["difference_high_paise"] == 15400,
          "Unexpected spoken-to-written quote difference")
    result = post_json(base, path + "/spoken-quote", {
        **quote, "transcript": "The workshop quoted ₹1,000 plus parts.", "basis": "parts_extra",
    })
    check(result["status"] == "scope_review" and result["difference_low_paise"] is None,
          "A quote with parts charged separately was treated as comparable")
    print("PASS keyless upload and spoken quote scope checks")

    for language in ("en-IN", "hi-IN"):
        draft = post_json(base, path + "/spoken-quote/message", {**quote, "language": language})
        check(draft["language"] == language and all(value in draft["text"] for value in ("₹1,000", "₹1,154")),
              f"{language} draft changed the confirmed amounts")
    print("PASS English and Hindi drafts with intact amounts")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default=DEFAULT_URL, help="Origin of a running BachatCopilot deployment")
    smoke(parser.parse_args().base_url.rstrip("/"))
