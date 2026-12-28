export function homeFigures(expenses,income,today,daysInMonth) {
  const day=Number(today.slice(8));
  const month=today.slice(0,7);
  const spentOnDay=expenses.filter(row=>row.date===today);
  const received=income.filter(row=>row.date.startsWith(month)&&row.date<=today&&!row.settlement);
  const [year,number]=month.split("-").map(Number);
  const previous=Array.from({length:3},(_,index)=>{
    const first=new Date(Date.UTC(year,number-2-index,1));
    const end=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
    const key=first.toISOString().slice(0,7);
    const rows=expenses.filter(row=>row.date.startsWith(key));
    if(!rows.length) return null;
    return rows.filter(row=>Number(row.date.slice(8))<=Math.min(end,day)).reduce((sum,row)=>sum+row.amount_paise,0);
  });
  return {
    todaySpent:spentOnDay.reduce((sum,row)=>sum+row.amount_paise,0),
    todayCount:spentOnDay.length+received.filter(row=>row.date===today).length,
    income:received.reduce((sum,row)=>sum+row.amount_paise,0),
    usual:previous.includes(null)?null:Math.round(previous.reduce((sum,amount)=>sum+amount,0)/3),
    daysIncludingToday:daysInMonth-day+1,
  };
}

export function personalSpending(state,summary,splits) {
  const linked=new Map(splits.filter(split=>split.expenseId).map(split=>[split.expenseId,split]));
  const entries=state.entries.map(row=>{
    const split=linked.get(row.id);
    if(!split||split.total_paise!==row.amount_paise||!Number.isSafeInteger(split.personal_paise)||
      split.personal_paise<0||split.personal_paise>row.amount_paise) return row;
    return {...row,gross_paise:row.amount_paise,amount_paise:split.personal_paise};
  });
  const days=Array(summary.day+1).fill(0);
  const categories=new Map();
  for(const row of entries) {
    const day=Number(row.date.slice(8));
    if(!row.date.startsWith(summary.month)||day>summary.day) continue;
    days[day]+=row.amount_paise;
    categories.set(row.category,(categories.get(row.category)||0)+row.amount_paise);
  }
  for(let day=1;day<days.length;day++) days[day]+=days[day-1];
  const spent=days.at(-1);
  return {state:{...state,entries},summary:{...summary,spent,daily:days,left:summary.budget-spent,
    pace:Math.floor(summary.budget*summary.day/summary.days)-spent,
    pace_percent:summary.budget?Math.floor(spent*100*summary.days/(summary.budget*summary.day)):null,
    categories:summary.categories.map(row=>{
      const amount=categories.get(row.name)||0;
      return {...row,spent:amount,remaining_paise:row.budget-amount,percent:row.budget?Math.floor(amount*100/row.budget):amount?100:0};
    })}};
}

export function billTransition(bills,entries,id,action,day,entryId) {
  const bill=bills.find(row=>row.id===id);
  if(!bill) throw new Error("This bill is unavailable.");
  if(action==="undo") {
    const restored=bills.map(row=>row.id===id?{...row,paid:false,resolution:null,paymentEntryId:null}:row);
    return {bills:restored,entries:entries.filter(row=>row.billOccurrenceId!==id)};
  }
  if(bill.paid||bill.resolution) return {bills,entries};
  if(action==="link") {
    const match=entries.find(row=>row.id===entryId);
    if(!match||match.amount_paise!==bill.amount_paise||match.date>day||bills.some(row=>row.paymentEntryId===entryId)) {
      throw new Error("Choose an unlinked payment for the exact bill amount.");
    }
  }
  if(!["link","pay","skip","acknowledge","cancelled"].includes(action)) throw new Error("Unknown bill action.");
  if(["acknowledge","cancelled"].includes(action)&&bill.kind!=="trial") throw new Error("This bill is not a trial.");
  const paid=action==="link"||action==="pay";
  const paymentEntryId=action==="link"?entryId:action==="pay"?"bill-payment:"+id:null;
  const updated=bills.map(row=>row.id===id?{...row,paid,resolution:action,paymentEntryId}:row);
  const nextEntries=action==="pay"?[...entries,{id:paymentEntryId,billOccurrenceId:id,merchant:bill.name,category:"Bills",date:day,amount_paise:bill.amount_paise}]:entries;
  return {bills:updated,entries:nextEntries};
}
