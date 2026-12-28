"use client";
import {useState} from "react";
import {Split} from "./forms";
import {Icon,money} from "./ui";

function invite(group){
  const bytes=new TextEncoder().encode(JSON.stringify([group.id,group.name,group.members]));
  return "BC1."+btoa(Array.from(bytes,byte=>String.fromCharCode(byte)).join(""));
}
function readInvite(code){
  if(!code.startsWith("BC1.")||code.length>16000) return null;
  try{
    const [id,name,members]=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.slice(4)),c=>c.charCodeAt(0))));
    if(!/^[a-f0-9-]{36}$/i.test(id)||typeof name!=="string"||!name.trim()||name.length>60||!Array.isArray(members)||members.length<2||members.length>50||
      members.some(member=>typeof member!=="string"||!member.trim()||member.length>60)||new Set(members.map(member=>member.toLowerCase())).size!==members.length)return null;
    return {id,name,members};
  }catch{return null;}
}
export default function SharingGroups({groups,saveGroups,entries,splits,updateSplits,t,locale,mode}){
  const [selected,setSelected]=useState(""),[form,setForm]=useState(""),[error,setError]=useState("");
  const group=groups.find(row=>row.id===selected);
  const standalone=selected==="standalone";
  const subset=splits.filter(row=>standalone?!row.groupId:row.groupId===selected);
  const due=rows=>rows.reduce((sum,row)=>sum+row.shares.reduce((total,share)=>total+(share.settledAt?0:share.amount_paise),0),0);
  function showForm(name){setError("");setForm(name);}
  async function submit(event){
    event.preventDefault();const fields=new FormData(event.currentTarget);
    try{
      let next;
      if(form==="join"){
        next=readInvite(fields.get("code").trim());
        if(!next)throw Error(t("Check the group code and try again.","समूह कोड जाँचें और फिर कोशिश करें।"));
      }else{
        const name=fields.get("name").trim(),members=fields.get("members").split(/[\n,]/).map(x=>x.trim()).filter(Boolean);
        next=readInvite(invite({id:crypto.randomUUID(),name,members}));
        if(!next)throw Error(t("Enter a group name and 2–50 different member names, up to 60 characters each.","समूह का नाम और 2–50 अलग सदस्य नाम दें, प्रत्येक 60 अक्षरों तक।"));
      }
      await saveGroups(items=>items.some(row=>row.id===next.id)?items:[...items,next]);
      setSelected(next.id);setForm("");setError("");
    }catch(err){setError(err.message);}
  }
  if(group||standalone)return <div className="phase-stack"><header className="workspace-heading"><div><button onClick={()=>{setSelected("");showForm("");}}>← {t("All groups","सभी समूह")}</button><h1>{group?.name||t("Personal splits","निजी बँटवारे")}</h1><small>{group?.members.join(" · ")}</small></div>
    {group&&<button aria-expanded={form==="invite"} onClick={()=>showForm(form==="invite"?"":"invite")}>{t("Group code","समूह कोड")}</button>}</header>
    {form==="invite"&&group&&<section className="card"><label>{t("Invite code · includes group and member names","आमंत्रण कोड · समूह और सदस्य नाम शामिल हैं")}<textarea readOnly value={invite(group)} onFocus={e=>e.target.select()}/></label><p>{t("A code opens the roster in another browser. Payment records stay in this browser.","कोड दूसरे ब्राउज़र में सदस्य सूची खोलता है। भुगतान रिकॉर्ड इसी ब्राउज़र में रहते हैं।")}</p></section>}
    <Split key={selected} groupId={group?.id} entries={entries.filter(row=>!splits.some(s=>s.expenseId===row.id&&!subset.includes(s)))} splits={subset} updateSplits={updateSplits} initialDraft={{members:group?.members,tracked:subset.length>0}} t={t} locale={locale} mode={mode}/></div>;
  return <div className="phase-stack"><header className="workspace-heading"><h1>{t("Sharing","साझा खर्च")}</h1><div className="actions"><button onClick={()=>showForm("join")}>{t("Join with code","कोड से जुड़ें")}</button><button className="primary" onClick={()=>showForm("new")}><Icon name="plus"/>{t("New group","नया समूह")}</button></div></header>
    {(form==="join"||form==="new")&&<form key={form} className="card group-form" onSubmit={submit}>{form==="join"?<label>{t("Group code","समूह कोड")}<textarea name="code" required maxLength={16000}/></label>:<><label>{t("Group name","समूह का नाम")}<input name="name" maxLength={60} required/></label><label>{t("Members, separated by commas","सदस्य, अल्पविराम से अलग करें")}<textarea name="members" required/></label></>}
      <div className="actions"><button className="primary">{form==="join"?t("Open group","समूह खोलें"):t("Create group","समूह बनाएँ")}</button><button type="button" onClick={()=>showForm("")}>{t("Cancel","रद्द करें")}</button></div>{error&&<p role="alert">{error}</p>}</form>}
    <div className="sharing-grid"><section className="card"><h2>{t("Your groups","आपके समूह")}</h2>{!groups.length&&<p>{t("Create a group for a household, trip or shared bill.","घर, यात्रा या साझा बिल के लिए समूह बनाएँ।")}</p>}
      {groups.map(group=>{const balance=due(splits.filter(row=>row.groupId===group.id));return <button className="group-row" key={group.id} onClick={()=>setSelected(group.id)}><Icon name="split"/><span><strong>{group.name}</strong><small>{group.members.length} {t("members","सदस्य")}</small></span><b>{balance?money(balance)+" "+t("owed","बाकी"):t("Settled","चुकता")}</b><Icon name="arrow"/></button>})}
      <button className="group-row" onClick={()=>setSelected("standalone")}><Icon name="wallet"/><span>{t("Personal splits","निजी बँटवारे")}<small>{t("Individual bills and earlier splits","व्यक्तिगत बिल और पुराने बँटवारे")}</small></span><Icon name="arrow"/></button></section>
      <aside className="card"><h2>{t("Group balances","समूह शेष")}</h2><p>{t("Track who owes you, send UPI reminders and mark a share settled. Group codes share member names. Each browser keeps its own balances.","बाकी हिस्से देखें, UPI रिमाइंडर भेजें और भुगतान दर्ज करें। समूह कोड में सदस्य नाम होते हैं। हर ब्राउज़र अपना शेष रखता है।")}</p></aside></div></div>;
}