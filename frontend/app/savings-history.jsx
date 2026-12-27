"use client";

import { useState } from "react";
import { savingsSummary } from "./savings-history-state.mjs";
import { money } from "./ui";

function signed(paise) {
  if (paise === 0) return money(0);
  return (paise < 0 ? "−" : "+") + money(Math.abs(paise));
}

export default function SavingsHistory({ records, remove, openGoals, t }) {
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(null);
  const totals = savingsSummary(records);
  const labels = {
    changed: t("Changed", "बदला हुआ"),
    original_only: t("Only on original", "सिर्फ मूल बिल में"),
    revised_only: t("Only on revised", "सिर्फ संशोधित बिल में"),
  };

  async function removeEntry(id) {
    setError("");
    try {
      await remove(id);
      setRemoving(null);
    } catch (e) {
      setError(e.message);
    }
  }

  return <section className="panel">
    <p>{t("Saved comparisons with matched payment evidence. This history is stored in this browser.",
      "भुगतान प्रमाण से जुड़ी सहेजी गई तुलनाएँ। यह इतिहास इसी ब्राउज़र में सहेजा जाता है।")}</p>
    <div className="actions"><button type="button" onClick={openGoals}>{t("Open savings goals", "बचत के लक्ष्य खोलें")}</button></div>
    <dl>
      <div><dt>{t("Documented reductions", "दर्ज कटौतियाँ")}</dt><dd>{money(totals.reductions)}</dd></div>
      <div><dt>{t("Documented increases", "दर्ज बढ़ोतरी")}</dt><dd>{money(totals.increases)}</dd></div>
      <div><dt>{t("Net reduction", "शुद्ध कटौती")}</dt><dd>{totals.net < 0 ? signed(totals.net) : money(totals.net)}</dd></div>
    </dl>
    {!records.length && <p>{t("In Bill Check, compare a revised invoice, confirm payment evidence and save the comparison.",
      "बिल जाँच में संशोधित बिल की तुलना करें, भुगतान प्रमाण की पुष्टि करें और तुलना सहेजें।")}</p>}
    {error && <p role="alert">{error}</p>}
    {records.map(row => <details key={row.id}>
      <summary><strong>{row.revised.merchant}</strong> · {row.payment.paid_on} · {signed(row.delta_paise)}</summary>
      <dl>
        <div><dt>{t("Original total", "मूल कुल")}</dt><dd>{money(row.original.total_paise)}{row.original.date && " · " + row.original.date}</dd></div>
        <div><dt>{t("Revised invoice", "संशोधित बिल")}</dt><dd>{money(row.revised.total_paise)}{row.revised.date && " · " + row.revised.date}</dd></div>
        <div><dt>{t("Matched payment evidence", "मिला हुआ भुगतान प्रमाण")}</dt><dd>
          {money(row.payment.amount_paise)} · {row.payment.source === "sms" ? t("Bank SMS", "बैंक SMS") : t("UPI screenshot", "UPI स्क्रीनशॉट")}
        </dd></div>
      </dl>
      {!!row.changes.length && <ul>{row.changes.map((line, index) => <li key={index}>
        {labels[line.status]} · {[line.original_label, line.revised_label].filter(Boolean).filter((label, i, all) => all.indexOf(label) === i).join(" → ")}
        {" · "}{signed(line.delta_paise)}
      </li>)}</ul>}
      {!!row.adjustment_delta_paise && <p>{t("Net tax, fee and discount changes", "कर, शुल्क और छूट का कुल अंतर")} · {signed(row.adjustment_delta_paise)}</p>}
      {removing === row.id ? <div>
        <p>{t("If this comparison contributed to a goal, its contribution will be removed.", "अगर तुलना किसी लक्ष्य में जुड़ी है, तो उसका योगदान हट जाएगा।")}</p>
        <button type="button" onClick={() => removeEntry(row.id)}>{t("Remove this entry", "यह रिकॉर्ड हटाएँ")}</button>
        <button type="button" onClick={() => setRemoving(null)}>{t("Cancel", "रद्द करें")}</button>
      </div> : <button type="button" onClick={() => setRemoving(row.id)}>{t("Remove from history", "इतिहास से हटाएँ")}</button>}
    </details>)}
  </section>;
}
