# BachatCopilot implementation plan

This is the next delivery plan for the existing Next.js and FastAPI app. [PRODUCT_PLAN.md](../PRODUCT_PLAN.md) remains the original demo design. Where they differ, use this proposed order for the next build. No new features are claimed as shipped.

**First release promise** — Give us an unfamiliar service estimate. We show what changed from the original promise, which amounts have evidence, what you can ask in your language, and what changed on the final invoice.

## Baseline

Local checks passed 129 backend tests and 2 share-state tests. These cover code paths, not production availability, live model accuracy or retailer access.

| Area | Already implemented | Remaining work |
|---|---|---|
| Bill Check | Live access-code PDF/photo scan, confidence review, page crops, amount correction, Activa replay | [Extractor](../backend/app/sarvam/extract.py) forces two_wheeler. Support unknown documents, service types and independent revisions. |
| Comparison | [Bill engine](../backend/bachatcopilot/bills.py) supports per-line actions, tax, quantity and paise reconciliation. AC reference data exists. | [Scan evaluation](../backend/app/sarvam/scans.py) automatically applies eligible changes. [Mapping](../backend/app/sarvam/llm.py) has one fixed SKU. Remove both assumptions. |
| Voice and language | Short Saaras recordings for expenses and Assistant, 105B structured drafts, Prism classifications, Mayura translations, Bulbul speech. English/Hindi UI and selected text in five Indian languages. | Add quote-specific speech, transcript evidence, conflict handling, safe negotiation and rehearsal. Verify each language separately. |
| Money Tracker | Budgets, expenses, SMS paste, voice review, recurring expense logic, Assistant | Reuse [finance routes](../backend/bachatcopilot/finance.py). Add verified purchase handoff and duplicates guard. |
| Split & Recover | Exact shares, UPI links, tracked dues, reminders, settlement and undo | Keep intact. Later match optional payment evidence without counting repayment as savings. |
| Outcomes | [Manual payment entry](../frontend/app/xray-outcome.jsx), recorded demo, short checkpoint video | Replace prefilling paid amount with deliberate confirmation. Link quote, final invoice, payment and adjustments. |
| New work | No complete flows found for Buy Smart, spoken promise comparison, universal routing or savings pots | Build in order below. Public deployment is unverified. |

## Delivery order

P0 is the minimum credible release. P1 adds differentiation. P2 proceeds only after real-document checks pass. Each row is a work item with a completion test. Sizes are relative, not deadlines.

| Order | Work item | Change | Done when |
|---|---|---|---|
| P0.1 M | User-controlled quote | In scans.py and [scan UI](../frontend/app/activa-scan.jsx), default to keep. Submit row IDs and choices to a server recalculation route for the current scan revision. Revalidate allowed actions, regenerate the script and invalidate stale speech. Separate price comparison, elective work and unresolved charges. | Activa starts at ₹1,154. Reference alone gives ₹1,054, polish alone ₹904, both ₹804. Unknown ₹100 stays. Invalid actions fail. No selection records a payment. |
| P0.2 L | Accept unfamiliar estimates | Extend extraction for document kind, merchant, date, currency, description, quantity, unit, line amounts, tax, discounts, fees, total, SKU and page evidence. Support two-wheeler, AC and general INR reconciliation. Review missing pages, unclear digits and incompatible totals. Preserve original and corrected values. | A fresh AC invoice never gets Activa advice. An unknown shop receives arithmetic checks and questions. A bad total blocks a proposed figure. A clean bill can return no issues. |
| P0.3 M | Trustworthy references | Replace SKU regex and fixed Honda UI lookup with catalog IDs from each finding. Require exact identifier, unit, scope, tax and validity. Show original crop beside dated source and conditions. Disable unverified live anchors, including ₹54 until captured. Provider prices remain contextual. | Test missing SKU, bundled labour, conflicting matches, expired record and wrong city. Start with 5 independently checked references across two categories, expand toward 30–50 based on real coverage. |
| P0.4 L | Quote → revised invoice → outcome | Create a local case with separate document versions. Align lines by exact IDs then propose uncertain matches for review. Show added, removed, changed and unmatched rows including fees. Keep original scope visible. Never treat a dropped service as a price correction. | ₹1,154 → ₹850 is ₹304 lower. Attribute ₹250 to removed polish only with evidence. Leave ₹54 unattributed until explained. Test increased totals, repeated lines, partial payments and cancellation. |
| P0.5 M | Payment evidence and history | Reuse SMS parser first, then add consented redacted screenshot extraction. Match debit, amount, merchant and date against final invoice. Require review on ambiguity. Store evidence status separately from financial outcome. | Wrong merchant with same amount, credits, screenshots reused twice or unrelated dates cannot auto-confirm. Manual, invoice-supported and payment-matched statuses are distinct. A screenshot is never called bank verification. |
| P0.6 M | Deploy and validate | Start hosting and test-data preparation alongside P0.1. Deploy frontend and backend behind same origin or restricted proxy. Server keys, per-session limits, upload validation, deletion controls, provider disclosure, isolated demo and live data. | Fresh mobile browser completes clearly labeled replay without credentials and authorized live scan with a new file. Timeout, invalid access, quota and outage states never substitute a replay for an upload. |
| P1.1 L | Spoken estimate versus written quote | Reuse [recorder](../frontend/app/voice.jsx). First support a short user recap or consented clip. Extract exact quotes and ranges, speaker, included work and exclusions. Require transcript and speaker confirmation. Compare to P0.4. | “₹1,500 plus parts” and “₹1,500 including parts” produce different results. ₹1,500 vs ₹2,450 shows ₹950 to clarify. Unclear speaker or estimate range never becomes a firm promise. |
| P1.2 M | Negotiate and share | Add Ask about this line, polite/firm scripts, optional spoken rehearsal, follow-up questions and an editable dispute draft. Export a redacted evidence report with original crops, source links, changes and outcome. | Changing one choice updates every language and audio. Amounts, units and uncertainty survive translation. User previews before sharing. No automatic contact. |
| P1.3 M | Universal input | Route URL, upload, pasted SMS, speech and text to existing screens. Ask when ambiguous. Add “I already paid” vs “I’m reviewing a quote.” | Mixed-language expense, local quote, split, payment and purchase requests open the correct review screen. No model writes directly to the ledger. |
| P1.4 L | Buy Smart pilot | Run the retailer access check early. Start with one electronics category and two permitted feeds or APIs. Accept a supported URL, screenshot, model text or spoken local quote. Compare exact variants, delivery, warranty and eligible offers against budget. | Show source, timestamp, stock, location and exclusions. Reject wrong storage/condition. If feeds fail, compare two user-supplied quotes and say live coverage is unavailable. |
| P1.5 M | Goals and affordability | Reuse budget and ledger. Add goal, target date, confirmed contributions, undo and remaining monthly target. Protect essential expenses. Show budget after purchase before confirmation. | A ₹750 reduction adds ₹0 to the pot until the user confirms a contribution. Repeated saves, refunds and share settlements never inflate progress. No custody or investment execution. |
| P2 | Later | Price alerts with permitted history, verified local inventory, issuer-backed card rules and remaining caps, subscriptions, spending habits, family summaries, longer recordings and broader language coverage. | Each has a real source, owner and independent accuracy test. Defer personalized investment advice and transactions. |

**Scope cut** — If time runs short, ship P0 plus P1.1 and P1.2. Show one verified case end to end. Drop shopping automation first if dependable price feeds are unavailable.

## Sarvam responsibilities and safeguards

| Product | Use it for | Keep outside the model |
|---|---|---|
| [Document AI Extract](https://docs.sarvam.ai/doc-ai/getting-started/overview) | Read both invoice versions, return field confidence and page boxes. Reuse reviewed values without rescanning. | Reject unsupported files, reconcile totals, preserve page provenance. |
| [Saaras](https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras) | Capture mixed-language scope and amounts. For longer clips verify batch speaker and timestamp support first. | Consent, speaker confirmation, transcript corrections and final amount confirmation. |
| [105B](https://docs.sarvam.ai/api/token-factory/chat-completions) | Structured promises, line alignment candidates, explanations and scripts grounded in source IDs. | Reject missing quotes, invented IDs, prices or changed amounts. Treat document text as data. |
| [Prism Decisions](https://docs.sarvam.ai/api/token-factory/decisions-api) | Classify intent and scope changes including uncertain, bundle and potentially optional. Log confidence and evaluate errors on labeled cases. | Eligibility rules and customer choices always win. Low confidence asks for clarification. |
| [Mayura](../backend/bachatcopilot/translation.py) | Translate reviewed sentence templates, preserving meaning and uncertainty. | Lock numbers, negation-sensitive conditions, SKUs and links. Fall back to reviewed wording on validation failure. |
| [Bulbul](../backend/app/sarvam/tts.py) | Speak the selected script in the shop and replay questions during rehearsal. | Invalidate audio after edits. Never speak account identifiers. Keep readable text available. |

Only add Voice Agents for two-way practice after the basic loop works. Benchmark a second Token Factory vision model only on failed fields and retain it only if measured correction effort falls. Avoid artificial calls for leaderboard credit.

For every stage expose live, replay, manual or fallback status, duration, model, source field IDs, review reason and retry. Keep raw bills, audio, personal details and API keys out of telemetry. Measure calls per case, latency and correction rate. Recompute arithmetic locally or on the server without repeating extraction. No paid calls on page load.

## Shared data rules

- Use a case ID, revision, document kind and evidence IDs across quote, invoice, payment and report. Store money in integer paise. Keep demo cases separate. Default to session-only raw evidence with explicit retention choices and delete/reset.
- Proposed reduction, invoice change, corresponding payment, refund, share repayment and goal contribution are different events. Update the same case on retry. Count a purchase once. Do not add these measures into one savings figure.
- Online offers need exact model and variant, seller, warranty, pincode, delivery, stock and retrieval time. Show unconditional total first. Show discounts only with verified eligibility and separate later cashback. Use approved provider adapters, never fetch arbitrary URLs. Nearby stores without confirmed quotes are leads only.
- Begin collecting consented, redacted documents and testing retailer access immediately. These are dependencies for product claims, not reasons to delay P0.1.

## Release evidence

1. Freeze 15 unseen, consented, redacted bills with independently recorded expected values. Aim for 5 scooter, 4 AC, 3 other repairs and 3 clean controls. Include handwriting and printed PDFs. Add paired revisions, spoken examples and redacted payments where available. Keep private documents out of Git.
2. Record first-pass amount accuracy, correction count, total reconciliation, false flags, matching coverage, unresolved rows, time to first useful answer and provider failures. Report actual counts by category. Never mix synthetic cases into real-document metrics.
3. Block release on any unsupported definitive price claim, incorrect accepted total, silent dropped charge, changed spoken amount, duplicate ledger entry or exposed private evidence in the test set. Review language output with a fluent speaker.
4. Run backend and share tests, production build, mobile and desktop end-to-end flows, limited live smoke tests and outage checks. Verify an unrelated upload on the deployed app.
5. Publish the live link, supported scope, measured results, limitations, Sarvam stage trace and a 90-second demo in the README. Show a new upload, one correction, a negotiation and revised invoice. Label every replay. Check the [official submission instructions](https://www.sarvam.ai/year-end-hackathon) separately from daily updates.

**First implementation session** — P0.1 only. Write the four amount tests and tampered-choice tests first. Then implement recalculation, UI, revised scripts and audio invalidation. Finish with a live-path smoke check and a demo regression check before broadening extraction.
