# BachatCopilot collaboration handoff

Phases 1–3 are live on the [public Render preview](https://bachatcopilot-43vn.onrender.com/app). This handoff covers the remaining real-world checks and the next product work.

## What is live

- **Phase 1** supports live Sarvam extraction for INR estimates and invoices. Users can correct, add, or remove rows before confirming the total.
- **Phase 2** compares original and revised documents, checks payment evidence, records unique cases in browser-local history, and exports a redacted PDF.
- **Phase 3** compares a reviewed spoken quote with the written estimate and drafts an editable clarification in the selected language. Live Sarvam tests covered transcription, excerpt suggestions, Tamil translation, and playback.
- The public Activa sample compared ₹1,000 spoken with ₹1,154 written and showed a ₹154 difference. Desktop and mobile Chromium checks used synthetic data. The redacted Myntra PDF covered real extraction. A matching real estimate and revised invoice remain open.

Start from the branch containing this handoff. The feature commits include the code, dependency update, tests, and synthetic fixtures. Keep .env, real bills, keys, and generated output out of Git.

## Suggested split for the next work session

| Owner | First task | Completion check |
| --- | --- | --- |
| **Teammate** | On a physical phone, record a consented quote, compare it with its written estimate, and play back the clarification. If a revised invoice is available, test the full comparison and export. | Record the phone, browser, expected and observed amounts, and any corrections needed. Keep customer files outside Git. |
| **Project lead** | Maintain the public demo and share the live link for review. | Run the keyless release check below. The public service supports Instant Demo and BYOK. Shared Access Code can be enabled later if needed. |
| **Next build** | Start universal input and route typed requests, URLs, uploads, and voice recaps to the existing screens. | Unclear inputs ask for clarification. Financial records still require explicit confirmation. |

## Teammate checklist

1. Run the [local setup](README.md#run-locally). Reinstall backend requirements on the new branch because report export requires ReportLab. Use Access Code or BYOK to exercise live Sarvam. Keep the API key out of commits and screenshots.
2. Open **Tools → Bill Check**. Upload each original and revised synthetic PDF from [the fixture folder](fixtures/phase1-validation/). Review any flagged quantity, unit price, tax, discount, or grand total against the document before confirming it.
3. Confirm a renamed or repeated line manually. On the scooter case, pair the renamed labour line. On the retail case, pair one of the original packing-tape lines to the revised one. Check which charges changed, appeared, or disappeared.
4. Try the matching SMS and screenshot. If the local date is before the fixture payment date, the app should send that payment to review. Try a wrong merchant, an amount off by one paisa, a credit or reversal, and a reused UPI reference. Each should be blocked from confirmation.
5. Save the same case twice and reload **Tools → Savings history**. Each case should count once. Download a report before confirming payment and again after confirmation. Open the PDFs and check the amounts, status, pagination, and redaction. Evidence exports should exclude source images, raw OCR descriptions, personal information, and payment references.
6. Repeat on mobile and desktop with consented, redacted scooter, AC, and ordinary bills. Keep those files outside Git. Record first-pass line and total accuracy, manual corrections, false warnings, and time to the first useful answer. Report synthetic and real-bill results separately.

| Fixture | Original | Revised and matched payment | Expected change |
| --- | ---: | ---: | ---: |
| Scooter | ₹1,681.50 | ₹1,324.50 | ₹357.00 lower |
| AC | ₹3,325.00 | ₹3,175.00 | ₹150.00 lower |
| Retail | ₹291.35 | ₹303.15 | ₹11.80 higher |
| **History across all three** | | | **₹507.00 reductions, ₹11.80 increases, ₹495.20 net reduction** |

**Known case to reproduce** — Sarvam sometimes returned the scooter pickup and miscellaneous charges as both line items and document-level adjustments. The app blocked the unreconciled total. Use the review panel to remove duplicate charges or adjustments and add anything the scan missed. A fresh live test of the synthetic revised scooter invoice returned two duplicate adjustments, and the corrected invoice reconciled to ₹1,324.50. Repeat that correction in the desktop and mobile UI and confirm the proposed and saved figures use the reconciled amount.

## Voice comparison and negotiation

- **Implemented.** The new Bill Check flow uses Saaras for a short recap or consented clip, then gives the user a chance to check the wording, speaker, amount, range, and scope. 105B can suggest transcript excerpts. The written estimate and spoken amount are compared in integer paise.
- **Clarify the difference.** Review or edit an English, Hindi, or Mayura-translated draft. Bulbul can read the selected message aloud. No message is sent automatically.
- **Remaining validation.** Try the voice flow with a consented real quote and the corresponding written estimate. Check recording permissions and playback on a physical phone. The public link includes Phase 3.

## Universal input

- Open **Universal input** from Overview or Tools. Paste a bank SMS, type a request, choose a redacted PDF or image, or transcribe a recording with Saaras. Review the input and choose which existing workflow to open.
- For a split, try `Split ₹2,400 between 3 people`. Confirm the amount and fill in three names. To check payments, upload or paste evidence, scan and review the original and revised bills, then submit the staged evidence for matching.
- Purchase links open Buy Smart with the URL prefilled. The budget-question shortcut is still available.

## Buy Smart pilot

- Paste a product link, then add reviewed prices from online listings or local shop quotes. Use the exact manufacturer model, variant and condition. Confirm availability and delivery or pickup cost for the same area before comparing totals. The comparison shows source, recorded time, warranty, and fit against an optional purchase budget.
- An approved Flipkart Affiliate account can enable exact product-ID lookup with the variables in [.env.example](.env.example). Other links and unavailable feeds use manually entered offers. Prices and availability for those offers come from the person reviewing the source.
- Users can transcribe a consented short quote with Saaras and ask Sarvam 105B for reviewable excerpts. Enter any uncertain fields manually. See the [full implementation roadmap](docs/IMPLEMENTATION_PLAN.md).

## Savings goals

- Open **Tools → Savings goals**, or use **Savings goals** from Budgets. Set a target amount and optional date, then confirm contributions from payment-matched comparisons saved in Savings History.
- Each bill reduction can contribute to one goal. Undo a contribution to release it. Removing the saved comparison also removes its contribution. The scooter and AC cases offer ₹507.00 in contributions. The ₹11.80 retail increase stays in Savings History, which shows a ₹495.20 net reduction.
- Goals and allocations are stored in the current browser workspace. Progress tracks the amounts the user assigns.

## Code and test entry points

| Area | Entry point |
| --- | --- |
| Bill scan and review | [Document AI adapter](backend/app/sarvam/extract.py) · [Scan routes](backend/app/sarvam/scans.py) |
| Comparison, payment, and export | [Bill comparison](backend/bachatcopilot/bill_comparison.py) · [Payment and export routes](backend/app/sarvam/payment_evidence.py) · [PDF renderer](backend/bachatcopilot/evidence_report.py) |
| History | [Browser history and deduplication](frontend/app/savings-history-state.mjs) |
| Regression fixtures | [Synthetic PDFs and payments](fixtures/phase1-validation/) · [Original values](fixtures/phase1-validation/expected.json) · [Revised values](fixtures/phase1-validation/revised-expected.json) |

Run the following from the repository root, then build from frontend. The first command checks the public release without an API key.

~~~powershell
python -B scripts/smoke_release.py
python -B -m pytest -q -p no:cacheprovider backend/tests
node --test frontend/app/share-state.test.mjs frontend/app/savings-history-state.test.mjs frontend/app/universal-input-state.test.mjs frontend/app/buy-smart-state.test.mjs frontend/app/savings-goals-state.test.mjs
git diff --check
Set-Location frontend
npm run build
~~~

## Interactive judge walkthrough

The public /judge route opens directly without an API key, access code or account. The landing page links to it through Try the bill walkthrough.

Three synthetic cases cover estimate review, prepared negotiation, revised invoice comparison, bank SMS matching with explicit confirmation, duplicate-safe savings history, goal allocation and a redacted PDF download. Scooter and AC contribute 357 and 150 rupees. Retail increases by 11.80 rupees. Combined positive reductions are 507 rupees and net reduction is 495.20 rupees.

Walkthrough state is held in memory and resets on reload or Reset walkthrough. Personal browser ledger data is never written. Comparisons, payment checks and PDFs are generated at build time with production Python engines. Browser history and goals use the existing production reducers. Prepared extracts and negotiation messages are labelled synthetic. No live Sarvam call is claimed or made.

Run npm --prefix frontend run build to regenerate sample assets. Generated PDFs and copied source fixtures under frontend/public/judge-assets are ignored by Git and generated by the Docker build. Originals remain in fixtures/phase1-validation.

Validation commands, run from the repo root with backend on PYTHONPATH, are python -B -m pytest backend/tests/test_judge.py and python -B scripts/test_judge.py. The browser script requires Playwright and Chromium, with the production frontend running on port 3000. Pass a deployed base URL as an argument. An optional PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH selects an existing Chromium installation. The browser test blocks backend APIs and checks all three cases, payment gating, duplicate saves, goal allocation, PDFs, reset and a 390px viewport.

Visual Bill X-Ray now appears in Bill Check and the judge walkthrough. Bill Check shows a summary of the checks that ran and links flagged charges to the counter-offer. The real Myntra scan covered a genuine invoice and a tax reconciliation gap. A genuine estimate-to-payment case and physical phone verification remain open.
