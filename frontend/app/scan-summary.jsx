export default function ScanSummary({ scan, t }) {
  if (!scan?.trace || !["live", "live_replay"].includes(scan.mode) ||
      !["ready", "review"].includes(scan.status)) return null;

  const { trace, document } = scan;
  const usableExtraction = trace.extract_status === "completed" && !document.incomplete;
  return <details className="panel scan-trace">
    <summary>{t("How this bill was checked", "यह बिल कैसे जाँचा गया")}</summary>
    {scan.mode === "live_replay" && <p>{t("Recorded run on a sample estimate.", "नमूना अनुमान की रिकॉर्डिंग।")}</p>}
    <ul>
      <li><strong>Sarvam Document AI</strong> · {usableExtraction
        ? t("Read the source document.", "मूल दस्तावेज़ पढ़ा।")
        : t("Check the extracted fields against the source.", "पढ़े गए विवरण मूल बिल से मिलाएँ।")}</li>
      <li><strong>{t("Bill arithmetic", "बिल की गणना")}</strong> · {scan.status === "ready"
        ? t("Line amounts and adjustments reconcile to the printed total.", "मदों और समायोजन का योग छपे कुल से मिलता है।")
        : t("The extracted amounts need review.", "पढ़ी गई राशियों की जाँच ज़रूरी है।")}</li>
      {Object.keys(trace.prism || {}).length > 0 &&
        <li><strong>Sarvam Prism</strong> · {t("Classified extracted charges.", "पढ़े गए शुल्कों का वर्गीकरण किया।")}</li>}
      {Object.keys(scan.openers || {}).length > 0 && !trace.script_template_fallback &&
        <li><strong>Sarvam 105B</strong> · {t("Selected opening lines for the counter-offer.", "काउंटर-ऑफ़र की शुरुआती पंक्तियाँ बनाईं।")}</li>}
    </ul>
  </details>;
}
