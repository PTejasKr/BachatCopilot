import {categories} from "./ui";

const details=[
  ["Groceries","Dining out","Coffee & snacks"],
  ["Public transport","Fuel","Taxi","Rail & flights"],
  ["Electricity","Mobile","Internet","Subscriptions"],
  ["Repairs","Household","Car maintenance"],
  ["Monthly rent","Housing fees"],
  ["Clothing","Electronics","Gifts"],
  ["Family support","Bank charges"],
];
export const initialCatalog=[
  ...categories.flatMap((name,index)=>[name,...details[index]].map((label,i)=>({
    id:i?name+"/"+label:name,label,parent:name,kind:"expense",root:i===0,
  }))),
  ...["Salary","Freelance","Interest","Repayment","Other income"].map(label=>({id:"income/"+label,label,parent:"Transfers",kind:"income",root:true})),
];

export function availableCategories(catalog,kind){
  const hidden=new Set(catalog.filter(row=>row.root&&row.hidden).map(row=>row.id));
  return catalog.filter(row=>row.kind===kind&&!row.hidden&&(kind==="income"||!hidden.has(row.parent)));
}
export function categoryOf(row,income){
  return row.catalogId||(income?"income/Other income":row.category);
}