"use client";
import {useState} from "react";
import {categories,categoryIcons,colors,Icon,money} from "./ui";
import {availableCategories,categoryOf} from "./workspace-catalog";

export default function CategoryManager({catalog,expenses,income,save,t}){
  const [kind,setKind]=useState("expense"),[query,setQuery]=useState("");
  const [adding,setAdding]=useState(false),[reorder,setReorder]=useState(false),[error,setError]=useState("");
  const roots=catalog.filter(row=>row.kind===kind&&row.root);
  const records=kind==="income"?income:expenses;
  const needle=query.trim().toLocaleLowerCase();
  const matches=row=>row.label.toLocaleLowerCase().includes(needle);
  async function change(update){
    try{await save(update);setError("");return true;}catch(err){setError(err.message);return false;}
  }
  async function add(event){
    event.preventDefault();
    const fields=new FormData(event.currentTarget);
    const label=fields.get("label").trim(),parent=fields.get("parent")||"Transfers";
    if(!label)return;
    const ok=await change(items=>{
      if(items.some(row=>row.kind===kind&&row.label.toLocaleLowerCase()===label.toLocaleLowerCase())) throw Error(t("A category with that name already exists.","यह नाम पहले से मौजूद है।"));
      return [...items,{id:crypto.randomUUID(),label,parent,kind,root:kind==="income",custom:true}];
    });
    if(ok){setAdding(false);setQuery(label);setReorder(false);}
  }
  function toggle(id){
    change(items=>{
      const next=items.map(row=>row.id===id?{...row,hidden:!row.hidden}:row);
      if(!availableCategories(next,kind).length) throw Error(t("Keep at least one category available for new entries.","नई एंट्री के लिए एक श्रेणी उपलब्ध रखें।"));
      return next;
    });
  }
  function move(id,offset){
    change(items=>{
      const peers=items.filter(row=>row.root&&row.kind===kind);
      const peer=peers[peers.findIndex(row=>row.id===id)+offset];
      if(!peer)return items;
      const next=[...items],a=items.findIndex(row=>row.id===id),b=items.indexOf(peer);
      [next[a],next[b]]=[next[b],next[a]];return next;
    });
  }
  function visibility(row){
    return <button className="catalog-switch" type="button" role="switch" aria-checked={!row.hidden} aria-label={t("Offer in new entries","नई एंट्री में दिखाएँ")+" · "+row.label} onClick={()=>toggle(row.id)}><i/></button>;
  }
  const groups=roots.map(root=>({root,children:catalog.filter(row=>!row.root&&row.parent===root.id)})).filter(({root,children})=>matches(root)||children.some(matches));
  return <div className="phase-stack"><header className="workspace-heading"><div><h1>{t("Categories","श्रेणियाँ")}</h1><small>{catalog.filter(row=>row.kind===kind).length} {kind==="income"?t("income categories","आय श्रेणियाँ"):t("spending categories","खर्च श्रेणियाँ")}</small></div><button className="primary" aria-expanded={adding} onClick={()=>setAdding(!adding)}><Icon name="plus"/>{t("Add category","श्रेणी जोड़ें")}</button></header>
    <div className="management-controls"><div className="segments">{[["expense",t("Spending","खर्च")],["income",t("Income","आय")]].map(([id,label])=><button key={id} aria-pressed={kind===id} onClick={()=>{setKind(id);setAdding(false);setQuery("");setError("");}}>{label}</button>)}</div>
    <button aria-pressed={reorder} onClick={()=>setReorder(!reorder)}>{reorder?t("Finish reordering","क्रम पूरा करें"):t("Reorder","क्रम बदलें")}</button><input type="search" aria-label={t("Search categories","श्रेणियाँ खोजें")} placeholder={t("Search categories…","श्रेणियाँ खोजें…")} value={query} onChange={e=>setQuery(e.target.value)}/></div>
    {adding&&<form className="card management-controls" onSubmit={add}><label>{t("Category name","श्रेणी का नाम")}<input required maxLength={60} name="label" autoFocus/></label>{kind==="expense"&&<label>{t("Budget category","बजट श्रेणी")}<select name="parent">{roots.filter(row=>!row.hidden).map(row=><option key={row.id}>{row.label}</option>)}</select></label>}<button className="primary">{t("Save category","श्रेणी सहेजें")}</button><button type="button" onClick={()=>setAdding(false)}>{t("Cancel","रद्द करें")}</button></form>}
    <small>{t("Switch off a category to hide it from new entries. Its history stays available.","नई एंट्री से छिपाने के लिए श्रेणी बंद करें। पुराना रिकॉर्ड उपलब्ध रहेगा।")}</small>
    {error&&<p role="alert">{error}</p>}
    <div className="catalog-grid">{groups.map(({root,children})=>{
      const ids=new Set([root.id,...children.map(row=>row.id)]);
      const entries=records.filter(row=>ids.has(categoryOf(row,kind==="income")));
      const index=categories.indexOf(root.parent);
      return <section className="card catalog-group" key={root.id}><div className="catalog-row">
        <span className="catalog-icon" style={{"--tint":colors[index]||"#e9dbbc"}}><Icon name={categoryIcons[index]||"wallet"}/></span>
        <div><h2>{root.label}</h2><small>
          {children.length>0&&children.length+" "+t(children.length===1?"subcategory":"subcategories","उपश्रेणियाँ")+" · "}
          {entries.length} {t(entries.length===1?"entry":"entries","एंट्री")}
        </small></div>{visibility(root)}</div>
      {reorder&&<div className="actions">{[-1,1].map(offset=><button key={offset} disabled={!roots[roots.indexOf(root)+offset]} onClick={()=>move(root.id,offset)}>{offset<0?t("Move earlier","पहले करें"):t("Move later","बाद में करें")}</button>)}</div>}
      <details key={needle?"search":"browse"} open={needle?true:undefined}><summary>{t("Details","विवरण")} · {money(entries.reduce((sum,row)=>sum+row.amount_paise,0))}</summary>
      {children.filter(row=>matches(root)||matches(row)).map(child=><div className="catalog-row" key={child.id}><a href={"#activity?"+new URLSearchParams({catalog:child.id})}>{child.label}</a>{visibility(child)}</div>)}
      <a href={"#activity?"+new URLSearchParams({catalog:root.id})}>{t("View entries","एंट्री देखें")}</a></details></section>;
    })}</div>{!groups.length&&<p role="status">{t("No matching categories.","कोई श्रेणी नहीं मिली।")}</p>}</div>;
}
