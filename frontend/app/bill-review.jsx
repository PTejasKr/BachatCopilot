"use client";

import { useRef, useState } from "react";
import { decimal } from "./ui";

function paise(value) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) throw new Error("Enter rupees with up to two decimal places.");
  const [whole, fraction = ""] = value.split(".");
  return Number(whole + fraction.padEnd(2, "0"));
}

export default function BillReview({ scan, pending, cancel, onReview, onError, t }) {
  const nextKey = useRef(0);
  const [lines, setLines] = useState(() => scan.document.lines.map(row => ({ ...row, key: row.id })));
  const [adjustments, setAdjustments] = useState(() => (scan.document.adjustments || [])
    .map((row, index) => ({ ...row, key: "adjustment-" + index, source_index: index })));
  const canEdit = !scan.document.incomplete && scan.document.currency === "INR";

  function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    try {
      onReview({
        revision: scan.revision,
        lines: lines.map(({ id, key }) => ({
          id: id ?? null,
          description: fields.get(key + "-name"),
          quantity: fields.get(key + "-qty") ? Number(fields.get(key + "-qty")) : null,
          unit_paise: fields.get(key + "-unit") ? paise(fields.get(key + "-unit")) : null,
          line_paise: paise(fields.get(key + "-amount")),
        })),
        adjustments: adjustments.map(({ source_index, key }) => ({
          source_index: source_index ?? null,
          description: fields.get(key + "-name"),
          kind: fields.get(key + "-kind"),
          paise: paise(fields.get(key + "-amount")),
        })),
        printed_total_paise: paise(fields.get("printed_total")),
      });
    } catch (error) {
      onError(error.message);
    }
  }

  return <form onSubmit={submit}>
    <h3>{t("Check the extracted amounts", "पढ़ी गई राशियाँ जाँचें")}</h3>
    {cancel && <button type="button" onClick={cancel} disabled={pending}>{t("Cancel edits", "संपादन रद्द करें")}</button>}
    <ul>{scan.analysis.issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>
    {canEdit && <>
      <p>{t("Add lines the scan missed. Remove entries that are duplicated or absent from the source. The corrected rows must add up to the printed total.",
        "स्कैन में छूटी मदें जोड़ें। दोहराई गई या मूल बिल में न दिखने वाली मदें हटाएँ। सही की गई राशियों का योग छपे कुल के बराबर होना चाहिए।")}</p>
      {lines.map((row, index) => <fieldset key={row.key} disabled={pending}>
        <legend>{t("Charge", "शुल्क")} {index + 1}</legend>
        {row.id && scan.crops[row.id] &&
          <img className="scan-crop" src={scan.crops[row.id]} alt={t("Highlighted source amount", "मूल दस्तावेज़ में चिह्नित राशि")} />}
        <label>{t("Description", "विवरण")}<input name={row.key + "-name"} required maxLength={250} defaultValue={row.description ?? ""} /></label>
        <label>{t("Quantity", "मात्रा")}<input name={row.key + "-qty"} type="number" min="1" max="10000" defaultValue={row.quantity ?? ""} /></label>
        <label>{t("Printed unit price (₹), if shown", "छपी इकाई कीमत (₹), अगर दी गई है")}
          <input name={row.key + "-unit"} type="number" min="0" step="0.01" defaultValue={row.amount_only || row.unit_paise == null ? "" : decimal(row.unit_paise)} />
        </label>
        <label>{t("Amount (₹)", "राशि (₹)")}<input name={row.key + "-amount"} required type="number" min="0" step="0.01" defaultValue={row.line_paise == null ? "" : decimal(row.line_paise)} /></label>
        <button type="button" onClick={() => setLines(current => current.filter(line => line.key !== row.key))}>
          {t("Remove this charge", "यह शुल्क हटाएँ")}
        </button>
      </fieldset>)}
      <button type="button" disabled={pending || lines.length >= 100} onClick={() => {
        const key = "new-line-" + nextKey.current++;
        setLines(current => [...current, { key }]);
      }}>{t("Add a missed charge", "छूटा हुआ शुल्क जोड़ें")}</button>
      {adjustments.map((row, index) => <fieldset key={row.key} disabled={pending}>
        <legend>{t("Adjustment", "समायोजन")} {index + 1}</legend>
        <label>{t("Description (optional)", "विवरण (वैकल्पिक)")}
          <input name={row.key + "-name"} maxLength={250} defaultValue={row.description ?? ""} />
        </label>
        <label>{t("Adjustment type", "समायोजन का प्रकार")}
          <select name={row.key + "-kind"} defaultValue={row.confidence_bps >= 9000 ? row.kind : ""} required>
            <option value="" disabled>{t("Check the document", "मूल दस्तावेज़ जाँचें")}</option>
            <option value="unallocated_charge">{t("Adds to total", "कुल में जोड़ें")}</option>
            <option value="unallocated_discount">{t("Subtracts from total", "कुल से घटाएँ")}</option>
          </select>
        </label>
        <label>{t("Printed adjustment (₹)", "छपा समायोजन (₹)")}
          <input name={row.key + "-amount"} type="number" min="0" step="0.01" required defaultValue={row.confidence_bps >= 9000 ? decimal(row.paise) : ""} />
        </label>
        <button type="button" onClick={() => setAdjustments(current => current.filter(item => item.key !== row.key))}>
          {t("Remove this adjustment", "यह समायोजन हटाएँ")}
        </button>
      </fieldset>)}
      <button type="button" disabled={pending || adjustments.length >= 50} onClick={() => {
        const key = "new-adjustment-" + nextKey.current++;
        setAdjustments(current => [...current, { key }]);
      }}>{t("Add a missed tax, fee or discount", "छूटा हुआ कर, शुल्क या छूट जोड़ें")}</button>
      {scan.crops.printed_total && <img className="scan-crop" src={scan.crops.printed_total} alt={t("Highlighted grand total", "चिह्नित कुल राशि")} />}
      <label>{t("Printed total (₹)", "छपा कुल (₹)")}
        <input name="printed_total" required type="number" min="0" step="0.01" disabled={pending} defaultValue={scan.analysis.original_paise == null ? "" : decimal(scan.analysis.original_paise)} />
      </label>
      <button disabled={pending || !lines.length}>{t("Confirm and recalculate", "पुष्टि करें और दोबारा गणना करें")}</button>
      {scan.mode === "live" && <small>{t("Confirming can send the corrected quote rows to Sarvam for analysis.",
        "पुष्टि करने पर सुधारी गई मदें विश्लेषण के लिए Sarvam को भेजी जा सकती हैं।")}</small>}
    </>}
  </form>;
}
