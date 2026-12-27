"use client";

import { useEffect, useState } from "react";
import { request } from "./session";
import { money } from "./ui";
import InvoicePayment from "./invoice-payment";

function signed(paise) {
  if (!paise) return money(0);
  return (paise < 0 ? "−" : "+") + money(Math.abs(paise));
}

function Line({ scan, id, t }) {
  if (!id) return null;
  const row = scan.document.lines.find(line => line.id === id);
  const crop = scan.crops?.[id];
  return <div>
    <strong>{row.description} · {money(row.line_paise)}</strong>
    <small>
      {row.quantity != null && t("Quantity", "मात्रा") + " " + row.quantity}
      {!row.amount_only && row.unit_paise != null && " · " + money(row.unit_paise) + " " + t("per unit", "प्रति इकाई")}
    </small>
    {crop && <details><summary>{t("Show printed amount", "छपी राशि देखें")}</summary>
      <img className="scan-crop" src={crop} alt={t("Highlighted printed amount", "छपी राशि हाइलाइट की गई")} />
    </details>}
  </div>;
}

export default function BillRevision({ original, revised, saveHistory, t, stagedPayment }) {
  const [links, setLinks] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const selection = () => ({
    original_id: original.scan_id, revised_id: revised.scan_id,
    original_revision: original.revision, revised_revision: revised.revision, links,
  });

  async function downloadReport() {
    setDownloading(true);
    setDownloadError("");
    try {
      const response = await request("/api/scans/" + revised.scan_id + "/evidence-report", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(selection()),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(typeof data.detail === "string" ? data.detail : "Could not export the comparison.");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "bachatcopilot-evidence-report.pdf";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setDownloadError(e.message);
    } finally {
      setDownloading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    async function compare() {
      try {
        const response = await request("/api/bill-comparison", {
          method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
          body: JSON.stringify({
            original_id: original.scan_id, revised_id: revised.scan_id,
            original_revision: original.revision, revised_revision: revised.revision, links,
          }),
        });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) throw new Error(data.detail || "The documents could not be compared.");
        setResult(data);
      } catch (e) {
        if (!controller.signal.aborted) setError(e.message);
      }
    }
    compare();
    return () => controller.abort();
  }, [original.scan_id, revised.scan_id, original.revision, revised.revision, links]);

  const names = {
    unchanged: t("Same printed amounts", "छपी राशियाँ समान हैं"),
    changed: t("Changed", "बदला हुआ"),
    original_only: t("Only on original", "सिर्फ मूल बिल में"),
    revised_only: t("Only on revised", "सिर्फ संशोधित बिल में"),
  };
  const changes = {
    description: t("description", "विवरण"), quantity: t("quantity", "मात्रा"),
    unit_price: t("unit price", "इकाई कीमत"), amount: t("line amount", "मद की राशि"),
  };
  const adjustmentDelta = result && result.revised_adjustments_paise - result.original_adjustments_paise;
  return <section className="panel">
    <h2>{t("Original vs. revised invoice", "मूल और संशोधित बिल की तुलना")}</h2>
    {error && <p role="alert">{error}</p>}
    {!result && !error && <p role="status">{t("Comparing both documents…", "दोनों दस्तावेज़ों की तुलना हो रही है…")}</p>}
    {result && <>
      <p><strong>{money(result.original_paise)} → {money(result.revised_paise)}</strong> · {signed(result.delta_paise)}</p>
      <p>{t("Difference between printed totals.", "छपे योगों का अंतर।")}</p>
      {result.warnings.map(warning => <p key={warning} role="status">{warning}</p>)}
      {result.lines.map(line => <div className="item" key={JSON.stringify([line.original_id, line.revised_id])}>
        <div>
          <strong>{names[line.status]}</strong>
          {!!line.changed?.length && <small>{line.changed.map(field => changes[field]).join(", ")}</small>}
          {line.original_id && <><small>{t("Original", "मूल")}</small><Line scan={original} id={line.original_id} t={t} /></>}
          {line.revised_id && <><small>{t("Revised", "संशोधित")}</small><Line scan={revised} id={line.revised_id} t={t} /></>}
        </div>
        <span>{signed(line.delta_paise)}</span>
      </div>)}
      <div className="item">
        <div>
          <strong>{t("Document-level taxes, fees and discounts", "बिल के कर, शुल्क और छूट")}</strong>
          {[original, revised].map((scan, index) => <div key={scan.scan_id}>
            <small>{index ? t("Revised", "संशोधित") : t("Original", "मूल")}</small>
            {scan.document.adjustments?.map((entry, i) => <small key={i}>
              {entry.description || t("Adjustment", "समायोजन")} · {signed(entry.kind.endsWith("discount") ? -entry.paise : entry.paise)}
            </small>)}
            <small>{t("Net", "कुल")} · {signed(index ? result.revised_adjustments_paise : result.original_adjustments_paise)}</small>
          </div>)}
        </div>
        <span>{signed(adjustmentDelta)}</span>
      </div>
      <details>
        <summary>{t("Confirm renamed or repeated lines", "बदले नाम या दोहराई गई मदों का मिलान")}</summary>
        <p>{t("Link lines only if they describe the same item. A line shown on just one document may have been renamed.", "सिर्फ उसी मद को जोड़ें जो दोनों जगह समान हो। एक ही बिल में दिख रही मद का नाम बदला हो सकता है।")}</p>
        {original.document.lines.map(row => <label key={row.id}>
          {row.description} · {money(row.line_paise)} ({row.id})
          <select value={links[row.id] || ""} onChange={event => {
            const target = event.target.value;
            const updated = { ...links };
            if (target) updated[row.id] = target;
            else delete updated[row.id];
            setError("");
            setResult(null);
            setLinks(updated);
          }}>
            <option value="">{t("Use automatic match", "अपने आप मिलान करें")}</option>
            {revised.document.lines.map(line => <option key={line.id} value={line.id}
              disabled={Object.entries(links).some(([id, target]) => id !== row.id && target === line.id)}>
              {line.description} · {money(line.line_paise)} ({line.id})
            </option>)}
          </select>
        </label>)}
      </details>
    </>}
    {result && <div>
      <button type="button" onClick={downloadReport} disabled={downloading}>
        {downloading ? t("Preparing report…", "रिपोर्ट तैयार हो रही है…") :
          t("Download redacted evidence PDF", "निजी जानकारी हटाकर प्रमाण PDF डाउनलोड करें")}
      </button>
      <p><small>{t("Includes financial extracts from both documents, highlighted changes and payment match status. Excludes uploaded images and personal fields.",
        "दोनों बिलों की राशियाँ, बदलाव और भुगतान मिलान की स्थिति शामिल हैं। अपलोड की गई तस्वीरें और निजी जानकारी शामिल नहीं हैं।")}</small></p>
      {downloadError && <p role="alert">{downloadError}</p>}
    </div>}
    <InvoicePayment scan={revised} t={t} initialEvidence={stagedPayment}
      saveHistory={result && saveHistory ? async () => {
        const response = await request("/api/scans/" + revised.scan_id + "/payment/history-entry", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(selection()),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not save the comparison.");
        return saveHistory(data);
      } : null} />

  </section>;
}
