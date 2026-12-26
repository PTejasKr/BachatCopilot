"use client";
import ProtectedAudio from "./protected-audio";
import {access, request} from "./session";

import { useEffect, useRef, useState } from "react";
import { Payment, Comparison } from "./xray-outcome";
import { decimal, money as formatMoney } from "./ui";
import { TranslateText } from "./translate";
import BillRevision from "./bill-revision";

const money = (paise) => paise == null ? "Unread" : formatMoney(paise);

async function read(response) {
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Check the document fields and retry.");
  return data;
}

function paise(value) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) throw new Error("Enter rupees with up to two decimal places.");
  const [whole, decimal = ""] = value.split(".");
  return Number(whole + decimal.padEnd(2, "0"));
}

export default function ActivaScan({ honda, onStart, showResult, record, saveHistory, locale, target, t, children, initialReplay, original }) {
  const submitting = useRef(false);
  const replayRequest = useRef(null);
  const [paid,setPaid] = useState("");
  const [file, setFile] = useState(null);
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

  async function review(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const correction = {
        lines: scan.document.lines.map((line) => ({
          id: line.id, description: fields.get(line.id + "-name"),
          quantity: fields.get(line.id + "-qty") ? Number(fields.get(line.id + "-qty")) : null,
          unit_paise: fields.get(line.id + "-unit") ? paise(fields.get(line.id + "-unit")) : null,
          line_paise: paise(fields.get(line.id + "-amount")),
        })),
        adjustments: scan.document.adjustments?.map((_, index) => ({
          kind: fields.get("adjustment-kind-" + index),
          paise: paise(fields.get("adjustment-amount-" + index)),
        })) ?? [],
        printed_total_paise: paise(fields.get("printed_total")),
      };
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
  return (
    <div className={ready && !original ? "bento-grid live-workspace" : "live-workspace"}>
      <section className="panel live-panel">
        <h2>{original ? t("Upload the revised invoice", "संशोधित बिल अपलोड करें") : t("Upload a quote","अनुमान अपलोड करें")}</h2>
        <p>{t("Use a photo or PDF of an INR estimate or invoice.","रुपये में बने अनुमान या बिल की फ़ोटो या PDF चुनें।")}</p>
        <div className="live-controls">
          <input aria-label={original ? "Revised invoice PDF or photo" : "Original estimate or invoice PDF or photo"} disabled={access().mode === "demo"} type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event) => setFile(event.target.files[0])} />
          <button type="button" className="primary" disabled={access().mode === "demo" || !file || pending || scan?.status === "processing"} onClick={() => submit(false)}>{original ? t("Scan revised invoice", "संशोधित बिल स्कैन करें") : t("Send quote to Sarvam","Sarvam को अनुमान भेजें")}</button>
        </div>
        <small>{access().mode === "demo" ? t("Instant Demo uses sample quotes.","इंस्टेंट डेमो में नमूना अनुमान हैं।") : t("Live uploads go to Sarvam Document AI, which documents a 45-day default retention period. Use a PDF of up to three pages or a JPEG/PNG.","लाइव अपलोड Sarvam Document AI को भेजे जाते हैं। इसकी डिफ़ॉल्ट संग्रह अवधि 45 दिन है। अधिकतम तीन पन्नों का PDF या JPEG/PNG चुनें।")}</small>
        {!original && <details className="bill-samples"><summary>{t("Try a sample","नमूना आज़माएँ")}</summary><div className="live-controls" onClick={event=>{
          if (!event.target.closest("button")) return;
          const picker=event.currentTarget.closest("details");
          picker.open=false;
          picker.querySelector("summary").focus();
        }}>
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
          {children}
        </div></details>}
        {showResult && error && <p role="alert">{error}</p>}
        {showResult && (pending || scan?.status === "processing") && <p role="status">{t("Reading and checking the estimate…","अनुमान पढ़ और जाँच रहे हैं…")}</p>}
        {showResult && scan?.status === "failed" && <p role="alert">{scan.message}</p>}
        {showResult && scan?.mode && <p><strong>{{ live: "Live Sarvam scan", live_replay: "Replay of a live Sarvam scan", offline_fixture: "Offline sample scan" }[scan.mode]}</strong></p>}
        {ready && scan.mode === "live" && <button type="button" onClick={() => setEditing(true)}>
          {t("Edit extracted fields", "पढ़े गए विवरण बदलें")}
        </button>}
        {showResult && (scan?.status === "review" || (editing && scan?.status === "ready")) && (
          <form onSubmit={review}>
            <h3>Check the extracted amounts</h3>
            {editing && <button type="button" onClick={() => setEditing(false)} disabled={pending}>Cancel edits</button>}
            <ul>{analysis.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>
            {!scan.document.incomplete && scan.document.lines.map((line) => (
              <fieldset key={line.id}>
                <legend>{line.id}</legend>
                {scan.crops[line.id] && <img className="scan-crop" src={scan.crops[line.id]} alt="Highlighted printed amount" />}
                <label>Charge<input name={line.id + "-name"} required maxLength={250} defaultValue={line.description ?? ""} /></label>
                <label>Quantity<input name={line.id + "-qty"} type="number" min="1" defaultValue={line.quantity ?? ""} /></label>
                <label>Printed unit price (₹), if shown<input name={line.id + "-unit"} type="number" min="0" step="0.01" defaultValue={line.amount_only || line.unit_paise == null ? "" : decimal(line.unit_paise)} /></label>
                <label>Amount (₹)<input name={line.id + "-amount"} required type="number" min="0" step="0.01" defaultValue={line.line_paise == null ? "" : decimal(line.line_paise)} /></label>
              </fieldset>
            ))}
            {!scan.document.incomplete && scan.document.adjustments?.map((adjustment, index) => (
              <fieldset key={index}>
                <legend>{adjustment.description || "Document adjustment"}</legend>
                <label>Adjustment type<select name={"adjustment-kind-" + index} defaultValue={adjustment.confidence_bps >= 9000 ? adjustment.kind : ""} required>
                  <option value="" disabled>Check the document</option>
                  <option value="unallocated_charge">Adds to total</option>
                  <option value="unallocated_discount">Subtracts from total</option>
                </select></label>
                <label>Printed adjustment (₹)<input name={"adjustment-amount-" + index} type="number" min="0" step="0.01" required defaultValue={adjustment.confidence_bps >= 9000 ? decimal(adjustment.paise) : ""} /></label>
              </fieldset>
            ))}
            {!scan.document.incomplete && scan.document.currency === "INR" && scan.document.lines.length > 0 && <>
              {scan.crops.printed_total && <img className="scan-crop" src={scan.crops.printed_total} alt="Highlighted grand total" />}
              <label>Printed total (₹)<input name="printed_total" required type="number" min="0" step="0.01" defaultValue={analysis.original_paise == null ? "" : decimal(analysis.original_paise)} /></label>
              <button disabled={pending}>Confirm and recalculate</button>
              {scan.mode==="live"&&<small>Confirming can send the corrected quote rows to Sarvam for analysis.</small>}
            </>}
          </form>
        )}
      </section>
      {ready && original && <BillRevision key={[original.revision, scan.scan_id, scan.revision].join("/")}
        original={original} revised={scan} saveHistory={saveHistory} t={t} />}
      {ready && !original && <>
        <div className="bento-stack scan-findings">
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
            <h2>{t("Counter-offer","काउंटर-ऑफ़र")}</h2>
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
      {ready && !original && scan.mode === "live" && compare &&
        <div style={{gridColumn: "1 / -1"}}>
          <ActivaScan original={scan} saveHistory={saveHistory} onStart={() => {}} showResult locale={locale} target={target} t={t} />
        </div>}
      {showResult && scan?.trace && <details className="panel scan-trace"><summary>Under the Hood</summary>
        <button type="button" onClick={() => refresh().catch((e) => setError(e.message))}>Refresh timings</button>
        <pre>{JSON.stringify(scan.trace, null, 2)}</pre>
      </details>}
    </div>
  );
}
