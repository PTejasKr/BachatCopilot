import assert from "node:assert/strict";
import test from "node:test";
import {billTransition,homeFigures} from "./home-state.mjs";

test("computes same-day usual across short months and excludes settlement income",()=>{
  const expenses=[
    {date:"2026-05-30",amount_paise:40},
    {date:"2026-04-30",amount_paise:12},
    {date:"2026-03-31",amount_paise:100},
    {date:"2026-03-30",amount_paise:24},
    {date:"2026-02-28",amount_paise:36},
  ];
  const income=[{date:"2026-05-30",amount_paise:150},{date:"2026-05-30",amount_paise:7,settlement:true}];
  assert.deepEqual(homeFigures(expenses,income,"2026-05-30",31),
    {todaySpent:40,todayCount:2,income:150,usual:24,daysIncludingToday:2});
  assert.equal(homeFigures(expenses.slice(0,-1),income,"2026-05-30",31).usual,null);
});

test("paying twice posts one entry, and undo leaves unrelated payments intact",()=>{
  const bills=[{id:"electricity",amount_paise:150,name:"Electricity"}];
  const entries=[{id:"prior",amount_paise:150,date:"2026-05-29"}];
  const paid=billTransition(bills,entries,"electricity","pay","2026-05-30");
  assert.equal(paid.entries.length,2);
  assert.deepEqual(billTransition(paid.bills,paid.entries,"electricity","pay","2026-05-30"),paid);
  assert.deepEqual(billTransition(paid.bills,paid.entries,"electricity","undo","2026-05-30").entries,entries);
  const linked=billTransition(bills,entries,"electricity","link","2026-05-30","prior");
  assert.equal(linked.entries,entries);
  assert.deepEqual(billTransition(linked.bills,linked.entries,"electricity","undo","2026-05-30").entries,entries);
});

test("acknowledging or undoing a trial never creates a payment",()=>{
  const bills=[{id:"trial",amount_paise:150,name:"Trial",kind:"trial"}];
  const acknowledged=billTransition(bills,[],"trial","acknowledge","2026-05-30");
  assert.equal(acknowledged.bills[0].resolution,"acknowledge");
  assert.deepEqual(acknowledged.entries,[]);
  assert.equal(billTransition(acknowledged.bills,[],"trial","undo","2026-05-30").bills[0].resolution,null);
});
