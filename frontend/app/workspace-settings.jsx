"use client";
import {Icon} from "./ui";
import {exportActivity,exportWorkspace} from "./workspace-download";
import "./workspace-settings.css";

function Row({icon,title,description,href,onClick,value}){
  const body=<><span className="settings-icon"><Icon name={icon}/></span><span className="settings-copy"><strong>{title}</strong>{description&&<small>{description}</small>}</span>
    {value&&<span className="settings-value">{value}</span>}{(href||onClick)&&<Icon name="arrow" size={15}/>}</>;
  if(href)return <a className="settings-row" href={href}>{body}</a>;
  if(onClick)return <button className="settings-row" type="button" onClick={onClick}>{body}</button>;
  return <div className="settings-row">{body}</div>;
}
function Group({title,children}){
  return <section className="card settings-group"><h2>{title}</h2>{children}</section>;
}
export default function WorkspaceSettings({data,section,profile,logout,t,hi,mode,sample,openAccess,toggleLanguage,switchView,openShortcuts}){
  const sections=[
    ["general","adjust",t("General","सामान्य")],
    ["automation","calendar",t("Automation","स्वचालन")],
    ["privacy","spark",t("AI and privacy","AI और गोपनीयता")],
    ["data","wallet",t("Your data","आपका डेटा")],
    ["help","chat",t("Help and about","सहायता")],
  ];
  const selected=sections.some(([id])=>id===section)?section:"general";
  const identity=profile?.name||(sample?"BachatCopilot Demo":t("Device workspace","डिवाइस कार्यक्षेत्र"));
  const aiMode=mode==="live"?t("Access code","एक्सेस कोड"):mode==="byok"?t("Your API key","आपकी API कुंजी"):t("Live access off","लाइव एक्सेस बंद");
  return <div className="phase-stack"><h1>{t("Settings","सेटिंग्स")}</h1><div className="account-settings">
    <nav aria-label={t("Settings sections","सेटिंग अनुभाग")}>
      {sections.map(([id,icon,label])=><a key={id} href={"#settings?section="+id} aria-current={selected===id?"page":undefined}><Icon name={icon}/>{label}</a>)}
      {profile&&<a href="/app?account=signin">{t("Switch account","खाता बदलें")}</a>}
      <button type="button" onClick={logout}>{profile?t("Sign out","साइन आउट"):t("Exit workspace","कार्यक्षेत्र छोड़ें")}</button>
    </nav>
    <div className="phase-stack">
      {selected==="general"&&<>
        <section className="card account-identity"><span aria-hidden="true">{identity[0].toUpperCase()}</span><div><h2>{identity}</h2><small>{profile?.email||(sample?t("Sample data","नमूना डेटा"):t("Stored in this browser","इस ब्राउज़र में संग्रहीत"))}</small></div></section>
        <Group title={t("Preferences","प्राथमिकताएँ")}>
          <Row icon="wallet" title={t("Main currency","मुख्य मुद्रा")} value="INR · ₹"/>
          <Row icon="calendar" title={t("Monthly totals","मासिक कुल")} value={t("Calendar month","कैलेंडर माह")}/>
          <Row icon="chat" title={t("Language","भाषा")} value={hi?"हिन्दी":"English"} onClick={toggleLanguage}/>
        </Group>
        <Group title={t("Workspace","कार्यक्षेत्र")}>
          <Row icon="split" title={t("Your groups","आपके समूह")} href="#sharing"/>
          {!profile&&<><Row icon="user" title={t("Create an account","खाता बनाएँ")} href="/app?account=register"/><Row icon="user" title={t("Sign in with email","ईमेल से प्रवेश")} href="/app?account=signin"/>
          {mode==="demo"&&<Row icon="wallet" title={sample?t("Use device-only ledger","डिवाइस पर निजी खाता खोलें"):t("View sample data","नमूना डेटा देखें")} onClick={()=>switchView(!sample)}/>}</>}
        </Group>
      </>}
      {selected==="automation"&&<><Group title={t("Payments and reminders","भुगतान और रिमाइंडर")}>
        <Row icon="calendar" title={t("Recurring payments","नियमित भुगतान")} description={t("Manage bills and trials.","बिल और ट्रायल प्रबंधित करें।")} href="#recurring"/>
        <Row icon="inbox" title={t("Review queue","समीक्षा सूची")} description={t("Open reminders and budget proposals.","रिमाइंडर और बजट प्रस्ताव देखें।")} href="#inbox"/>
      </Group><Group title={t("Organize entries","एंट्री व्यवस्थित करें")}>
        <Row icon="adjust" title={t("Categories","श्रेणियाँ")} href="#categories"/><Row icon="wallet" title={t("Merchants","व्यापारी")} href="#merchants"/>
      </Group></>}
      {selected==="privacy"&&<><Group title={t("Sarvam access","Sarvam एक्सेस")}>
        <Row icon="spark" title={t("Configure Sarvam","Sarvam सेट करें")} description={t("Keys and access codes stay in this browser tab.","कुंजी और कोड इस टैब के लिए हैं।")} value={aiMode} onClick={openAccess}/>
      </Group><Group title={t("Privacy","गोपनीयता")}>
        <Row icon="user" title={t("Personal entries","निजी एंट्री")} description={profile?t("Your account stores your private ledger. Groups see only bills shared with them.","समूह केवल उनसे साझा किए गए बिल देखते हैं।"):t("This workspace stores its ledger in this browser.","यह खाता इस ब्राउज़र में रहता है।")}/>
        <Row icon="mic" title={t("Live AI requests","लाइव AI अनुरोध")} description={t("Sarvam processes the voice, documents or ledger context used by the live feature you choose.","Sarvam चुनी गई लाइव सुविधा के लिए आवाज़, दस्तावेज़ या खाते की जानकारी संसाधित करता है।")}/>
      </Group></>}
      {selected==="data"&&<Group title={t("Import and export","आयात और निर्यात")}>
        <Row icon="upload" title={t("Sync to Keep Notes","Keep Notes में सिंक")} description={t("Share or copy a formatted budget and bills note to Google Keep.","बजट और बिल का नोट Google Keep में भेजें या कॉपी करें।")} href="#keep-sync"/>
        <Row icon="plus" title={t("Import data","डेटा आयात करें")} description={t("Review CSV rows before importing them.","आयात से पहले CSV पंक्तियाँ जाँचें।")} href="#import"/>
        <Row icon="wallet" title={t("Export as CSV","CSV निर्यात करें")} description={t("Download all income and expense rows for a spreadsheet.","स्प्रेडशीट के लिए सभी आय और खर्च डाउनलोड करें।")} onClick={()=>exportActivity([...data.state.entries,...data.overview.income.map(row=>({...row,income:true}))])}/>
        <Row icon="wallet" title={t("Export as JSON","JSON निर्यात करें")} description={t("Save a copy of this workspace, including notes and saved attachments.","नोट और सहेजी गई फ़ाइलों सहित कार्यक्षेत्र की कॉपी रखें।")} onClick={()=>exportWorkspace(data)}/>
      </Group>}
      {selected==="help"&&<><Group title={t("Help","सहायता")}>
        <Row icon="adjust" title={t("Keyboard shortcuts","कीबोर्ड शॉर्टकट")} onClick={openShortcuts}/>
        <Row icon="mic" title={t("Voice entry","आवाज़ से एंट्री")} href="#voice"/>
      </Group><Group title={t("About","परिचय")}>
        <Row icon="chat" title={t("Project documentation","प्रोजेक्ट दस्तावेज़")} href="https://github.com/oyelurker/BachatCopilot#readme"/>
        <Row icon="user" title={t("Workspace privacy","कार्यक्षेत्र गोपनीयता")} href="#settings?section=privacy"/>
      </Group></>}
    </div></div></div>;
}