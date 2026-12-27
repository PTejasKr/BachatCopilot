import assert from "node:assert/strict";
import test from "node:test";
import { compareOffers, purchaseLink } from "./buy-smart-state.mjs";
import { priceInPaise } from "./money-state.mjs";

const target = { model: "EP-T2510NBNGIN", variant: "Black, adapter only", condition: "new", location: "Mumbai" };
const offer = { ...target, stock: "confirmed", price: "749.25", delivery: "40.80" };

test("uses exact paise and ranks confirmed totals, keeping ties", () => {
  assert.equal(priceInPaise("1,24,999.09"), 12499909);
  assert.equal(priceInPaise("0", true), 0);
  assert.equal(priceInPaise("6.999"), null);
  assert.equal(priceInPaise("-100"), null);
  const result = compareOffers(target, [offer, { ...offer, price: "789.99", delivery: "0" }]);
  assert.equal(result.best, 78999);
  assert.deepEqual(result.eligible.map(row => row.total), [78999, 79005]);
  assert.equal(compareOffers(target, [offer, { ...offer }]).best, 79005);
});

test("filters wrong model, bundle, condition, stock and delivery area", () => {
  const { rows, best } = compareOffers(target, [
    { ...offer, model: "EP-T2510NWNGIN" }, { ...offer, variant: "Black, with cable" },
    { ...offer, condition: "used" }, { ...offer, stock: "out" },
    { ...offer, location: "Chennai" }, { ...offer, delivery: "" },
    { ...offer, model: "" },
  ]);
  assert.deepEqual(rows.map(row => row.reason), ["variant", "variant", "variant", "out", "availability", "delivery", "identity"]);
  assert.equal(best, null);
});

test("a lower quote of unknown availability or delivery never creates a winner", () => {
  const confirmed = [offer, { ...offer, price: "800" }];
  assert.equal(compareOffers(target, [...confirmed, { ...offer, price: "500", stock: "listed" }]).best, null);
  assert.equal(compareOffers(target, [...confirmed, { ...offer, price: "500", delivery: "" }]).best, null);
  assert.equal(compareOffers(target, [...confirmed, { ...offer, price: "500", stock: "out" }]).best, 79005);
});

test("keeps HTTPS product URLs only", () => {
  assert.equal(purchaseLink("https://example.org/p?variant=2#details"), "https://example.org/p?variant=2");
  assert.equal(purchaseLink("http://example.org/"), "");
  assert.equal(purchaseLink("javascript:alert(1)"), "");
  assert.equal(purchaseLink("https://user:password@example.org/"), "");
});
