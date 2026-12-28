"use client";

import {useState} from "react";
import {Icon,categoryIcons,categories,hiCategories,localDay,money} from "./ui";

export function BillOccurrence({bill,bills,entries,t,locale,resolve}) {
  const [pick,setPick]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  if(!bill) return <p>{t("This bill is unavailable.","यह बिल उपलब्ध नहीं है।")}</p>;
  const trial=bill.kind==="trial";
  const matching=entries.filter(row=>row.amount_paise===bill.amount_paise&&row.date<=localDay()&&!bills.some(other=>other.paymentEntryId===row.id));
  const statuses={
    pay:t("Payment recorded in Activity.","भुगतान लेनदेन में दर्ज है।"),
    link:t("Existing payment linked.","मौजूदा भुगतान जुड़ा है।"),
    skip:t("This occurrence was skipped.","यह भुगतान छोड़ दिया गया।"),
    acknowledge:t("Trial reminder acknowledged.","ट्रायल की याद देख ली गई।"),
    cancelled:t("You marked this trial as cancelled.","आपने ट्रायल को रद्द चिह्नित किया।"),
  };
  async function act(action) {
    setBusy(true);setError("");
    try {await resolve(action,pick);}
    catch(err) {setError(err.message);}
    finally {setBusy(false);}
  }
  return <div className="expense-overview">
    <h3>{bill.name}</h3><strong>{money(bill.amount_paise)}</strong>
    <p>{trial?t("Trial ends","ट्रायल समाप्ति"):t("Due date","देय तारीख")} · <time dateTime={bill.date}>{new Date(bill.date+"T12:00:00").toLocaleDateString(locale,{dateStyle:"long"})}</time></p>
    {(bill.resolution||bill.paid)?<>
      <p role="status">{statuses[bill.resolution]||t("Marked paid in the calendar.","कैलेंडर में भुगतान चिह्नित है।")}</p>
      <button type="button" disabled={busy} onClick={()=>act("undo")}>{t("Undo","पूर्ववत करें")}</button>
    </>:trial?<div className="actions">
      <button type="button" disabled={busy} onClick={()=>act("acknowledge")}>{t("Got it","समझ गया")}</button>
      <button type="button" disabled={busy} onClick={()=>act("cancelled")}>{t("I cancelled it","मैंने रद्द किया")}</button>
    </div>:<>
      {matching.length>0&&<label>{t("Link a payment already in Activity","लेनदेन में मौजूद भुगतान जोड़ें")}<select value={pick} onChange={event=>setPick(event.target.value)}>
        <option value="">{t("Choose payment","भुगतान चुनें")}</option>{matching.map(row=><option key={row.id} value={row.id}>{row.merchant} · {row.date}</option>)}
      </select></label>}
      <div className="actions">
        <button type="button" disabled={busy} onClick={()=>act("skip")}>{t("Skip this occurrence","यह भुगतान छोड़ें")}</button>
        <button className="primary" type="button" disabled={busy} onClick={()=>act(pick?"link":"pay")}>{pick?t("Link payment","भुगतान जोड़ें"):t(`Record payment of ${money(bill.amount_paise)}`,`${money(bill.amount_paise)} भुगतान दर्ज करें`)}</button>
      </div>
    </>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}

export function WorkspaceSettings({profile,logout,t,hi,mode,sample,openAccess,toggleLanguage,switchView}) {
  const [section,setSection]=useState("general");
  const sections=[["general",t("General","सामान्य")],["automation",t("Automation","स्वचालन")],["privacy",t("AI and privacy","AI और गोपनीयता")],["data",t("Your data","आपका डेटा")],["help",t("Help and about","सहायता")]];
  const identity=profile?.name||(sample?"BachatCopilot Demo":t("Device workspace","डिवाइस कार्यक्षेत्र"));
  return <div className="phase-stack"><h1>{t("Settings","सेटिंग्स")}</h1><div className="account-settings">
    <nav aria-label={t("Settings sections","सेटिंग अनुभाग")}>{sections.map(([id,label])=><button key={id} aria-pressed={section===id} onClick={()=>setSection(id)}>{label}</button>)}<button onClick={logout}>{t("Sign out","साइन आउट")}</button></nav>
    <div className="phase-stack"><section className="card account-identity"><span aria-hidden="true">{identity.slice(0,1).toUpperCase()}</span><div><h2>{identity}</h2><small>{profile?.email||(sample?t("Sample data","नमूना डेटा"):t("Stored in this browser","इस ब्राउज़र में संग्रहीत"))}</small></div></section>
    <section className="card home-shell-links"><h2>{sections.find(([id])=>section===id)[1]}</h2>
    {section==="general"&&<><p>{t("Currency","मुद्रा")} · INR (₹)</p><button onClick={toggleLanguage}>{t("Language · English","भाषा · हिन्दी")}</button><a href="#sharing">{t("Your groups","आपके समूह")}</a>
      {!profile&&<><a href="/app?account=register">{t("Create a personal account","निजी खाता बनाएँ")}</a><a href="/app?account=signin">{t("Sign in with email","ईमेल से प्रवेश")}</a>{mode==="demo"&&<button onClick={()=>switchView(!sample)}>{sample?t("Use device-only ledger","डिवाइस पर निजी खाता खोलें"):t("View sample data","नमूना डेटा देखें")}</button>}</>}</>}
    {section==="automation"&&<><a href="#recurring">{t("Manage recurring payments","नियमित भुगतान प्रबंधित करें")}</a><a href="#inbox">{t("Review reminders and proposals","रिमाइंडर और प्रस्ताव देखें")}</a></>}
    {section==="privacy"&&<><p>Sarvam · {mode==="live"?t("Access code","एक्सेस कोड"):mode==="byok"?t("Your API key","आपकी API कुंजी"):t("Live access off","लाइव एक्सेस बंद")}</p><p>{t("Keys and access codes last for this browser tab. Review captured entries before saving.","कुंजी और कोड इस टैब के लिए हैं। सहेजने से पहले एंट्री जाँचें।")}</p><button onClick={openAccess}>{t("Configure Sarvam","Sarvam सेट करें")}</button></>}
    {section==="data"&&<><p>{profile?t("Your private workspace is saved to your account. Group members see bills you share with their group.","आपका निजी कार्यक्षेत्र खाते में सहेजा जाता है। समूह सदस्य केवल साझा बिल देखते हैं।"):t("This ledger is stored on this device.","यह खाता इस डिवाइस पर सहेजा जाता है।")}</p><a href="#import">{t("Import entries","एंट्री आयात करें")}</a><a href="#activity">{t("Export CSV from Activity","लेनदेन से CSV निकालें")}</a></>}
    {section==="help"&&<><p>BachatCopilot · {t("Personal finance workspace","निजी वित्त कार्यक्षेत्र")}</p><a href="#help">{t("Keyboard shortcuts","कीबोर्ड शॉर्टकट")}</a><a href="#voice">{t("Voice entry guide","आवाज़ एंट्री मार्गदर्शिका")}</a></>}
    </section></div></div></div>;
}

export function LedgerDirectory({type,entries,month,t,hi}) {
  const [query,setQuery]=useState("");
  const [selected,setSelected]=useState("");
  const categoryMode=type==="categories";
  const totals=new Map(categoryMode?categories.map(name=>[name,{count:0,amount:0}]):[]);
  const today=localDay();
  for(const row of entries){
    if(row.date>today||(categoryMode&&!row.date.startsWith(month))) continue;
    const name=categoryMode?row.category:row.merchant;
    if(!name) continue;
    const total=totals.get(name)||{count:0,amount:0};
    totals.set(name,{count:total.count+1,amount:total.amount+row.amount_paise});
  }
  const label=name=>categoryMode&&hi?(hiCategories[categories.indexOf(name)]||name):name;
  const needle=query.trim().toLocaleLowerCase();
  const rows=[...totals].filter(([name])=>[name,label(name)].some(value=>value.toLocaleLowerCase().includes(needle)))
    .sort(([a,x],[b,y])=>y.amount-x.amount||a.localeCompare(b));
  return <div className="phase-stack">
    <div className="workspace-heading"><div><h1>{categoryMode?t("Categories","श्रेणियाँ"):t("Merchants","व्यापारी")}</h1>
    <small>{categoryMode?new Date(month+"-01T12:00:00").toLocaleDateString(hi?"hi-IN":"en-IN",{month:"long",year:"numeric"}):t("All time","सभी समय")}</small></div></div>
    <div className="sharing-grid"><section className="card ledger-directory">
      <label>{categoryMode?t("Find a category","श्रेणी खोजें"):t("Find a merchant","व्यापारी खोजें")}<input name="directory-search" type="search" value={query} onChange={event=>setQuery(event.target.value)}/></label>
      <ul>{rows.map(([name,total])=><li key={name}><button className="group-row" aria-pressed={selected===name} onClick={()=>setSelected(name)}>
        <Icon name={categoryMode?categoryIcons[categories.indexOf(name)]||"dashboard":"wallet"}/><span><strong>{label(name)}</strong><small>{t(`${total.count} entries`,`${total.count} एंट्री`)}</small></span>
        <b>{money(total.amount)}</b><Icon name="arrow" size={14}/></button></li>)}</ul>
      {!rows.length&&<p role="status">{query?t("No matches.","कोई परिणाम नहीं।"):t("Your entries will appear here.","आपकी एंट्री यहाँ दिखेंगी।")}</p>}
    </section><aside className="card"><h2>{selected||t("Merchant detail","व्यापारी विवरण")}</h2>{selected?<><p>{money(totals.get(selected)?.amount||0)} · {totals.get(selected)?.count||0} {t("entries","एंट्री")}</p><a href={"#activity?"+new URLSearchParams({merchant:selected})}>{t("View all entries","सभी एंट्री देखें")}</a></>:<p>{t("Select a merchant to see their total and open their transactions.","कुल राशि और लेनदेन देखने के लिए व्यापारी चुनें।")}</p>}</aside></div>
  </div>;
}
