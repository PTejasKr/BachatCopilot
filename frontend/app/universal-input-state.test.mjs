import assert from "node:assert/strict";
import test from "node:test";
import { inspectInput } from "./universal-input-state.mjs";

test("routes splits with an explicit amount and supported participant count", () => {
  const result = inspectInput("Split ₹2,400.75 between 3 people");
  assert.deepEqual(result.choices, ["split"]);
  assert.equal(result.amount, "2400.75");
  assert.equal(result.people, 3);
  assert.equal(inspectInput("split 2400 for 51 people").people, undefined);
  assert.deepEqual(inspectInput("Who owes me?").choices, ["tracked", "assistant"]);
});

test("routes mixed-language requests and refuses ambiguous amounts", () => {
  assert.deepEqual(inspectInput("₹350 petrol mein kharch kiye.").choices, ["expense"]);
  assert.equal(inspectInput("₹350 petrol mein kharch kiye.").amount, "350");
  assert.deepEqual(inspectInput("Mechanic ne ₹1,500 bola tha").choices, ["spoken"]);
  assert.deepEqual(inspectInput("₹2,400 ko chaar logon mein divide karo").choices, ["split"]);
  assert.equal(inspectInput("Split ₹100 to ₹200").amount, "");
  assert.equal(inspectInput("Split ₹100 to 200").amount, "");
  assert.equal(inspectInput("Split ₹100.257").amount, "");
  assert.equal(inspectInput("Split ₹1,00,200.50").amount, "100200.50");
});

test("keeps input review explicit for bank messages and payment exceptions", () => {
  const text = "INR 450 debited to Example Store. UPI Ref 123456789012.";
  assert.deepEqual(inspectInput(text).choices, ["sms", "payment"]);
  assert.equal(inspectInput(text).text, text);
  assert.deepEqual(inspectInput("INR 450 credited via UPI").choices, ["payment"]);
  assert.deepEqual(inspectInput("INR 450 debited, then reversed").choices, ["payment"]);
  assert.deepEqual(inspectInput("Match payment evidence INR 450 debited").choices, ["payment"]);
  assert.deepEqual(inspectInput("I already paid this invoice").choices, ["invoice"]);
});

test("stages a URL locally and does not infer amounts or routes from its path", () => {
  const result = inspectInput("https://example.com/debited/split?amount=450");
  assert.deepEqual(result.choices, ["link"]);
  assert.equal(result.link, "https://example.com/debited/split?amount=450");
  assert.equal(result.amount, "");
  assert.equal(inspectInput("https://user:pass@example.com/").link, "");
  assert.equal(inspectInput("https://a.example/ https://b.example/").link, "");
  assert.deepEqual(inspectInput("Something about the budget").choices, ["assistant"]);
});
