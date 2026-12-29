"use client";
import ProtectedAudio from "./protected-audio";
import {access, request} from "./session";

import { useEffect, useRef, useState } from "react";
import { Payment, Comparison } from "./xray-outcome";
import { money as formatMoney } from "./ui";
import { TranslateText } from "./translate";
import BillRevision from "./bill-revision";
import BillReview from "./bill-review";
import ScanSummary from "./scan-summary";
import VisualBillXray from "./visual-bill-xray";
import SpokenQuote from "./spoken-quote";
import sampleStyles from "./sample-preview.module.css";

const money = (paise) => paise == null ? "Unread" : formatMoney(paise);

async function read(response) {
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Check the document fields and retry.");
  return data;
}

export default function ActivaScan({ honda, onStart, showResult, record, saveHistory, locale, target, t, children, initialReplay, original, openAccess, initialFile, quoteText, stagedPayment, paidInvoice, onReviewedReceipt }) {
  const submitting = useRef(false);
  const counterOffer = useRef(null);
  function showCounterOffer() {
    counterOffer.current?.focus();
  }
  const replayRequest = useRef(null);
  const [paid,setPaid] = useState("");
  const [file, setFile] = useState(initialFile || null);
  const [scan, setScan] = useState(null);
  const [pending, setPending] = useState(Boolean(initialReplay));
  const [error, setError] = useState("");
  const [inspect, setInspect] = useState(null);
  const [tone, setTone] = useState("polite");
  const [language, setLanguage] = useState("en-IN");
  const [audioError, setAudioError] = useState(false);
  const [editing, setEditing] = useState(false);
  const [compare, setCompare] = useState(false);
  const id = scan?.scan_id;
  useEffect(() => setLanguage(locale), [locale]);

  function showReplay(result) {
    setScan(result);
    setEditing(false);
    setPaid("");
    setInspect(result.analysis?.findings?.find(finding=>finding.references.includes(honda.id))?.id || null);
    setLanguage("en-IN");
    setTone("polite");
  }

  useEffect(()=>{
    if(!initialReplay) return;
    let active=true;
    replayRequest.current ??= request("/api/activa-replay",{offline:true}).then(read);
    replayRequest.current.then(result=>{if(active) showReplay(result)})
      .catch(e=>{if(active) setError(e.message)})
      .finally(()=>{if(active) setPending(false)});
    return ()=>{active=false};
  },[initialReplay]);

  async function refresh() {
    if (!id) return;
    const updated = await read(await request("/api/scans/" + id, { cache: "no-store" }));
    setScan(current => current?.scan_id === id && (current.revision ?? 0) <= (updated.revision ?? 0) ? updated : current);
  }

  useEffect(() => {
    if (!id || scan.status !== "processing") return;
    const controller = new AbortController();
    let timer;
    async function poll() {
      try {
        const result = await read(await request("/api/scans/" + id, { signal: controller.signal, cache: "no-store" }));
        if (controller.signal.aborted) return;
        if (result.mode === "live_replay" && result.status === "ready") showReplay(result);
        else setScan(result);
        if (result.status === "processing") timer = setTimeout(poll, 900);
      } catch (e) {
        if (!controller.signal.aborted) setError(e.message);
      }
    }
    timer = setTimeout(poll, 700);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [id, scan?.status]);

  async function submit(sample) {
    if (submitting.current || (!sample && access().mode === "demo")) return;
    submitting.current = true;
    onStart();
    setPending(true);
    setError("");
    setScan(null);
    setCompare(false);
    setEditing(false);
    setPaid("");
    setInspect(null);
    setAudioError(false);
    try {
      const data = new FormData();
      if (sample) {
        const response = await request("/api/scans/sample");
        if (!response.ok) throw new Error("Start the BachatCopilot API to run the Activa scan.");
        data.set("file", await response.blob(), "activa-service.pdf");
      } else {
        data.set("file", file);
      }
      setScan(await read(await request("/api/scans", { method: "POST", body: data, offline: sample })));
    } catch (e) {
      setError(e.message);
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  async function review(correction) {
    setPending(true);
    setError("");
    try {
      const updated = await read(await request("/api/scans/" + id + "/review", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(correction),
      }));
      if (updated.status === "processing") setScan(updated);
      else await refresh();
      setEditing(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setPending(false);
    }
  }

  async function choose(lineId, action) {
    setPending(true);
    setError("");
    setAudioError(false);
    try {
      const actions = Object.fromEntries(scan.analysis.findings.map(finding => [finding.id, finding.action]));
      actions[lineId] = action;
      const updated = await read(await request("/api/scans/" + id + "/choices", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: scan.revision, actions }),
      }));
      setScan(updated);
    } catch (e) {
      setError(e.message);
    } finally {
      setPending(false);
    }
  }

  const analysis = scan?.analysis;
  const speech = scan?.scripts?.[language]?.[tone];
  const replayAudio = scan?.mode === "live_replay" && language === "en-IN" && tone === "polite";
  const ready = showResult && scan?.status === "ready" && !editing;
  function preparePurchase() {
    const doc=scan.document;
    onReviewedReceipt({merchant:doc.merchant||"",amount:(doc.printed_total_paise/100).toFixed(2),
      date:doc.document_date||undefined,category:"Shopping",
      receipt:{lines:doc.lines,adjustments:doc.adjustments||[],total_paise:doc.printed_total_paise}});
  }
  const visualXray = showResult && (ready || scan?.status === "review") && !scan.document.incomplete
    ? <VisualBillXray key={scan.scan_id + "/" + scan.revision} scan={scan}
      translate={scan.mode === "live"} target={target} t={t}
      onCounterOffer={ready && !original ? showCounterOffer : undefined}/>
    : null;
  return (
    <div className={ready && !original ? "bento-grid live-workspace" : "live-workspace "+sampleStyles.workspace}>
      <section className="panel live-panel">
        {ready&&paidInvoice&&onReviewedReceipt&&scan.document.printed_total_paise>0&&
          <button type="button" onClick={preparePurchase}>{t("Review as a purchase entry","खरीद की एंट्री जाँचें")}</button>}
        <h2>{original ? t("Upload the revised invoice", "संशोधित बिल अपलोड करें") : (paidInvoice ? t("Review a paid invoice", "भुगतान किया गया बिल जाँचें") : t("Upload a quote","अनुमान अपलोड करें"))}</h2>
        <p>{t("Use a photo or PDF of an INR estimate or invoice.","रुपये में बने अनुमान या बिल की फ़ोटो या PDF चुनें।")}</p>
        {!original && quoteText && <p>{t("Your recap is ready to compare after you review the written bill.", "लिखित बिल जाँचने के बाद अपने सार की तुलना करें।")}</p>}
        {!original && stagedPayment && <p>{t("Payment evidence is ready. Scan the original and revised bills to match it.", "भुगतान का प्रमाण तैयार है। मिलान के लिए मूल और संशोधित बिल स्कैन करें।")}</p>}
        <div className="live-controls">
          <input aria-label={original ? "Revised invoice PDF or photo" : "Original estimate or invoice PDF or photo"} disabled={access().mode === "demo"} type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event) => setFile(event.target.files[0])} />
          <button type="button" className="primary" disabled={access().mode === "demo" || !file || pending || scan?.status === "processing"} onClick={() => submit(false)}>{original ? t("Scan revised invoice", "संशोधित बिल स्कैन करें") : (paidInvoice ? t("Send invoice to Sarvam", "Sarvam को बिल भेजें") : t("Send quote to Sarvam","Sarvam को अनुमान भेजें"))}</button>
        </div>
        {file && <p>{file.name}</p>}
        <small>{access().mode === "demo" ? t("Instant Demo uses sample quotes.","इंस्टेंट डेमो में नमूना अनुमान हैं।") : t("Live uploads go to Sarvam Document AI, which documents a 45-day default retention period. Use a PDF of up to three pages or a JPEG/PNG.","लाइव अपलोड Sarvam Document AI को भेजे जाते हैं। इसकी डिफ़ॉल्ट संग्रह अवधि 45 दिन है। अधिकतम तीन पन्नों का PDF या JPEG/PNG चुनें।")}</small>
        {!original && <details className="bill-samples"><summary>{t("Try a sample","नमूना आज़माएँ")}</summary><div className="live-controls" onClick={event=>{
          if (!event.target.closest("button")) return;
          const picker=event.currentTarget.closest(".bill-samples");
          picker.open=false;
          picker.querySelector("summary").focus();
        }}>
          {children(<>
          <button type="button" disabled={pending || scan?.status === "processing"} onClick={() => submit(true)}>{t("Run Activa sample scan","Activa नमूना स्कैन करें")}</button>
          <button type="button" disabled={pending || scan?.status === "processing"} onClick={async () => {
            onStart();
            setScan(null);
            setError("");
            setInspect(null);
            setAudioError(false);
            setPending(true);
            try { showReplay(await read(await request("/api/activa-replay",{offline:true}))); }
            catch (e) { setError(e.message); }
            finally { setPending(false); }
          }}>{t("Activa · recorded live scan","Activa · लाइव स्कैन की रिकॉर्डिंग")}</button>
          </>)}
        </div></details>}
        {showResult && error && <p role="alert">{error}</p>}
        {showResult && (pending || scan?.status === "processing") && <p role="status">{paidInvoice||original?t("Checking the invoice…","बिल जाँच रहे हैं…"):t("Reading and checking the estimate…","अनुमान पढ़ और जाँच रहे हैं…")}</p>}
        {showResult && scan?.status === "failed" && <p role="alert">{scan.message}</p>}
        {showResult && scan?.mode && <p><strong>{{ live: "Live Sarvam scan", live_replay: "Replay of a live Sarvam scan", offline_fixture: "Offline sample scan" }[scan.mode]}</strong></p>}
        {ready && scan.mode !== "live_replay" && <button type="button" onClick={() => setEditing(true)}>
          {t("Edit extracted fields", "पढ़े गए विवरण बदलें")}
        </button>}
        {showResult && (scan?.status === "review" || (editing && scan?.status === "ready")) && (
          <BillReview key={id + "/" + scan.revision} scan={scan} pending={pending}
            cancel={editing ? () => setEditing(false) : null} onReview={review} onError={setError} t={t} />
        )}
      </section>
      {visualXray && (!ready || original) && visualXray}
      {ready && original && <BillRevision key={[original.revision, scan.scan_id, scan.revision].join("/")}
        original={original} revised={scan} stagedPayment={stagedPayment} saveHistory={saveHistory} t={t} />}
      {ready && !original && <>
        <div className="bento-stack scan-findings">
          {visualXray}
          <Comparison analysis={analysis} t={t} />
          {analysis.line_reductions_paise && <section className="panel" aria-live="polite">
            <p>{t("Selected price differences", "चुने गए कीमत के अंतर")} · {money(analysis.line_reductions_paise.reference)}</p>
            <p>{t("Optional work declined", "हटाया गया वैकल्पिक काम")} · {money(analysis.line_reductions_paise.skip)}</p>
          </section>}
          <section className="panel">
            <h2>{t("Quote breakdown","अनुमान का विवरण")}</h2>
            {scan.document.merchant && <p>{scan.document.merchant}{scan.document.document_date && " · " + scan.document.document_date}</p>}
            {scan.document.currency_assumed && <p>{t("Amounts interpreted as INR. Confirm the currency on the original.", "राशियाँ INR मानी गई हैं। मूल दस्तावेज़ पर मुद्रा जाँचें।")}</p>}
            {scan.document.lines.map((line, index) => {
              const finding = analysis.findings[index];
              const references = scan.references?.filter(ref => finding.references.includes(ref.id))
                ?? (finding.references.includes(honda.id) ? [honda] : []);
              const hasReference = references.length > 0;
              const crop = scan.crops[line.id] || (scan.mode === "offline_fixture" && line.id === "grip" ? "/evidence/activa-grip-crop.png" : null);
              return <div className="item" key={line.id}>
                <div><strong>{line.description}</strong><small>{finding.reason}</small>
                  {finding.questions?.map(question => <small key={question}>{question}</small>)}
                  {scan.mode !== "live_replay" && finding.allowed_actions.length > 1 &&
                    <label>{t("Your choice", "आपका चुनाव")} <select
                      aria-label={line.description}
                      disabled={pending} value={finding.action}
                      onChange={event => choose(line.id, event.target.value)}>
                      {finding.allowed_actions.map(action => <option key={action} value={action}>
                        {{ keep: t("Keep quoted charge", "मूल कीमत रखें"),
                           reference: t("Request reference price", "संदर्भ कीमत माँगें"),
                           skip: t("Decline optional work", "वैकल्पिक काम हटाएँ") }[action]}
                      </option>)}
                    </select></label>}
                </div>
                {crop || hasReference ? <button className="amount" type="button" aria-expanded={inspect === line.id} onClick={() => setInspect(inspect === line.id ? null : line.id)}>{money(line.line_paise)}</button> : <span>{money(line.line_paise)}</span>}
                {inspect === line.id && <div className="evidence">
                  <h3>{t("Price evidence","कीमत का प्रमाण")}</h3>
                  {crop && <img src={crop} alt="Highlighted quote amount" />}
                  {references.map(ref => <div key={ref.id}>
                    <a href={ref.source}>{ref.issuer} · {ref.anchor}</a>
                    <small>{[ref.checked_on, ref.part_number, ref.fitment, ref.limitations].filter(Boolean).join(" · ")}</small>
                    {ref.evidence_screenshot?.status === "captured" && <img src={ref.evidence_screenshot.path} alt={ref.evidence_screenshot.alt} />}
                  </div>)}
                </div>}
              </div>;
            })}
            {scan.document.adjustments?.map((adjustment, index) => <div className="item" key={index}>
              <span>{adjustment.description || t("Document adjustment", "बिल समायोजन")}</span>
              <span>{adjustment.kind === "unallocated_discount" ? "−" : "+"}{money(adjustment.paise)}</span>
            </div>)}
            <details><summary>{t("Translate explanations","स्पष्टीकरण का अनुवाद")}</summary><TranslateText text={scan.document.lines.map((line,i)=>line.description+": "+analysis.findings[i].reason).join("\n")} target={target||"en-IN"} t={t} original={false}/></details>
          </section>
        </div>
        <div className="bento-stack scan-followup">
          <section className="panel">
            <h2 ref={counterOffer} tabIndex={-1}>{t("Counter-offer","काउंटर-ऑफ़र")}</h2>
            <div className="live-controls" role="group" aria-label="Language"><strong>Language</strong>
              {[["en-IN", "English"], ["hi-IN", "Hindi / Hinglish"]].map(([code, label]) => <button key={code} type="button" aria-pressed={language === code} onClick={() => { setLanguage(code); setAudioError(false); }}>{label}</button>)}
            </div>
            <div className="live-controls" role="group" aria-label="Tone"><strong>Tone</strong>
              {["polite", "firm"].map((option) => <button type="button" key={option} aria-pressed={tone === option} onClick={() => { setTone(option); setAudioError(false); }}>{option === "polite" ? "Polite" : "Firm"}</button>)}
            </div>
            <p lang={language}>{speech}</p>
            {language === "hi-IN" && <p lang="en-IN"><small>{scan.scripts["en-IN"][tone]}</small></p>}
            {replayAudio && <audio controls preload="metadata" aria-label={t("Bulbul counter-offer audio","बुलबुल काउंटर-ऑफ़र ऑडियो")} src="/api/activa-replay/speech" onError={()=>setAudioError(true)}/>}
            {scan.mode === "live" && <ProtectedAudio key={[id, scan.revision, language, tone].join("/")} controls preload="metadata" aria-label={t("Generate and play Sarvam audio","Sarvam ऑडियो बनाएँ और सुनें")}
              onLoadedData={() => { if (!pending) refresh().catch(() => {}); }}
              src={"/api/scans/" + id + "/speech?" + new URLSearchParams({ language, tone, revision: scan.revision })}
              onError={() => { setAudioError(true); refresh().catch(() => {}); }}
               />}
            {audioError && <p role="alert">Playback failed. The counter-offer text is available above.</p>}
          </section>
          {scan.mode === "live" && <div className="panel">
            <button type="button" aria-expanded={compare} onClick={() => setCompare(!compare)}>
              {t("Compare with a revised invoice", "संशोधित बिल से तुलना करें")}
            </button>
          </div>}
          <Payment key={id} id={scan.mode === "live_replay" ? "activa-service" : id} analysis={analysis} record={record} t={t} paid={paid} setPaid={setPaid}/>
        </div>
      </>}
      {ready && !original && id && scan.mode !== "live_replay" &&
        <SpokenQuote key={id + "/" + scan.revision} scan={scan} initialTranscript={quoteText} locale={locale} target={target} t={t} openAccess={openAccess} />}
      {ready && !original && scan.mode === "live" && compare &&
        <div style={{gridColumn: "1 / -1"}}>
          <ActivaScan original={scan} stagedPayment={stagedPayment} saveHistory={saveHistory} onStart={() => {}} showResult locale={locale} target={target} t={t} />
        </div>}
      {showResult && <ScanSummary scan={scan} t={t}/>}
    </div>
  );
}
