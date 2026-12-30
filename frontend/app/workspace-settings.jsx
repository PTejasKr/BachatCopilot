"use client";
import { useEffect, useState } from "react";
import { Icon } from "./ui";
import { exportActivity, exportWorkspace } from "./workspace-download";
import { formatKeepNote } from "./keep-sync";
import {
  isNativeAndroid,
  openAssistantSettings,
  pinHomeWidget,
  shareToWhatsApp,
} from "./native-bridge";
import "./workspace-settings.css";

const WA_PREFS_KEY = "bachat.whatsapp.prefs.v1";

function Row({ icon, title, description, href, onClick, value }) {
  const body = (
    <>
      <span className="settings-icon"><Icon name={icon} /></span>
      <span className="settings-copy">
        <strong>{title}</strong>
        {description && <small>{description}</small>}
      </span>
      {value && <span className="settings-value">{value}</span>}
      {(href || onClick) && <Icon name="arrow" size={15} />}
    </>
  );
  if (href) return <a className="settings-row" href={href}>{body}</a>;
  if (onClick) return <button className="settings-row" type="button" onClick={onClick}>{body}</button>;
  return <div className="settings-row">{body}</div>;
}

function Group({ title, children }) {
  return <section className="card settings-group"><h2>{title}</h2>{children}</section>;
}

export default function WorkspaceSettings({
  data,
  section,
  profile,
  logout,
  t,
  hi,
  mode,
  sample,
  theme = "dark",
  toggleTheme,
  openAccess,
  toggleLanguage,
  switchView,
  openShortcuts,
}) {
  const [waGroup, setWaGroup] = useState("");
  const [autoWa, setAutoWa] = useState(false);
  const [notice, setNotice] = useState("");
  const native = isNativeAndroid();

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(WA_PREFS_KEY) || "null");
      if (saved) {
        setWaGroup(saved.group || "");
        setAutoWa(Boolean(saved.auto));
      }
    } catch {
      /* ignore corrupt prefs */
    }
  }, []);

  function saveWa(nextGroup, nextAuto) {
    setWaGroup(nextGroup);
    setAutoWa(nextAuto);
    try {
      localStorage.setItem(WA_PREFS_KEY, JSON.stringify({ group: nextGroup, auto: nextAuto }));
    } catch {
      /* ignore quota */
    }
  }

  async function handleAssistant() {
    const opened = await openAssistantSettings();
    setNotice(
      opened
        ? t("Opened Android Digital Assistant settings.", "Android डिजिटल असिस्टेंट सेटिंग्स खोली गईं।")
        : t("Install the Android APK to set BachatCopilot as your system digital assistant.", "सिस्टम डिजिटल असिस्टेंट चुनने के लिए Android APK इंस्टॉल करें।")
    );
  }

  async function handlePin(widget, label) {
    const ok = await pinHomeWidget(widget);
    setNotice(
      ok
        ? t(`Pin prompt requested for ${label}.`, `${label} विजेट जोड़ने का अनुरोध भेजा गया।`)
        : t("On Android, long-press your home screen → Widgets → BachatCopilot.", "Android पर होम स्क्रीन दबाकर रखें → Widgets → BachatCopilot।")
    );
  }

  async function handleWhatsAppSummary() {
    const header = waGroup ? `[${waGroup}]\n` : "";
    const note = header + formatKeepNote({
      summary: data?.summary,
      entries: data?.state?.entries || [],
      bills: data?.overview?.bills || [],
    });
    const via = await shareToWhatsApp(note);
    if (via !== "cancelled") {
      setNotice(t("Opened WhatsApp share with your formatted summary.", "सारांश के साथ WhatsApp शेयर खोला गया।"));
    }
  }

  const sections = [
    ["general", "adjust", t("Appearance & General", "दिखावट और सामान्य")],
    ["assistant", "assistant", t("Assistant & Sharing", "असिस्टेंट और शेयर")],
    ["widgets", "widget", t("Home Widgets", "होम विजेट्स")],
    ["automation", "calendar", t("Automation", "स्वचालन")],
    ["privacy", "spark", t("AI & Privacy", "AI और गोपनीयता")],
    ["data", "wallet", t("Data & Keep Sync", "डेटा और Keep सिंक")],
    ["help", "chat", t("Help & About", "सहायता और परिचय")],
  ];
  const selected = sections.some(([id]) => id === section) ? section : "general";
  const identity = profile?.name || (sample ? "BachatCopilot Demo" : t("Device workspace", "डिवाइस कार्यक्षेत्र"));
  const aiMode = mode === "live" ? t("Access code", "एक्सेस कोड") : mode === "byok" ? t("Your API key", "आपकी API कुंजी") : t("Live access off", "लाइव एक्सेस बंद");

  return (
    <div className="phase-stack">
      <h1>{t("Settings", "सेटिंग्स")}</h1>
      {notice && (
        <p role="status" className="card" style={{ padding: "12px 16px" }}>
          {notice}
        </p>
      )}
      <div className="account-settings">
        <nav aria-label={t("Settings sections", "सेटिंग अनुभाग")}>
          {sections.map(([id, icon, label]) => (
            <a key={id} href={"#settings?section=" + id} aria-current={selected === id ? "page" : undefined}>
              <Icon name={icon} />
              {label}
            </a>
          ))}
          {profile && <a href="/app?account=signin">{t("Switch account", "खाता बदलें")}</a>}
          <button type="button" onClick={logout}>
            {profile ? t("Sign out", "साइन आउट") : t("Exit workspace", "कार्यक्षेत्र छोड़ें")}
          </button>
        </nav>

        <div className="phase-stack">
          {selected === "general" && (
            <>
              <section className="card account-identity">
                <span aria-hidden="true">{identity[0].toUpperCase()}</span>
                <div>
                  <h2>{identity}</h2>
                  <small>{profile?.email || (sample ? t("Sample data", "नमूना डेटा") : t("Stored on this device", "इस डिवाइस पर सहेजा गया"))}</small>
                </div>
              </section>

              <Group title={t("Appearance", "दिखावट")}>
                <Row
                  icon={theme === "dark" ? "moon" : "sun"}
                  title={t("Theme mode", "थीम मोड")}
                  description={theme === "dark"
                    ? t("Dark · Sotto Liquid Glass (120Hz)", "डार्क · Sotto Liquid Glass (120Hz)")
                    : t("Light · PULSE Minimal", "लाइट · PULSE मिनिमल")}
                  value={theme === "dark" ? "Liquid Glass" : "PULSE Light"}
                  onClick={toggleTheme}
                />
                <Row icon="wallet" title={t("Main currency", "मुख्य मुद्रा")} value="INR · ₹" />
                <Row icon="calendar" title={t("Monthly totals", "मासिक कुल")} value={t("Calendar month", "कैलेंडर माह")} />
                <Row icon="chat" title={t("Language", "भाषा")} value={hi ? "हिन्दी" : "English"} onClick={toggleLanguage} />
              </Group>

              <Group title={t("Workspace", "कार्यक्षेत्र")}>
                <Row icon="split" title={t("Your groups", "आपके समूह")} href="#sharing" />
                {!profile && (
                  <>
                    <Row icon="user" title={t("Create an account", "खाता बनाएँ")} href="/app?account=register" />
                    <Row icon="user" title={t("Sign in with email", "ईमेल से प्रवेश")} href="/app?account=signin" />
                    {mode === "demo" && (
                      <Row
                        icon="wallet"
                        title={sample ? t("Use device-only ledger", "निजी खाता खोलें") : t("View sample data", "नमूना डेटा देखें")}
                        onClick={() => switchView(!sample)}
                      />
                    )}
                  </>
                )}
              </Group>
            </>
          )}

          {selected === "assistant" && (
            <>
              <Group title={t("Digital Assistant", "डिजिटल असिस्टेंट")}>
                <Row
                  icon="assistant"
                  title={t("Set as default digital assistant", "डिफ़ॉल्ट डिजिटल असिस्टेंट चुनें")}
                  description={t(
                    "Open Android Default Apps settings to switch your system assistant to BachatCopilot.",
                    "BachatCopilot को सिस्टम असिस्टेंट बनाने के लिए Android डिफ़ॉल्ट ऐप्स खोलें।"
                  )}
                  value={native ? t("Open", "खोलें") : t("APK only", "केवल APK")}
                  onClick={handleAssistant}
                />
                <Row
                  icon="share"
                  title={t("Route Android shares here", "शेयर किए गए बिल यहाँ खोलें")}
                  description={t(
                    "Sharing text, UPI SMS, screenshots, or PDFs from any app sends them into BachatCopilot.",
                    "किसी भी ऐप से टेक्स्ट, UPI SMS, स्क्रीनशॉट या PDF सीधे BachatCopilot में खुलता है।"
                  )}
                  value={t("Enabled", "चालू")}
                />
              </Group>

              <Group title={t("WhatsApp Group Auto-Share", "WhatsApp समूह शेयर")}>
                <div style={{ padding: "10px 2px", display: "grid", gap: 10 }}>
                  <label style={{ margin: 0 }}>
                    {t("Default WhatsApp group label", "डिफ़ॉल्ट WhatsApp समूह नाम")}
                    <input
                      type="text"
                      value={waGroup}
                      placeholder={t("e.g. Flatmates Expenses", "उदा. रूममेट खर्च")}
                      onChange={(e) => saveWa(e.target.value, autoWa)}
                    />
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 10, margin: 0 }}>
                    <input
                      type="checkbox"
                      checked={autoWa}
                      onChange={(e) => saveWa(waGroup, e.target.checked)}
                      style={{ width: 18, height: 18 }}
                    />
                    {t("Pre-fill WhatsApp share after saving splits", "बँटवारा सहेजने पर WhatsApp शेयर तैयार करें")}
                  </label>
                  <small>
                    {t(
                      "WhatsApp blocks silent background posting; this prepares the formatted split/summary and opens your group chat for one-tap send.",
                      "WhatsApp बिना पुष्टि बैकग्राउंड मैसेज नहीं भेजने देता; यह तैयार संदेश सीधे समूह में भेजने के लिए खोलता है।"
                    )}
                  </small>
                </div>
                <Row
                  icon="share"
                  title={t("Share summary to WhatsApp", "सारांश WhatsApp पर भेजें")}
                  description={t("Pre-fills budget, top categories, and pending bills.", "बजट, मुख्य श्रेणियाँ और बिल तैयार करता है।")}
                  onClick={handleWhatsAppSummary}
                />
              </Group>
            </>
          )}

          {selected === "widgets" && (
            <Group title={t("Home Screen Widgets", "होम स्क्रीन विजेट्स")}>
              <Row
                icon="wallet"
                title={t("Budget Left Widget", "बाकी बजट विजेट")}
                description={t("Live monthly balance & progress meter on your Android home screen.", "होम स्क्रीन पर मासिक बाकी बजट और प्रोग्रेस मीटर।")}
                value={native ? t("Pin", "जोड़ें") : t("APK", "APK")}
                onClick={() => handlePin("budget", t("Budget Left", "बाकी बजट"))}
              />
              <Row
                icon="split"
                title={t("Splits Widget", "बँटवारे विजेट")}
                description={t("Shows active split count and pending total.", "चल रहे बँटवारे और बाकी राशि दिखाता है।")}
                value={native ? t("Pin", "जोड़ें") : t("APK", "APK")}
                onClick={() => handlePin("splits", t("Splits", "बँटवारे"))}
              />
              <Row
                icon="leaf"
                title={t("Alternatives Sourced Widget", "खोजे गए विकल्प विजेट")}
                description={t("Highlights verified savings and bill alternatives found.", "पुष्ट बचत और बिल के सस्ते विकल्प दिखाता है।")}
                value={native ? t("Pin", "जोड़ें") : t("APK", "APK")}
                onClick={() => handlePin("alternatives", t("Alternatives Sourced", "खोजे गए विकल्प"))}
              />
            </Group>
          )}

          {selected === "automation" && (
            <>
              <Group title={t("Payments and reminders", "भुगतान और रिमाइंडर")}>
                <Row icon="calendar" title={t("Recurring payments", "नियमित भुगतान")} description={t("Manage bills and trials.", "बिल और ट्रायल प्रबंधित करें।")} href="#recurring" />
                <Row icon="inbox" title={t("Review queue", "समीक्षा सूची")} description={t("Open reminders and budget proposals.", "रिमाइंडर और बजट प्रस्ताव देखें।")} href="#inbox" />
              </Group>
              <Group title={t("Organize entries", "एंट्री व्यवस्थित करें")}>
                <Row icon="adjust" title={t("Categories", "श्रेणियाँ")} href="#categories" />
                <Row icon="wallet" title={t("Merchants", "व्यापारी")} href="#merchants" />
              </Group>
            </>
          )}

          {selected === "privacy" && (
            <>
              <Group title={t("Sarvam AI", "Sarvam AI")}>
                <Row icon="spark" title={t("Configure Sarvam", "Sarvam सेट करें")} description={t("Keys and access codes stay on this device.", "कुंजी और कोड इसी डिवाइस पर रहते हैं।")} value={aiMode} onClick={openAccess} />
              </Group>
              <Group title={t("Privacy", "गोपनीयता")}>
                <Row icon="user" title={t("Personal entries", "निजी एंट्री")} description={profile ? t("Private ledger synced to your account; groups only see shared bills.", "आपका खाता निजी है; समूह केवल साझा बिल देखते हैं।") : t("Stored locally in this browser / APK.", "इस ब्राउज़र / APK में स्थानीय रूप से सहेजा गया।")} />
                <Row icon="mic" title={t("Live AI requests", "लाइव AI अनुरोध")} description={t("Sarvam processes only the voice, receipts, or context for the action you run.", "Sarvam केवल चुनी गई सुविधा के इनपुट संसाधित करता है।")} />
              </Group>
            </>
          )}

          {selected === "data" && (
            <Group title={t("Sync, import and export", "सिंक, आयात और निर्यात")}>
              <Row icon="upload" title={t("Sync to Keep Notes", "Keep Notes में सिंक")} description={t("Share or copy a formatted budget & bills note to Google Keep.", "बजट और बिल का नोट Google Keep में भेजें या कॉपी करें।")} href="#keep-sync" />
              <Row icon="share" title={t("Share to WhatsApp group", "WhatsApp समूह में भेजें")} description={t("Send your monthly snapshot straight to WhatsApp.", "मासिक सारांश WhatsApp पर भेजें।")} onClick={handleWhatsAppSummary} />
              <Row icon="plus" title={t("Import data", "डेटा आयात करें")} description={t("Review CSV rows before importing them.", "आयात से पहले CSV पंक्तियाँ जाँचें।")} href="#import" />
              <Row icon="wallet" title={t("Export as CSV", "CSV निर्यात करें")} description={t("Download all income and expense rows.", "सभी आय और खर्च डाउनलोड करें।")} onClick={() => exportActivity([...data.state.entries, ...data.overview.income.map((row) => ({ ...row, income: true }))])} />
              <Row icon="wallet" title={t("Export as JSON", "JSON निर्यात करें")} description={t("Save a full backup of this workspace.", "कार्यक्षेत्र का पूरा बैकअप रखें।")} onClick={() => exportWorkspace(data)} />
            </Group>
          )}

          {selected === "help" && (
            <>
              <Group title={t("Help", "सहायता")}>
                <Row icon="adjust" title={t("Keyboard shortcuts", "कीबोर्ड शॉर्टकट")} onClick={openShortcuts} />
                <Row icon="mic" title={t("Voice entry", "आवाज़ से एंट्री")} href="#voice" />
              </Group>
              <Group title={t("About", "परिचय")}>
                <Row icon="phone" title={t("App version", "ऐप वर्शन")} value="v1.1.0" />
                <Row icon="chat" title={t("Project documentation", "प्रोजेक्ट दस्तावेज़")} href="https://github.com/PTejasKr/BachatCopilot#readme" />
                <Row icon="user" title={t("Workspace privacy", "कार्यक्षेत्र गोपनीयता")} href="#settings?section=privacy" />
              </Group>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
