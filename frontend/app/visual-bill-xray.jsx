"use client";

import { useState } from "react";
import { TranslateText } from "./translate";
import "./visual-bill-xray.css";

const formatAmount = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const money = paise => formatAmount.format(paise / 100);

function getFindings(scan) {
  const findings = new Map(scan.analysis.findings.map(finding => [finding.id, finding]));
  return scan.document.lines.flatMap(row => {
    const finding = findings.get(row.id);
    const mismatch = scan.analysis.issues.includes("Line arithmetic differs on " + row.id);
    const printedUnit = row.unit_paise != null && row.quantity != null && !row.amount_only;
    const formula = printedUnit
      ? row.quantity + " × " + money(row.unit_paise) + " = " + money(row.quantity * row.unit_paise)
      : null;
    const reasons = mismatch ? ["The printed amount differs from the calculated line total. Check the original before correcting it."]
      : [...(finding?.questions || []), ...(["red", "yellow"].includes(finding?.color) ? [finding.reason] : [])];
    if (!reasons.length) return [];
    return [{ row, formula, reasons: [...new Set(reasons)], mismatch,
      difference: finding?.comparison_delta_paise }];
  });
}

export default function VisualBillXray({ scan, translate = false, target, onCounterOffer, t = text => text }) {
  const [selected, setSelected] = useState(null);
  const findings = getFindings(scan);
  const current = findings.find(({ row }) => row.id === selected) || findings[0];
  const crop = current && scan.crops?.[current.row.id];
  const totalMismatch = scan.analysis.issues.includes("Line sum differs from printed total");
  const { original_paise: printed, computed_paise: computed } = scan.analysis;
  return <section className="panel visual-xray" aria-label={t("Visual Bill X-Ray", "बिल की दृश्य जाँच")}>
    <h2>{t("Visual Bill X-Ray", "बिल की दृश्य जाँच")}</h2>
    {totalMismatch && <div className="visual-xray-detail">
      <h3>{t("Printed total needs review", "छपे कुल की जाँच करें")}</h3>
      <p>{t("The extracted lines and adjustments do not reconcile to the printed total. Check taxes, discounts and fees on the source.", "पढ़ी गई मदों और समायोजन का योग छपे कुल से अलग है। मूल बिल पर कर, छूट और शुल्क जाँचें।")}</p>
      {printed != null && computed != null && <p>{t("Extracted sum", "पढ़ा गया योग")} {money(computed)} · {t("Printed total", "छपा कुल")} {money(printed)}</p>}
      {scan.crops?.printed_total && <figure>
        <img src={scan.crops.printed_total} alt={t("Printed total outlined on the original bill", "मूल बिल पर चिह्नित छपा कुल")} />
      </figure>}
    </div>}
    {!current && !totalMismatch && <p>{scan.status === "review" ? t("Confirm the extracted amounts to finish checking the charges.", "शुल्क जाँचने के लिए नीचे पढ़ी गई राशियों की पुष्टि करें।")
      : t("No individual charges flagged for review. Check the quote breakdown for the extracted amounts.", "किसी अलग शुल्क पर सवाल नहीं मिला। पढ़ी गई राशियाँ नीचे देखें।")}</p>}
    {current && <>
      <div className="visual-xray-rows" role="group" aria-label={t("Charges to check", "जाँचने वाले शुल्क")}>
        {findings.map(({ row, mismatch }) => <button type="button" key={row.id}
          aria-pressed={current.row.id === row.id}
          onClick={() => setSelected(row.id)}>
          <span>{t("Line", "मद")} {scan.document.lines.indexOf(row) + 1} · {row.description}</span>
          <strong>{row.line_paise == null ? t("Unread", "अपठित") : money(row.line_paise)}</strong>
          <small>{mismatch ? t("Arithmetic mismatch", "गणना में अंतर") : t("Ask for clarification", "स्पष्टीकरण माँगें")}</small>
        </button>)}
      </div>
      <div className="visual-xray-detail" aria-live="polite">
        <h3>{current.row.description}</h3>
        {crop ? <figure>
          <img src={crop} alt={t("Original bill strip with the printed amount outlined", "मूल बिल में छपी राशि चिह्नित है")} />
          <figcaption>{t("Highlighted amount on the source document", "मूल दस्तावेज़ पर चिह्नित राशि")}</figcaption>
        </figure> : <p>{t("Exact source location unavailable. Use the line description and amount to check the original.", "सटीक स्थान उपलब्ध नहीं है। मूल बिल में मद और राशि देखें।")}</p>}
        <ul>{current.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
        {current.formula && <p>{t("Quantity × printed unit price", "मात्रा × छपी इकाई कीमत")} · {current.formula}</p>}
        {current.difference > 0 && <p>{t("Difference from matching reference", "मिलते संदर्भ से अंतर")} · {money(current.difference)}</p>}
        {onCounterOffer && <button type="button" onClick={onCounterOffer}>
          {t("See counter-offer", "काउंटर-ऑफ़र देखें")}
        </button>}
        {translate && <details key={current.row.id}>
          <summary>{t("Translate this explanation", "इस स्पष्टीकरण का अनुवाद करें")}</summary>
          <TranslateText text={current.reasons.join(" ")} target={target || "hi-IN"} t={t} original={false}/>
        </details>}
      </div>
    </>}
  </section>;
}
