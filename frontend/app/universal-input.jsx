"use client";

import { useState } from "react";
import Voice from "./voice";
import { inspectInput } from "./universal-input-state.mjs";

const fileTypes = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

export default function UniversalInput({ t, mode, openAccess, onRoute, initialMode }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [consent, setConsent] = useState(false);
  const [review, setReview] = useState(null);
  const [error, setError] = useState("");
  const [preparing, setPreparing] = useState(false);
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

  function inspect(event) {
    event.preventDefault();
    clearReview();
    if (file) {
      setReview({ file, choices: file.type === "application/pdf" ? ["bill", "invoice"] : ["bill", "invoice", "payment"] });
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

  return <section className="panel">
    <form onSubmit={inspect}>
      {initialMode!=="file"&&<label>{t("Type or paste a request", "लिखें या पेस्ट करें")}
        <textarea rows={4} maxLength={4000} value={text} disabled={Boolean(file)}
          placeholder={t("Split ₹2,400 between 3 people", "₹2,400 को 3 लोगों में बाँटें")}
          onChange={event => { setText(event.target.value); clearReview(); }} />
      </label>}
      <label className={initialMode==="file"?"receipt-drop":undefined}
        onDragOver={event=>event.preventDefault()}
        onDrop={event=>{event.preventDefault();if(!preparing)pickFile(event.dataTransfer.files[0]);}}
        onPaste={event=>{const selected=event.clipboardData.files[0];if(selected&&!preparing){event.preventDefault();pickFile(selected);}}}>
        {initialMode==="file"?t("Choose a receipt, bill or payment screenshot","रसीद, बिल या भुगतान की तस्वीर चुनें"):t("Or choose a redacted bill or payment image", "या निजी जानकारी हटाकर बिल या भुगतान की तस्वीर चुनें")}
        <input type="file" accept={fileTypes.join(",")} disabled={preparing} onChange={event=>{const selected=event.target.files[0];event.target.value="";pickFile(selected);}} />
        {initialMode==="file"&&<small>{t("Choose a file, drop it here or paste a screenshot. Up to 5 MB.","फ़ाइल चुनें, यहाँ छोड़ें या स्क्रीनशॉट पेस्ट करें। अधिकतम 5 MB।")}</small>}
      </label>
      {file&&<p role="status">{file.name}</p>}
      {preparing&&<p role="status">{t("Preparing image…","तस्वीर तैयार हो रही है…")}</p>}
      <div className="actions"><button className="primary" disabled={preparing||(!file && !text.trim())}>
        {t("Review input", "इनपुट जाँचें")}
      </button></div>
    </form>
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
    {review && <section className="voice-confirm" aria-label={t("Input review", "इनपुट की समीक्षा")}>
      <strong>{t("Choose where to continue", "आगे जाने का तरीका चुनें")}</strong>
      {review.file && <p>{review.file.name}</p>}
      {review.link && <>
        <p style={{overflowWrap: "anywhere"}}>{review.link}</p>
      </>}
      <div className="actions">
        {review.choices.map(choice => <button key={choice} type="button"
          onClick={() => route(choice)}>{labels[choice]}</button>)}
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
