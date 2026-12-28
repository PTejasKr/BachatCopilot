import {decimal} from "./ui";

export function exportActivity(rows) {
  function quote(value) {
    const text=String(value??"");
    return '"' + (/^\s*[=+@-]|^[\t\r\n]/.test(text)?"'":"")+text.replaceAll('"','""')+'"';
  }
  const csv=[["Date","Type","Merchant or source","Category","Amount (INR)","Note"],
    ...rows.map(row=>[row.date,row.income?"Income":"Expense",row.merchant||row.name,row.category,decimal(row.amount_paise),row.note])]
    .map(row=>row.map(quote).join(",")).join("\r\n");
  download("bachatcopilot-activity.csv",new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
}
export function exportWorkspace(data) {
  download("bachatcopilot-workspace.json",new Blob([JSON.stringify({format:"bachatcopilot-workspace",version:1,workspace:data},null,2)],{type:"application/json"}));
}
function download(name,blob) {
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url;
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
