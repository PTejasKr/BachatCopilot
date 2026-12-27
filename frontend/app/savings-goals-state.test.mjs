import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { recordSavingsCase, savingsSummary } from "./savings-history-state.mjs";
import { changeSavingsGoals, removeMissingContributions, savingsGoalView } from "./savings-goals-state.mjs";

const fixtures = new URL("../../fixtures/phase1-validation/", import.meta.url);
const originals = JSON.parse(readFileSync(new URL("expected.json", fixtures)));
const revisions = JSON.parse(readFileSync(new URL("revised-expected.json", fixtures)));
const cases = Object.keys(originals).map(id => {
  const original = originals[id].total_paise;
  const revised = revisions[id].total_paise;
  return {
    id,
    original: { scan_id: id + "-before", fingerprint: id + "-estimate", total_paise: original },
    revised: { scan_id: id + "-after", fingerprint: id + "-invoice", total_paise: revised },
    payment: { source: "sms", amount_paise: revised },
    delta_paise: revised - original,
  };
});
const records = cases.reduce(recordSavingsCase, []);
const [scooter, ac, retail] = cases;
const main = { id: "main", name: "Rainy day", target_paise: 100000, target_date: null };
const spare = { id: "spare", name: "Repairs", target_paise: 20000, target_date: null };
const create = (state, goal) => changeSavingsGoals(state, records, { type: "create", goal });
const assign = (state, row, goalId = "main", history = records) =>
  changeSavingsGoals(state, history, { type: "assign", caseId: row.id, goalId });

test("fixture reductions are available until confirmed; an invoice increase stays in history", () => {
  let state = create(undefined, main);
  const before = savingsGoalView(state, records);
  assert.equal(before.goals[0].progress, 0);
  assert.deepEqual(before.available.map(row => row.id).sort(), [ac.id, scooter.id].sort());
  assert.strictEqual(assign(state, retail), state);
  state = assign(assign(state, scooter), ac);
  const view = savingsGoalView(state, records);
  assert.equal(view.goals[0].progress, 50700);
  assert.equal(view.goals[0].remaining, 49300);
  assert.equal(view.available.length, 0);
  assert.equal(savingsSummary(records).net, 49520);
});

test("retries, repeated historical documents and competing goals cannot reuse a contribution", () => {
  let state = create(create(undefined, main), spare);
  state = assign(state, scooter);
  assert.strictEqual(assign(state, scooter), state);
  assert.strictEqual(assign(state, scooter, "spare"), state);

  const rescan = { ...scooter, id: "other-payment", revised: { ...scooter.revised, scan_id: "new-scan" } };
  const repeatedHistory = [rescan, scooter, ...records];
  assert.strictEqual(assign(state, rescan, "spare", repeatedHistory), state);
  const view = savingsGoalView(JSON.parse(JSON.stringify(state)), repeatedHistory);
  assert.equal(view.goals[0].progress, 35700);
  assert.equal(view.goals[1].progress, 0);
});

test("unconfirmed, mismatched and inconsistent payment records cannot contribute", () => {
  const invalid = [
    { ...scooter, payment: null },
    { ...ac, payment: { ...ac.payment, amount_paise: ac.payment.amount_paise - 1 } },
    { ...retail, delta_paise: -1180 },
    { ...scooter, payment: { ...scooter.payment, source: "manual" } },
  ];
  const state = create(undefined, main);
  assert.deepEqual(savingsGoalView(state, invalid).available, []);
  for (const row of invalid) assert.strictEqual(assign(state, row, "main", invalid), state);
});

test("undo and history removal release links without changing the target", () => {
  let state = create(create(undefined, main), spare);
  state = assign(assign(state, scooter), ac);
  assert.strictEqual(changeSavingsGoals(state, records, { type: "undo", caseId: scooter.id, goalId: "spare" }), state);
  state = changeSavingsGoals(state, records, { type: "undo", caseId: scooter.id, goalId: "main" });
  state = assign(state, scooter, "spare");
  assert.equal(savingsGoalView(state, records).goals[1].remaining, 0);
  const reducedHistory = records.filter(row => row.id !== ac.id);
  state = removeMissingContributions(state, reducedHistory);
  assert.deepEqual(savingsGoalView(state, reducedHistory).goals.map(goal => goal.progress), [0, 35700]);
  assert.equal(savingsGoalView(state, records).goals[0].remaining, 100000);
  assert.ok(savingsGoalView(state, records).available.some(row => row.id === ac.id));
  state = changeSavingsGoals(state, records, { type: "remove", goalId: "spare" });
  assert.ok(savingsGoalView(state, records).available.some(row => row.id === scooter.id));
});
