"use client";

import {useState} from "react";
import {categories,localDay,money} from "./ui";
import styles from "./sample-preview.module.css";

const columns=["Date","Type","Merchant or source","Category","Amount (INR)","Note"];

function csvRecords(text) {
  const records=[];
  let row=[], field="", quoted=false, closed=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){
      if(c!=='"') field+=c;
      else if(text[i+1]==='"'){field+=c;i++;}
      else {quoted=false;closed=true;}
    }else if(c===","){row.push(field);field="";closed=false;}
    else if(c==="\n"||c==="\r"){
      if(c==="\r"&&text[i+1]==="\n") i++;
      row.push(field);
      if(row.some(value=>value.trim())) records.push(row);
      row=[];field="";closed=false;
    }else if(c==='"'&&!field&&!closed) quoted=true;
    else if(closed||c==='"') throw Error("CSV");
    else field+=c;
  }
  if(quoted) throw Error("CSV");
  row.push(field);
  if(row.some(value=>value.trim())) records.push(row);
  return records;
}

function keyFor(row,kind){
  return JSON.stringify([row.date,kind,(row.merchant||row.name||"").trim().toLowerCase(),row.amount_paise]);
}

export default function LedgerImport({expenses,income,save,t}){
  const [rows,setRows]=useState([]);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [sample,setSample]=useState(false);
  const [sampleDay]=useState(localDay);
  const examples=[
    [sampleDay,"expense","Sample Cafe","Food","125.50","Coffee"],
    [sampleDay,"expense","Sample Metro","Travel","40.00","Morning ride"],
    [sampleDay,"income","Sample Studio","","1200.00","Freelance work"],
  ];
  const csv=[columns,...examples].map(line=>line.join(",")).join("\r\n");
  async function read(file,isSample=false){
    setSample(isSample);
    setRows([]);setError("");setMessage("");
    if(!file) return;
    setBusy(true);
    try{
      if(file.size>2_000_000) throw Error(t("Choose a CSV under 2 MB.","2 MB से छोटी CSV चुनें।"));
      let records;
      try{records=csvRecords((await file.text()).replace(/^\uFEFF/,""));}catch{throw Error(t("Check the quotes and commas in this CSV.","CSV में उद्धरण और अल्पविराम जाँचें।"));}
      const headers=records.shift()?.map(cell=>cell.trim().toLowerCase())||[];
      const positions=columns.map(column=>headers.indexOf(column.toLowerCase()));
      if(positions.includes(-1)||new Set(headers).size!==headers.length) throw Error(t("Use the column headings listed below.","नीचे दिए कॉलम नाम इस्तेमाल करें।"));
      if(!records.length||records.length>500) throw Error(t("Choose a CSV with 1–500 entries.","1–500 एंट्री वाली CSV चुनें।"));
      const seen=new Set([...expenses.map(row=>keyFor(row,"expense")),...income.map(row=>keyFor(row,"income"))]);
      const today=localDay();
      setRows(records.map((record,index)=>{
        const [date,type,merchant,category,amount,note]=positions.map(index=>(record[index]||"").trim());
        const kind=type.toLowerCase(), amount_paise=Math.round(Number(amount)*100);
        const day=new Date(date+"T12:00:00Z");
        const valid=record.length===headers.length&&/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(day.valueOf())&&day.toISOString().startsWith(date+"T")&&date<=today
          &&["expense","income"].includes(kind)&&merchant.length>0&&merchant.length<=100&&(kind==="income"||categories.includes(category))
          &&/^\d+(\.\d{1,2})?$/.test(amount)&&amount_paise>0&&amount_paise<=1e12;
        const entry={id:crypto.randomUUID(),date,kind,merchant,category,amount_paise,note,source:"csv"};
        const key=keyFor(entry,kind);
        const duplicate=valid&&seen.has(key);
        if(valid) seen.add(key);
        return {index,entry,valid,duplicate,selected:valid&&!duplicate};
      }));
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  const selected=rows.filter(row=>row.selected);
  async function confirm(){
    setBusy(true);setError("");
    try{
      await save(selected.map(row=>row.entry));
      setMessage(t(`Saved ${selected.length} entries.`,`${selected.length} एंट्री सहेजी गईं।`));setRows([]);setSample(false);
    }catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return <section className="card ledger-import">
    <h2>{t("Import a CSV","CSV आयात करें")}</h2>
    <p>{t("Choose an Activity export or a CSV with these headings.","लेनदेन निर्यात या इन कॉलम नामों वाली CSV चुनें।")}</p>
    <small>{columns.join(" · ")}</small>
    <label className="import-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)read(e.dataTransfer.files[0]);}}>{t("Drop a CSV here or choose a file","CSV यहाँ छोड़ें या फ़ाइल चुनें")}<input type="file" accept=".csv,text/csv" disabled={busy} onChange={event=>{const file=event.target.files[0];event.target.value="";read(file);}}/></label>
    {!rows.length&&<details className={styles.sheet}>
      <summary>{t("Preview a sample CSV","नमूना CSV देखें")}</summary>
      {examples.map(([date,kind,name,category,amount,note])=><div className={styles.row} key={name}>
        <span>{name}<small>{date} · {kind} {category&&"· "+category} · {note}</small></span>
        <b>{kind==="income"?"+":"−"}{money(Math.round(Number(amount)*100))}</b>
      </div>)}
      <div className={styles.tools}>
        <a href={"data:text/csv;charset=utf-8,"+encodeURIComponent(csv)} download="bachatcopilot-sample.csv">{t("Download CSV","CSV डाउनलोड करें")}</a>
        <button type="button" disabled={busy} onClick={()=>read(new File([csv],"bachatcopilot-sample.csv",{type:"text/csv"}),true)}>{t("Review sample entries","नमूना एंट्री जाँचें")}</button>
      </div>
    </details>}
    {rows.length>0&&<><h3>{t("Review entries","एंट्री जाँचें")}</h3>
      {sample&&<p>{t("These are sample entries. Saving will add them to your ledger.","ये नमूना एंट्री हैं। सहेजने पर ये आपके खाते में जुड़ेंगी।")}</p>}
      <ul>{rows.map(({index,entry,valid,duplicate,selected})=><li key={entry.id}><label><input type="checkbox" disabled={busy||!valid} checked={selected} onChange={event=>setRows(current=>current.map(row=>row.index===index?{...row,selected:event.target.checked}:row))}/>
        <span><strong>{entry.merchant||t("Missing name","नाम गायब")}</strong><small>{entry.date} · {entry.kind} · {entry.category}</small>
        {entry.note&&<small>{entry.note}</small>}{!valid?<small>{t("Invalid row. Check the file and upload it again.","गलत पंक्ति। फ़ाइल सुधारकर फिर अपलोड करें।")}</small>:duplicate&&<small>{t("Possible duplicate","संभावित दोहराव")}</small>}</span>
        {valid&&<b>{money(entry.amount_paise)}</b>}</label></li>)}</ul>
      <div className="actions"><button disabled={busy} onClick={()=>setRows([])}>{t("Cancel","रद्द करें")}</button><button className="primary" disabled={busy||!selected.length} onClick={confirm}>{t(`Save selected (${selected.length})`,`चुनी हुई सहेजें (${selected.length})`)}</button></div></>}
    {message&&<p role="status">{message} <a href="#activity">{t("Open Activity","लेनदेन खोलें")}</a></p>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
