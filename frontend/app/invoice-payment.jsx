"use client";

import { useEffect, useState } from "react";
import { request } from "./session";
import { money } from "./ui";
import cases from "../generated/judge.json";
import {SampleScreenshot,loadSamplePayment,samplePaymentImage} from "./sample-documents";
import styles from "./sample-preview.module.css";

export default function InvoicePayment({ scan, saveHistory, t, initialEvidence }) {
  const [evidence, setEvidence] = useState(null);
  const [preview, setPreview] = useState(null);
  const [samplePreview, setSamplePreview] = useState(false);
  const [method, setMethod] = useState(initialEvidence?.file ? "screenshot" : "sms");
  const [selectedFile, setSelectedFile] = useState(initialEvidence?.file || null);
  const [smsText, setSmsText] = useState(initialEvidence?.text || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saveStatus, setSaveStatus] = useState(null);
  const path = "/api/scans/" + scan.scan_id + "/payment";
  const location = path + "?revision=" + scan.revision;

  async function read(url, options) {
    const response = await request(url, options);
    if (response.status === 204) return null;
    const data = await response.json();
    if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Check your evidence and try again.");
    return data;
  }

  useEffect(() => {
    const controller = new AbortController();
    read(location, { signal: controller.signal, cache: "no-store" })
      .then(data => { if (!controller.signal.aborted) setEvidence(data); })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [location]);

  async function run(action) {
    setBusy(true);
    setError("");
    try { await action(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const isSample=method==="sms"?smsText.trim()===cases[0].sms.trim():selectedFile?.name==="sample-upi-payment.png";
    setPreview(null);
    run(async () => {
      const revision = scan.revision;
      let options;
      if (method === "sms") {
        options = { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ revision, text: data.get("text") }) };
      } else {
        data.set("revision", revision);
        if (selectedFile) data.set("file", selectedFile);
        options = { method: "POST", body: data };
      }
      const result = await read(path + "/" + method, options);
      form.reset();
      if (method === "sms") setSmsText("");
      else setSelectedFile(null);
      setPreview(result);
      setSamplePreview(isSample);
    });
  }

  function confirm() {
    run(async () => {
      const result = await read(path + "/confirm", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: scan.revision, candidate_id: preview.candidate_id }) });
      setEvidence(result);
      setPreview(null);
      setSaveStatus(null);
    });
  }

  const result = evidence || preview;
  const labels = {
    amount: t("Exact amount in INR", "रुपये में सही राशि"),
    direction: t("Successful outgoing payment", "सफल डेबिट भुगतान"),
    merchant: t("Exact merchant name", "वही व्यापारी नाम"),
    date: t("Payment and invoice dates match", "भुगतान और बिल की तारीख समान है"),
    reference: t("Readable 12-digit UPI reference", "पढ़ने योग्य 12 अंकों की UPI संदर्भ संख्या"),
    invoice: t("Revised document is an INR invoice", "संशोधित दस्तावेज़ रुपये में बिल है"),
  };
  return <section>
    <h3>{t("Payment evidence", "भुगतान का प्रमाण")}</h3>
    <p>{t("Attach a redacted bank SMS or UPI screenshot. Keep the amount, payee, date, payment status and full UPI reference visible. Screenshots go to Sarvam Document AI, which documents a 45-day default retention period. SMS is read by BachatCopilot.",
      "निजी जानकारी छिपाकर बैंक SMS या UPI स्क्रीनशॉट दें। राशि, प्राप्तकर्ता, तारीख, भुगतान की स्थिति और पूरी UPI संदर्भ संख्या दिखनी चाहिए। स्क्रीनशॉट Sarvam Document AI को भेजे जाते हैं। SMS BachatCopilot पढ़ता है।")}</p>
    {!evidence && <form onSubmit={submit}>
      <label>{t("Evidence type", "प्रमाण का प्रकार")} <select value={method} disabled={busy} onChange={event => {
        setMethod(event.target.value);
        setPreview(null);
        setError("");
      }}>
        <option value="sms">{t("Bank SMS", "बैंक SMS")}</option>
        <option value="screenshot">{t("UPI screenshot", "UPI स्क्रीनशॉट")}</option>
      </select></label>
      <details className={styles.sheet}>
        <summary>{method==="sms"?t("Preview a sample SMS","नमूना SMS देखें"):t("Preview a sample UPI screenshot","नमूना UPI स्क्रीनशॉट देखें")}</summary>
        {method==="sms"?<p className={styles.message}>{cases[0].sms}</p>:
          <SampleScreenshot src={samplePaymentImage} label={t("Sample UPI payment","नमूना UPI भुगतान")}/>}
        <small>{t("Use to test the evidence check. This payment may differ from your invoice.","प्रमाण की जाँच के लिए इस्तेमाल करें। यह भुगतान आपके बिल से अलग हो सकता है।")}</small>
        <div className={styles.tools}><button type="button" disabled={busy} onClick={()=>{
          setPreview(null);
          if(method==="sms"){setSmsText(cases[0].sms);setError("");}
          else run(async()=>setSelectedFile(await loadSamplePayment()));
        }}>{method==="sms"?t("Use sample SMS","नमूना SMS इस्तेमाल करें"):t("Attach sample screenshot","नमूना स्क्रीनशॉट जोड़ें")}</button></div>
      </details>
      {method === "sms" ?
        <label>{t("Paste redacted SMS", "निजी जानकारी हटाकर SMS डालें")} <textarea name="text" required maxLength={4000} disabled={busy} value={smsText} onChange={event => setSmsText(event.target.value)} /></label> :
        <label>{t("Select redacted screenshot", "निजी जानकारी हटाकर स्क्रीनशॉट चुनें")} <input name="file" type="file" accept="image/png,image/jpeg" required={!selectedFile} disabled={busy} onChange={event => setSelectedFile(event.target.files[0] || null)} />{selectedFile && <span>{selectedFile.name}</span>}</label>}
      <button disabled={busy}>{busy ? t("Checking…", "जाँच जारी है…") : t("Check payment evidence", "भुगतान का प्रमाण जाँचें")}</button>
    </form>}
    {error && <p role="alert">{error}</p>}
    {result && <div aria-live="polite">
      <p><strong>{
        evidence ? t("Payment evidence matched", "भुगतान के प्रमाण का मिलान हुआ") :
        result.status === "ready_to_confirm" ? t("Ready to confirm", "पुष्टि के लिए तैयार") :
        result.status === "duplicate" ? t("This reference is already attached to another invoice", "यह संदर्भ किसी दूसरे बिल से पहले ही जुड़ा है") :
        t("Needs review", "जाँच की ज़रूरत")
      }</strong></p>
      <p>{t("Invoice", "बिल")} · {money(result.invoice_paise)} · {result.merchant || "—"} · {result.invoice_date || "—"}</p>
      <p>{t("Payment evidence", "भुगतान का प्रमाण")} · {result.amount_paise == null ? "—" : money(result.amount_paise)} · {result.payee || "—"} · {result.paid_on || "—"}</p>
      <ul>{Object.entries(result.checks).map(([key, passed]) => <li key={key}>
        {labels[key]} · {passed ? t("Matches", "मेल खाता है") : t("Check source", "स्रोत जाँचें")}
      </li>)}</ul>
      {samplePreview&&preview&&<p>{t("Sample check only. Attach your payment to confirm a match.","यह नमूना जाँच है। मिलान की पुष्टि के लिए अपना भुगतान जोड़ें।")}</p>}
      {preview?.status === "ready_to_confirm" && !evidence && !samplePreview &&
        <button type="button" onClick={confirm} disabled={busy}>{t("Confirm evidence match", "प्रमाण के मिलान की पुष्टि करें")}</button>}
      {evidence && <>
        <p>{t("Matched for this scan session. Your bank was not contacted.", "इस स्कैन सत्र में मिलान हुआ। बैंक से संपर्क नहीं किया गया।")}</p>
        {saveHistory && <button type="button" disabled={busy || saveStatus != null} onClick={() => run(async () => {
          setSaveStatus(await saveHistory() ? "saved" : "duplicate");
        })}>{t("Save comparison to savings history", "तुलना बचत इतिहास में सहेजें")}</button>}
        {saveStatus && <p role="status">{saveStatus === "saved" ?
          t("Saved. Open Tools → Savings history to review it.", "सहेजा गया। देखने के लिए टूल्स → बचत का इतिहास खोलें।") :
          t("This payment or bill is already in savings history.", "यह भुगतान या बिल पहले से बचत इतिहास में है।")}</p>}
        <button type="button" disabled={busy} onClick={() => run(async () => {
          await read(location, { method: "DELETE" });
          setEvidence(null);
          setPreview(null);
          setSaveStatus(null);
        })}>{t("Remove attached evidence", "जुड़ा प्रमाण हटाएँ")}</button>
      </>}
    </div>}
  </section>;
}
