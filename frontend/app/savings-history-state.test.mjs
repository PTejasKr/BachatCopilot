import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { recordSavingsCase, savingsSummary } from "./savings-history-state.mjs";

const fixtures = new URL("../../fixtures/phase1-validation/", import.meta.url);
const originals = JSON.parse(readFileSync(new URL("expected.json", fixtures)));
const revisions = JSON.parse(readFileSync(new URL("revised-expected.json", fixtures)));
const cases = Object.keys(originals).map((name, i) => ({
  id: "payment-" + i,
  original: { scan_id: "old-" + i, fingerprint: "original-" + i },
  revised: { scan_id: "new-" + i, fingerprint: "revised-" + i },
  payment: { amount_paise: revisions[name].total_paise },
  delta_paise: revisions[name].total_paise - originals[name].total_paise,
}));

test("three invoice cases count each signed difference once, without adding payments", () => {
  const records = cases.reduce(recordSavingsCase, []);
  assert.deepEqual(savingsSummary(records), { reductions: 50700, increases: 1180, net: 49520 });
  assert.strictEqual(recordSavingsCase(records, cases[0]), records);
  const rescanned = { ...cases[0], original: cases[1].original, revised: cases[1].revised };
  assert.strictEqual(recordSavingsCase(records, rescanned), records);
  assert.equal(JSON.parse(JSON.stringify(records)).length, 3);
});

test("re-uploading either document with a new scan or payment cannot add the case twice", () => {
  const first = cases[0];
  const records = recordSavingsCase([], first);
  const sameInvoice = { ...cases[1], revised: { ...first.revised, scan_id: "new-copy" } };
  const sameEstimate = { ...cases[2], original: { ...first.original, scan_id: "old-copy" } };
  assert.strictEqual(recordSavingsCase(records, sameInvoice), records);
  assert.strictEqual(recordSavingsCase(records, sameEstimate), records);
  assert.strictEqual(recordSavingsCase(records, { ...cases[2], original: first.revised }), records);
});
