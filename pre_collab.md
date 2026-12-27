# BachatCopilot collaboration handoff

Our next milestone is a reliable public demo of Bill Check. A user should be able to upload an unfamiliar estimate, compare a revised invoice, attach matching payment evidence, and export a redacted report. The next feature after that is comparing a spoken quote with the written bill.

## What is already implemented

- **Phase 1** supports live Sarvam extraction for scooter estimates, AC quotes, and general INR bills. Customers can correct extracted fields, choose eligible price changes, and hear a revised negotiation message.
- **Phase 2** compares the original and revised documents, matches UPI screenshots or bank SMS, saves matched cases to browser-local savings history, and downloads a redacted PDF. The PDF uses reviewed financial extracts with generic line labels.
- The three synthetic cases passed through the API and through Chromium with live Sarvam and SMS evidence. Scooter and AC were checked at desktop width, and retail at a mobile viewport. A real retail PDF also went through live extraction one invoice at a time. The three printed totals agreed with the source and needed explicit review. A real estimate-to-revised-invoice pair and the public deployment remain open.

Start from the branch containing this handoff. The feature commits include the code, dependency update, tests, and synthetic fixtures. Keep .env, real bills, keys, and generated output out of Git.

## Suggested split for the next work session

| Owner | First task | Completion check |
| --- | --- | --- |
| **Teammate** | Repeat the walkthrough on a physical phone and validate a consented, redacted estimate and revised invoice from the same job. | Leave a short test record with device, file type, expected and observed amounts, corrections needed, and links to fixes. |
| **Project lead** | Publish using the [deployment guide](docs/DEPLOYMENT.md) and update the demo recording. | A fresh mobile browser can open the app, use the labeled replay, and complete an authorized live scan. |
| **Next build** | Add spoken quote versus written estimate after the comparison flow is stable. Work on a separate branch so it can be tested independently. | A confirmed voice recap can be compared to a written quote, with transcript evidence and an exact amount difference. |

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

## Next build after validation

- **Spoken quote versus written bill.** Reuse the [voice recorder](frontend/app/voice.jsx) and [Bill Check scanner](frontend/app/activa-scan.jsx). Start with a short user recap or consented clip. Use Saaras for transcription and 105B for structured scope, amounts, and exclusions. Ask the user to confirm the transcript before comparing. Show the relevant words and bill lines, and calculate differences in integer paise. Test “₹1,500 including parts” and “₹1,500 plus parts” as different cases. Unclear audio should prompt review.
- **Multilingual negotiation.** Draft a clarification grounded in the reviewed differences. Use Mayura for translation and Bulbul for playback on request. Test that changing a line also updates the wording and speech. The user previews any message before sharing.
- **After the core flow is ready.** Add the universal input, then a limited Buy Smart pilot with permitted retailer data or customer-supplied quotes. Add savings goals after that. See the [full implementation roadmap](docs/IMPLEMENTATION_PLAN.md).

## Code and test entry points

| Area | Entry point |
| --- | --- |
| Bill scan and review | [Document AI adapter](backend/app/sarvam/extract.py) · [Scan routes](backend/app/sarvam/scans.py) |
| Comparison, payment, and export | [Bill comparison](backend/bachatcopilot/bill_comparison.py) · [Payment and export routes](backend/app/sarvam/payment_evidence.py) · [PDF renderer](backend/bachatcopilot/evidence_report.py) |
| History | [Browser history and deduplication](frontend/app/savings-history-state.mjs) |
| Regression fixtures | [Synthetic PDFs and payments](fixtures/phase1-validation/) · [Original values](fixtures/phase1-validation/expected.json) · [Revised values](fixtures/phase1-validation/revised-expected.json) |

Run the following from the repository root, then build from frontend.

~~~powershell
python -B -m pytest -q -p no:cacheprovider backend/tests
node --test frontend/app/share-state.test.mjs frontend/app/savings-history-state.test.mjs
git diff --check
Set-Location frontend
npm run build
~~~
