"use client";

import { useEffect, useRef, useState } from "react";
import Voice from "./voice";
import { inspectInput } from "./universal-input-state.mjs";
import styles from "./sample-preview.module.css";
import {SampleScreenshot,SampleText,loadSampleInvoice,loadSamplePayment,sampleBankSMS,samplePaymentImage} from "./sample-documents";

const fileTypes = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

export default function UniversalInput({ t, mode, openAccess, onRoute, initialMode }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [consent, setConsent] = useState(false);
  const [review, setReview] = useState(null);
  const [error, setError] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [sampleFile,setSampleFile] = useState(null);
  const [expanded,setExpanded] = useState(false);
  const choices = useRef(null);
  useEffect(() => {
    if (review) choices.current?.focus();
  }, [review]);
  const labels = {
    expense: t("Log an expense", "खर्च दर्ज करें"),
    sms: t("Review as an expense", "खर्च की तरह जाँचें"),
    split: t("Calculate a split", "बिल का हिस्सा निकालें"),
    tracked: t("See who owes me", "देखें किसे पैसे देने हैं"),
    bill: t("I’m reviewing a quote", "मैं अनुमान जाँच रहा हूँ"),
    invoice: t("I already paid · review my invoice", "भुगतान हो चुका है · बिल जाँचें"),
    spoken: t("Compare a spoken quote", "बोले गए अनुमान की तुलना करें"),
    payment: t("Match payment evidence", "भुगतान का प्रमाण मिलाएँ"),
    assistant: t("Ask the Assistant", "सहायक से पूछें"),
    link: t("Compare prices in Buy Smart", "स्मार्ट खरीद में कीमतों की तुलना करें"),
    budget: t("Ask what I can afford", "पूछें कितना खर्च कर सकता हूँ"),
  };

  async function pickFile(selected) {
    setSampleFile(null);
    setExpanded(false);
    setReview(null);
    setFile(null);
    if (selected && (!fileTypes.includes(selected.type) || !selected.size || selected.size > 5 * 1024 * 1024)) {
      setFile(null);
      setError(t("Choose a PDF, PNG, JPEG or WebP up to 5 MB.", "5 MB तक का PDF, PNG, JPEG या WebP चुनें।"));
      return;
    }
    setError("");
    if(selected?.type!=="image/webp") {setFile(selected);return;}
    setPreparing(true);
    try {
      const bitmap=await createImageBitmap(selected);
      try {
        const scale=Math.min(1,2200/Math.max(bitmap.width,bitmap.height));
        const canvas=document.createElement("canvas");
        canvas.width=Math.max(1,Math.round(bitmap.width*scale));
        canvas.height=Math.max(1,Math.round(bitmap.height*scale));
        canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.92));
        if(!blob?.size||blob.size>5*1024*1024) throw new Error();
        setFile(new File([blob],selected.name.replace(/\.webp$/i,"")+".jpg",{type:"image/jpeg"}));
      } finally {bitmap.close();}
    } catch {
      setError(t("This WebP couldn’t be prepared. Choose a JPEG or PNG.","यह WebP तैयार नहीं हुआ। JPEG या PNG चुनें।"));
    } finally {setPreparing(false);}
  }

  async function attachSample(){
    setPreparing(true);
    clearReview();
    try {
      const sample=await loadSampleInvoice();
      await pickFile(sample);
      setSampleFile(sample);
    } catch {
      setError(t("Couldn’t load the sample. Try again.","नमूना लोड नहीं हुआ। फिर कोशिश करें।"));
    } finally {setPreparing(false);}
  }

  function inspect(event) {
    event.preventDefault();
    clearReview();
    if (file) {
      setReview({ file, choices: file===sampleFile ? ["invoice"] : file.type === "application/pdf" ? ["bill", "invoice"] : ["bill", "invoice", "payment"] });
    } else if (text.trim()) {
      setReview(inspectInput(text));
    }
  }

  function route(choice) {
    if (choice === "spoken" && review.text.length > 2000) {
      setError(t("Shorten the recap to 2,000 characters before continuing.", "आगे बढ़ने से पहले सार को 2,000 अक्षरों तक छोटा करें।"));
      return;
    }
    onRoute(choice, review);
  }

  function clearReview() {
    setReview(null);
    setError("");
  }

  return <section className="panel universal-capture">
    <form onSubmit={inspect}>
      {initialMode!=="file"&&<label>{t("Type or paste a request", "लिखें या पेस्ट करें")}
        <textarea rows={4} maxLength={4000} value={text} disabled={Boolean(file)}
          placeholder={t("Split ₹2,400 between 3 people", "₹2,400 को 3 लोगों में बाँटें")}
          onChange={event => { setText(event.target.value); clearReview(); }} />
      </label>}
      <div className={initialMode==="file"?"receipt-drop":undefined}
        onDragOver={event=>event.preventDefault()}
        onDrop={event=>{event.preventDefault();if(!preparing)pickFile(event.dataTransfer.files[0]);}}
        onPaste={event=>{const selected=event.clipboardData.files[0];if(selected&&!preparing){event.preventDefault();pickFile(selected);}}}>
        {file?<span className="attachment-name" role="status">{file.name}</span>:<label>
          {initialMode==="file"?t("Choose a receipt, bill or payment screenshot","रसीद, बिल या भुगतान की तस्वीर चुनें"):t("Or choose a redacted bill or payment image", "या निजी जानकारी हटाकर बिल या भुगतान की तस्वीर चुनें")}
          <input type="file" accept={fileTypes.join(",")} disabled={preparing} onChange={event=>{const selected=event.target.files[0];event.target.value="";if(selected)pickFile(selected);}} />
          {initialMode==="file"&&<small>{t("Drop or paste a file up to 5 MB.","5 MB तक की फ़ाइल छोड़ें या पेस्ट करें।")}</small>}
        </label>}
      </div>
      {initialMode==="file"&&(!file||file===sampleFile)&&<section className={styles.invoice}>
        <div className={styles.sampleBar}>
          <button type="button" className={styles.peek} aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
            <img src="/sample-invoice.png" alt=""/>
            <span>{t("Sample invoice","नमूना बिल")}<small>{t("3 items · ₹5,040 · PDF","3 सामान · ₹5,040 · PDF")}</small>
              <span>{expanded?t("Hide preview","झलक छिपाएँ"):t("Preview invoice","बिल देखें")}</span>
            </span>
          </button>
          {!file&&<button type="button" disabled={preparing} onClick={attachSample}>{t("Attach sample","नमूना जोड़ें")}</button>}
        </div>
        {expanded&&<a href="/sample-invoice.pdf" target="_blank" rel="noreferrer" className={styles.invoicePage}>
          <img src="/sample-invoice.png" alt={t("Paper Trail Supplies. Pencils ₹300, pencil box set ₹1,200, art supplies ₹3,000 and IGST ₹540. Total ₹5,040.","पेपर ट्रेल सप्लाइज़। कुल ₹5,040 जिसमें ₹540 कर शामिल है।")}/>
          {t("Open full PDF ↗","पूरा PDF खोलें ↗")}
        </a>}
      </section>}
      {preparing&&<p role="status">{t("Preparing file…","फ़ाइल तैयार हो रही है…")}</p>}
      <div className="actions"><button className="primary" disabled={preparing||(!file && !text.trim())}>
        {t("Review input", "इनपुट जाँचें")}
      </button>{file&&<button type="button" onClick={()=>pickFile(null)}>
        {t("Remove file","फ़ाइल हटाएँ")}
      </button>}</div>
    </form>
    {!file&&<details className={styles.sheet}>
      <summary>{t("Preview sample UPI screenshot","नमूना UPI स्क्रीनशॉट देखें")}</summary>
      <SampleScreenshot src={samplePaymentImage} label={t("Sample UPI payment confirmation","नमूना UPI भुगतान पुष्टि")}/>
      <button type="button" disabled={preparing} onClick={async()=>{
        setPreparing(true);
        try {await pickFile(await loadSamplePayment());}
        catch {setError(t("Couldn’t load the sample screenshot.","नमूना स्क्रीनशॉट लोड नहीं हुआ।"));}
        finally {setPreparing(false);}
      }}>{t("Attach sample screenshot","नमूना स्क्रीनशॉट जोड़ें")}</button>
    </details>}
    {!file&&initialMode!=="file"&&<SampleText title={t("Preview sample bank SMS","नमूना बैंक SMS देखें")}
      text={sampleBankSMS} action={t("Use sample SMS","नमूना SMS इस्तेमाल करें")} disabled={preparing}
      onUse={()=>{setText(sampleBankSMS);clearReview();}}/>}
    {mode === "demo" && <p><button type="button" onClick={openAccess}>
      {t("Enable live bill and screenshot scans", "बिल और स्क्रीनशॉट की लाइव स्कैनिंग चालू करें")}
    </button></p>}
    {!file && initialMode!=="file" && <details>
      <summary>{t("Use your voice", "आवाज़ का उपयोग करें")}</summary>
      {mode !== "demo" && <label><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
        {t("Send my recording to Sarvam for transcription", "ट्रांसक्रिप्शन के लिए मेरी रिकॉर्डिंग Sarvam को भेजें")}
      </label>}
      <Voice purpose="assistant" t={t} mode={mode} openAccess={openAccess} canRecord={consent}
        onResult={result => { setText(result.transcript.slice(0, 4000)); clearReview(); }} />
    </details>}
    {error && <p role="alert">{error}</p>}
    {review && <section className="voice-confirm" ref={choices} tabIndex={-1} aria-label={t("Input review", "इनपुट की समीक्षा")}>
      <strong>{sampleFile?t("Sample attached. Check the total against ₹5,040.","नमूना जुड़ गया। कुल राशि ₹5,040 से मिलाएँ।"):t("Choose where to continue", "आगे जाने का तरीका चुनें")}</strong>
      {review.link && <>
        <p style={{overflowWrap: "anywhere"}}>{review.link}</p>
      </>}
      <div className="actions">
        {review.choices.map(choice => <button key={choice} type="button"
          onClick={() => route(choice)}>{sampleFile?t("Review sample invoice","नमूना बिल जाँचें"):labels[choice]}</button>)}
        {review.link && <button type="button" onClick={() => route("budget")}>{labels.budget}</button>}
      </div>
      {!review.file && <details>
        <summary>{t("Other ways to continue", "आगे जाने के दूसरे तरीके")}</summary>
        <div className="actions">
          {["expense", "split", "tracked", "bill", "invoice", "spoken", "payment", "assistant"]
            .filter(choice => !review.choices.includes(choice)).map(choice =>
              <button type="button" key={choice} onClick={() => route(choice)}>{labels[choice]}</button>)}
        </div>
      </details>}
    </section>}
  </section>;
}
