"use client";

import { useEffect, useState } from "react";
import { Icon, money } from "./ui";
import { shareToWhatsApp } from "./native-bridge";

const SYNC_KEY = "bachat.keep.sync.v1";

export function formatKeepNote({ summary, entries = [], bills = [], day }) {
  const today = day || `${summary?.month || ""}-${String(summary?.day || 1).padStart(2, "0")}`;
  const month = summary?.month || today.slice(0, 7);
  const topCategories = (summary?.categories || [])
    .filter((row) => row.spent > 0)
    .sort((a, b) => b.spent - a.spent)
    .slice(0, 5);
  const dueBills = bills
    .filter((row) => !row.paid && !row.resolution)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);
  const recent = entries
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  const lines = [
    `BachatCopilot · ${month}`,
    `Updated: ${today}`,
    "",
    `Spent this month: ${money(summary?.spent || 0)}`,
  ];
  if ((summary?.budget || 0) > 0) {
    const left = summary.left || 0;
    lines.push(
      `Budget: ${money(summary.budget)} (${left < 0 ? `${money(Math.abs(left))} over` : `${money(left)} left`})`
    );
  }
  if (topCategories.length) {
    lines.push("", "Top categories:");
    for (const row of topCategories) lines.push(`- ${row.name}: ${money(row.spent)}`);
  }
  if (dueBills.length) {
    lines.push("", "Upcoming bills:");
    for (const bill of dueBills) lines.push(`- ${bill.name} (${bill.date}): ${money(bill.amount_paise)}`);
  }
  if (recent.length) {
    lines.push("", "Recent entries:");
    for (const row of recent) lines.push(`- ${row.date} · ${row.merchant}: ${money(row.amount_paise)}`);
  }
  return lines.join("\n");
}

export default function KeepSyncPanel({ data, t, openAssistant }) {
  const [status, setStatus] = useState("");
  const [lastSynced, setLastSynced] = useState(null);
  const [openKeep, setOpenKeep] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SYNC_KEY) || "null");
      if (saved?.at) setLastSynced(saved.at);
    } catch {
      /* ignore corrupt preference */
    }
  }, []);

  const summary = data?.summary;
  const entries = data?.state?.entries || [];
  const bills = data?.overview?.bills || [];
  const noteText = formatKeepNote({ summary, entries, bills });
  const title = `BachatCopilot · ${summary?.month || "Summary"}`;

  function markSynced(channel) {
    const at = new Date().toISOString();
    setLastSynced(at);
    try {
      localStorage.setItem(SYNC_KEY, JSON.stringify({ at, channel }));
    } catch {
      /* ignore quota error */
    }
  }

  async function syncToKeep() {
    setStatus("");
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title, text: noteText });
        markSynced("share");
        setStatus(t("Shared to your notes app.", "आपके नोट्स ऐप में साझा किया गया।"));
        return;
      }
      await navigator.clipboard.writeText(`${title}\n\n${noteText}`);
      markSynced("clipboard");
      if (openKeep) window.open("https://keep.google.com/", "_blank", "noopener,noreferrer");
      setStatus(
        openKeep
          ? t("Note copied. Paste it into Google Keep.", "नोट कॉपी हो गया। Google Keep में पेस्ट करें।")
          : t("Note copied to clipboard for Google Keep.", "Google Keep के लिए नोट कॉपी हो गया।")
      );
    } catch (err) {
      if (err?.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(`${title}\n\n${noteText}`);
        markSynced("clipboard");
        setStatus(t("Note copied to clipboard for Google Keep.", "Google Keep के लिए नोट कॉपी हो गया।"));
      } catch {
        setStatus(t("Could not copy automatically. Select the preview text below.", "अपने आप कॉपी नहीं हुआ। नीचे दिया टेक्स्ट चुनें।"));
      }
    }
  }

  async function copyOnly() {
    try {
      await navigator.clipboard.writeText(`${title}\n\n${noteText}`);
      markSynced("clipboard");
      setStatus(t("Copied! Ready to paste into Google Keep.", "कॉपी हो गया! Google Keep में पेस्ट करें।"));
    } catch {
      setStatus(t("Copy blocked. Select the preview text below.", "कॉपी नहीं हो पाया। नीचे का टेक्स्ट कॉपी करें।"));
    }
  }

  return (
    <div className="phase-stack">
      <section className="card">
        <h2>{t("Sync to Google Keep", "Google Keep में सिंक करें")}</h2>
        <p>
          {t(
            "Personal Google Keep accounts don’t expose a direct public write API. On Android this opens your share sheet so you can send straight to Keep; on desktop it copies the formatted note and opens Keep.",
            "निजी Google Keep खातों में सीधा पब्लिक राइट API नहीं होता। Android पर शेयर शीट खुलती है ताकि आप सीधे Keep में भेज सकें; डेस्कटॉप पर नोट कॉपी होकर Keep खुल जाता है।"
          )}
        </p>
        {lastSynced && (
          <small>
            {t("Last synced", "आख़िरी सिंक")}: {new Date(lastSynced).toLocaleString("en-IN")}
          </small>
        )}
        <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12 }}>
          <input
            type="checkbox"
            checked={openKeep}
            onChange={(e) => setOpenKeep(e.target.checked)}
            style={{ width: 18, height: 18 }}
          />
          {t("Open keep.google.com after copying (desktop)", "कॉपी करने के बाद keep.google.com खोलें (डेस्कटॉप)")}
        </label>
        <div className="actions" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
          <button type="button" className="primary" onClick={syncToKeep}>
            <Icon name="upload" size={16} />
            {t("Sync to Keep Notes", "Keep Notes में सिंक करें")}
          </button>
          <button type="button" onClick={copyOnly}>
            <Icon name="check" size={16} />
            {t("Copy note", "नोट कॉपी करें")}
          </button>
          <button
            type="button"
            onClick={async () => {
              const mode = await shareToWhatsApp(`${title}\n\n${noteText}`);
              if (mode !== "cancelled") markSynced(mode);
              setStatus(
                mode === "cancelled"
                  ? ""
                  : t("Opened WhatsApp share.", "WhatsApp शेयर खोला गया।")
              );
            }}
          >
            <Icon name="share" size={16} />
            {t("WhatsApp group", "WhatsApp समूह")}
          </button>
          {openAssistant && (
            <button type="button" onClick={openAssistant}>
              <Icon name="spark" size={16} />
              {t("Ask Sarvam to summarize", "Sarvam से सार बनवाएँ")}
            </button>
          )}
        </div>
        {status && (
          <p role="status" style={{ marginTop: 10 }}>
            <strong>{status}</strong>
          </p>
        )}
      </section>
      <section className="card">
        <h3>{t("Note preview", "नोट प्रीव्यू")}</h3>
        <pre
          style={{
            marginTop: 10,
            whiteSpace: "pre-wrap",
            fontFamily: "var(--font-pulse-body)",
            fontSize: ".85rem",
            lineHeight: 1.55,
            color: "var(--text)",
            background: "var(--raised)",
            padding: 14,
            borderRadius: 20,
          }}
        >
          {noteText}
        </pre>
      </section>
    </div>
  );
}
