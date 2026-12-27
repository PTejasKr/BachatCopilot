"use client";

import { useState } from "react";
import Voice from "./voice";
import { inspectInput } from "./universal-input-state.mjs";

const fileTypes = ["application/pdf", "image/jpeg", "image/png"];

export default function UniversalInput({ t, mode, openAccess, onRoute }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [consent, setConsent] = useState(false);
  const [review, setReview] = useState(null);
  const [error, setError] = useState("");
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
    budget: t("Ask what I can afford", "पूछें कितना खर्च कर सकता हूँ"),
  };

  function pickFile(event) {
    const selected = event.target.files[0] || null;
    setReview(null);
    if (selected && (!fileTypes.includes(selected.type) || !selected.size || selected.size > 5 * 1024 * 1024)) {
      setFile(null);
      event.target.value = "";
      setError(t("Choose a PDF, PNG, or JPEG up to 5 MB.", "5 MB तक का PDF, PNG या JPEG चुनें।"));
      return;
    }
    setError("");
    setFile(selected);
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
      <label>{t("Type or paste a request", "लिखें या पेस्ट करें")}
        <textarea rows={4} maxLength={4000} value={text} disabled={Boolean(file)}
          placeholder={t("Split ₹2,400 between 3 people", "₹2,400 को 3 लोगों में बाँटें")}
          onChange={event => { setText(event.target.value); clearReview(); }} />
      </label>
      <label>{t("Or choose a redacted bill or payment image", "या निजी जानकारी हटाकर बिल या भुगतान की तस्वीर चुनें")}
        <input type="file" accept={fileTypes.join(",")} onChange={pickFile} />
      </label>
      <div className="actions"><button className="primary" disabled={!file && !text.trim()}>
        {t("Review input", "इनपुट जाँचें")}
      </button></div>
    </form>
    {mode === "demo" && <p><button type="button" onClick={openAccess}>
      {t("Enable live bill and screenshot scans", "बिल और स्क्रीनशॉट की लाइव स्कैनिंग चालू करें")}
    </button></p>}
    {!file && <details>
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
        <p>{t("Price comparison is planned for Buy Smart. You can open a budget question now.", "कीमतों की तुलना Buy Smart में आएगी। अभी बजट का सवाल खोल सकते हैं।")}</p>
      </>}
      <div className="actions">
        {review.choices.map(choice => <button key={choice} type="button"
          onClick={() => route(choice)}>{labels[choice === "link" ? "budget" : choice]}</button>)}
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
