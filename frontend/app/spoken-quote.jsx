"use client";

import { useState } from "react";
import { api, decimal, money } from "./ui";
import { access } from "./session";
import ProtectedAudio from "./protected-audio";
import Voice from "./voice";

const languages = [
  ["en-IN", "English"], ["hi-IN", "हिन्दी"], ["te-IN", "తెలుగు"],
  ["ta-IN", "தமிழ்"], ["mr-IN", "मराठी"], ["bn-IN", "বাংলা"],
];
const initialFields = {
  transcript: "", quote_excerpt: "", included_excerpt: "", excluded_excerpt: "",
  lower: "", upper: "", speaker: "", basis: "", quote_kind: "fixed", confirmed: false,
};

function signed(paise) {
  return (paise < 0 ? "−" : paise > 0 ? "+" : "") + money(Math.abs(paise));
}

export default function SpokenQuote({ scan, locale, target, t, openAccess, initialTranscript }) {
  const [fields, setFields] = useState(() => ({ ...initialFields, transcript: initialTranscript || "" }));
  const [voiceConsent, setVoiceConsent] = useState(false);
  const [voiceSource, setVoiceSource] = useState(null);
  const [hintFallback, setHintFallback] = useState(false);
  const [comparison, setComparison] = useState(null);
  const [reviewed, setReviewed] = useState(null);
  const [related, setRelated] = useState("");
  const [tone, setTone] = useState("polite");
  const [language, setLanguage] = useState(target || locale || "en-IN");
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const mode = access().mode;
  const path = "scans/" + scan.scan_id + "/spoken-quote";

  function invalidate() {
    setReviewed(null);
    setComparison(null);
    setMessage(null);
  }
  function update(key, value) {
    invalidate();
    setError("");
    setFields(current => ({
      ...current, [key]: value,
      ...(key === "transcript" ? Object.fromEntries(["quote_excerpt", "included_excerpt", "excluded_excerpt"]
        .map(field => [field, value.includes(current[field]) ? current[field] : ""])) : {}),
      confirmed: key === "confirmed" ? value : false,
    }));
  }
  function receiveVoice(data) {
    invalidate();
    const sample = data.mode === "sample";
    setFields({ ...initialFields, transcript: data.transcript, ...(sample ? {
      speaker: "recap", lower: "1000", basis: "same_scope",
      quote_excerpt: data.transcript, included_excerpt: "including parts and taxes",
    } : {}) });
    setVoiceSource(data.mode);
    setHintFallback(false);
    setError("");
  }
  async function run(action) {
    setBusy(true);
    setError("");
    try { await action(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function suggest() {
    await run(async () => {
      const value = await api("spoken-quote/suggest", { transcript: fields.transcript });
      setHintFallback(value.mode === "manual_review");
      invalidate();
      setFields(current => ({
        ...current, confirmed: false, quote_excerpt: value.quote_excerpt,
        included_excerpt: value.included_excerpt, excluded_excerpt: value.excluded_excerpt,
        lower: value.lower_paise == null ? current.lower : decimal(value.lower_paise),
        upper: value.upper_paise == null ? current.upper : decimal(value.upper_paise),
        quote_kind: value.upper_amount_excerpt ? "range" : current.quote_kind,
      }));
    });
  }

  async function compare(event) {
    event.preventDefault();
    const input = {
      ...fields, upper: fields.quote_kind === "range" ? fields.upper : null, revision: scan.revision,
    };
    await run(async () => {
      const result = await api(path, input);
      setComparison(result);
      setReviewed(input);
      setRelated("");
      setMessage(null);
    });
  }

  function clearMessage() {
    setMessage(null);
    setCopied(false);
    setAudioError(false);
  }

  return <details open={initialTranscript ? true : undefined} className="panel" style={{gridColumn: "1 / -1"}}>
    <summary>{t("Compare a spoken quote", "बोले गए अनुमान से तुलना करें")}</summary>
    <p>{t("Use your own recap or a clip recorded with permission. Review the words, speaker and scope before comparing.",
      "अपना सार बोलें या अनुमति से रिकॉर्ड की गई क्लिप इस्तेमाल करें। तुलना से पहले शब्द, वक्ता और काम की सीमा जाँचें।")}</p>
    <label><input type="checkbox" checked={voiceConsent} onChange={event => setVoiceConsent(event.target.checked)} />
      {t("I have permission to send this audio to Sarvam", "मुझे यह ऑडियो Sarvam को भेजने की अनुमति है")}
    </label>
    <Voice purpose="quote" onResult={receiveVoice} t={t} disabled={busy} canRecord={voiceConsent}
      mode={mode} openAccess={openAccess} />
    {voiceSource === "sample" && <p role="status">{t("Sample transcript", "नमूना ट्रांसक्रिप्ट")}</p>}
    <form onSubmit={compare}>
      <fieldset disabled={busy}>
        <label>{t("Reviewed transcript or recap", "जाँचा गया ट्रांसक्रिप्ट या सार")}
          <textarea required rows={4} maxLength={2000} value={fields.transcript}
            onChange={event => update("transcript", event.target.value)} />
        </label>
        {mode !== "demo" && <button type="button" disabled={!fields.transcript.trim()} onClick={suggest}>
          {t("Suggest details with Sarvam", "Sarvam से विवरण सुझाएँ")}
        </button>}
        {hintFallback && <p role="status">{t("Sarvam did not return a complete suggestion. Check the amount and enter the remaining details.",
          "Sarvam ने पूरा सुझाव नहीं दिया। राशि जाँचें और बाकी विवरण भरें।")}</p>}
        <label>{t("Speaker or source", "वक्ता या स्रोत")}
          <select required value={fields.speaker} onChange={event => update("speaker", event.target.value)}>
            <option value="">{t("Choose source", "स्रोत चुनें")}</option>
            <option value="recap">{t("My recap of what I was told", "मुझे जो बताया गया उसका मेरा सार")}</option>
            <option value="provider">{t("Service provider, confirmed by me", "सेवा प्रदाता, मेरी पुष्टि के साथ")}</option>
            <option value="unclear">{t("Speaker unclear", "वक्ता स्पष्ट नहीं है")}</option>
          </select>
        </label>
        <label>{t("Spoken price type", "बोली गई कीमत का प्रकार")}
          <select value={fields.quote_kind} onChange={event => update("quote_kind", event.target.value)}>
            <option value="fixed">{t("One amount", "एक राशि")}</option>
            <option value="range">{t("Range", "राशि की सीमा")}</option>
          </select>
        </label>
        <label>{fields.quote_kind === "range" ? t("Lower spoken amount (₹)", "बोली गई न्यूनतम राशि (₹)") : t("Spoken amount (₹)", "बोली गई राशि (₹)")}
          <input required type="number" min=".01" step=".01" value={fields.lower} onChange={event => update("lower", event.target.value)} />
        </label>
        {fields.quote_kind === "range" && <label>{t("Upper spoken amount (₹)", "बोली गई अधिकतम राशि (₹)")}
          <input required type="number" min=".01" step=".01" value={fields.upper} onChange={event => update("upper", event.target.value)} />
        </label>}
        <label>{t("Does the spoken price cover the same work, parts and taxes?", "क्या बोली गई कीमत में वही काम, पुर्ज़े और कर शामिल हैं?")}
          <select required value={fields.basis} onChange={event => update("basis", event.target.value)}>
            <option value="">{t("Choose scope", "काम की सीमा चुनें")}</option>
            <option value="same_scope">{t("Yes, same scope", "हाँ, काम की सीमा समान है")}</option>
            <option value="parts_extra">{t("Parts were quoted separately", "पुर्ज़ों की कीमत अलग बताई गई थी")}</option>
            <option value="unclear">{t("Different scope or unclear", "काम की सीमा अलग या अस्पष्ट है")}</option>
          </select>
        </label>
        <details>
          <summary>{t("Keep excerpts from the transcript", "ट्रांसक्रिप्ट के अंश रखें")}</summary>
          {[
            ["quote_excerpt", t("Exact quote", "सटीक कथन")],
            ["included_excerpt", t("What was included", "क्या शामिल था")],
            ["excluded_excerpt", t("What was excluded", "क्या शामिल नहीं था")],
          ].map(([key, label]) => <label key={key}>{label}
            <textarea rows={2} maxLength={300} value={fields[key]} onChange={event => update(key, event.target.value)} />
          </label>)}
        </details>
        <label><input required type="checkbox" checked={fields.confirmed}
          onChange={event => update("confirmed", event.target.checked)} />
          {t("I checked the speaker, wording, price and scope.", "मैंने वक्ता, शब्द, कीमत और काम की सीमा जाँच ली है।")}
        </label>
        <button disabled={busy} type="submit">{t("Compare with the written estimate", "लिखित अनुमान से तुलना करें")}</button>
      </fieldset>
    </form>
    {error && <p role="alert">{error}</p>}
    {comparison && <section>
      <h3>{t("Spoken and written amounts", "बोली गई और लिखित राशियाँ")}</h3>
      <p>{t("Spoken", "बोली गई")} · {money(comparison.spoken_low_paise)}
        {comparison.spoken_high_paise !== comparison.spoken_low_paise && " – " + money(comparison.spoken_high_paise)}</p>
      <p>{t("Written total", "लिखित कुल")} · {money(comparison.written_paise)}</p>
      {comparison.comparable ? <p>
        {comparison.status === "within" && comparison.spoken_high_paise !== comparison.spoken_low_paise ?
          t("Within the spoken range", "बोली गई सीमा के अंदर") :
          t("Written minus spoken", "लिखित राशि में से बोली गई राशि घटाएँ")} · {signed(comparison.difference_low_paise)}
        {comparison.difference_high_paise !== comparison.difference_low_paise && " to " + signed(comparison.difference_high_paise)}
      </p> : <p>{t("Clarify the speaker or scope before treating these figures as comparable.",
        "इन राशियों की तुलना से पहले वक्ता या काम की सीमा स्पष्ट करें।")}</p>}
      {(reviewed.quote_excerpt || reviewed.included_excerpt || reviewed.excluded_excerpt) && <dl>
        {[
          [t("Quote", "कथन"), reviewed.quote_excerpt],
          [t("Included", "शामिल"), reviewed.included_excerpt],
          [t("Excluded", "अलग"), reviewed.excluded_excerpt],
        ].filter(([, excerpt]) => excerpt).map(([label, excerpt]) => <div key={label}><dt>{label}</dt><dd>{excerpt}</dd></div>)}
      </dl>}
      {scan.crops?.printed_total && <details>
        <summary>{t("See the written amount", "लिखित राशि देखें")}</summary>
        <img className="scan-crop" src={scan.crops.printed_total} alt={t("Written amount from the document", "दस्तावेज़ में लिखित राशि")} />
      </details>}
      <p><small>{t("The spoken quote is your account of the conversation. Use the differences to ask for clarification.",
        "बोला गया अनुमान बातचीत का आपका विवरण है। अंतर के बारे में स्पष्टीकरण माँगें।")}</small></p>
      <h3>{t("Draft a clarification", "स्पष्टीकरण का संदेश बनाएँ")}</h3>
      <label>{t("Ask about", "किस बारे में पूछें")}
        <select disabled={busy} value={related} onChange={event => { setRelated(event.target.value); clearMessage(); }}>
          <option value="">{t("The total or scope", "कुल राशि या काम की सीमा")}</option>
          {scan.document.lines.map((line, index) => <option key={line.id} value={line.id}>{index + 1}. {line.description}</option>)}
        </select>
      </label>
      <label>{t("Message language", "संदेश की भाषा")}
        <select disabled={busy} value={language} onChange={event => { setLanguage(event.target.value); clearMessage(); }}>
          {languages.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
      </label>
      <label>{t("Tone", "लहजा")}
        <select disabled={busy} value={tone} onChange={event => { setTone(event.target.value); clearMessage(); }}>
          <option value="polite">{t("Polite", "विनम्र")}</option>
          <option value="firm">{t("Firm", "दृढ़")}</option>
        </select>
      </label>
      <button type="button" disabled={busy} onClick={() => run(async () => {
        clearMessage();
        setMessage(await api(path + "/message", { ...reviewed, related_line_id: related || null, tone, language }));
      })}>{t("Prepare message", "संदेश तैयार करें")}</button>
      {message && <>
        {message.language !== language && <p role="status">{t("Translation unavailable. The English draft is ready to edit.",
          "अनुवाद उपलब्ध नहीं है। अंग्रेज़ी संदेश संपादित कर सकते हैं।")}</p>}
        <label>{t("Review and edit before sharing", "साझा करने से पहले जाँचें और संपादित करें")}
          <textarea rows={5} lang={message.language} maxLength={1200} value={message.text}
            onChange={event => { setMessage({ ...message, text: event.target.value }); setCopied(false); setAudioError(false); }} />
        </label>
        <button type="button" disabled={!message.text.trim()} onClick={() => run(async () => {
          await navigator.clipboard.writeText(message.text);
          setCopied(true);
        })}>{copied ? t("Copied", "कॉपी हुआ") : t("Copy message", "संदेश कॉपी करें")}</button>
        {mode !== "demo" && message.text.trim() && <ProtectedAudio key={JSON.stringify([message.language, message.text, tone])}
          src="/api/spoken-quote/speech" body={{ text: message.text, language: message.language, tone }}
          aria-label={t("Listen to the clarification", "स्पष्टीकरण सुनें")} controls onError={() => setAudioError(true)} />}
        {audioError && <p role="alert">{t("Audio is unavailable. You can still copy the message.", "ऑडियो उपलब्ध नहीं है। संदेश कॉपी कर सकते हैं।")}</p>}
      </>}
    </section>}
  </details>;
}
