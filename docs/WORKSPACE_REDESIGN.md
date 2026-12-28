# BachatCopilot • Web workspace feature plan

**Next implementation task — Home only, H01–H17.** The previous phases are a working baseline. A page earns completion when its controls, data, destinations and exceptional states pass the checks below. Finish the numbered pages in order. Keep a page open if an account service or another page still owes it a working action.

## How to work through this plan

1. Open the linked reference and our current build side by side. Revisit the [web demo](https://web.rizur.app/) before editing. Capture every missing state, including menus, drawers, scrolled sections and mobile navigation. Use 1440 × 960 and 390 × 844 for paired comparisons, plus 320 px for overflow. Record any new controls as additional rows.
2. Implement one row at a time. **Keep** means verify existing behavior. **Extend** means an existing flow covers part. **Build** means the workflow is missing. **Verify** marks a reference interaction, product decision or service dependency requiring evidence. All boxes start open pending a new acceptance run. Record the test, screenshot and outcome against each ID.
3. Build shared data and destination behavior at first use. For example, the Home bill action needs a real dated occurrence and payment link before H10 passes. Its full calendar UI belongs to Recurring. A summary with a dead destination fails. For externally blocked items, record the blocker and continue independent rows. Recheck both ends when the destination ships.
4. Each handoff includes the reference, BachatCopilot before and after on both widths, keyboard and Hindi checks, a list of actions tested, data changes, remaining gaps and the next row. Check empty, loading, unavailable, partial, error/retry, long-name and zero/negative money states. Use sample data for screenshots. Confirm modal focus, Back, refresh, direct URLs, reduced motion, zoom and touch targets.
5. Keep BachatCopilot’s visual identity, INR conventions, Sarvam integration and explicit approval before ledger changes. Ask before removing an existing feature. Use the reference for information order, interaction behavior and discoverability. The public demo is read-only. Published capabilities and proposed acceptance behavior are distinguished from controls seen in the browser. [Feature catalog](https://rizur.app/features)

## 1 · Home and its shared controls

[Supplied Home](design-references/rizur/home-supplied.png) · [Desktop](design-references/rizur/home-desktop.png) · [Full Home](design-references/rizur/home-full.png) · [Mobile](design-references/rizur/home-mobile.png) · [Current Home](../frontend/app/dashboard.jsx) · [Navigation](../frontend/app/workspace.jsx)

| ID | Starting point | Required interaction and acceptance check |
|---|---|---|
| [ ] H01 | Extend | **Workspace identity.** Show the sample state and switch to personal setup. Preserve the editable sample workspace, access code and BYOK. Display the real persistence rules. Verify switching back restores the correct dataset. |
| [ ] H02 | Extend | **Desktop navigation.** Expose Add entry, Home, Activity, Inbox with actionable count, Insights and Recurring in daily navigation. Under Manage expose Sharing, Categories, Merchants, Import and Settings. Include collapse/expand, account menu and app access. Preserve a compact BachatCopilot group for Budgets, Purchase checks and Splits. Each available destination opens directly and highlights correctly. Track outstanding page dependencies by tab number. |
| [ ] H03 | Extend | **Heading and capture controls.** Use the local date, time-aware greeting and optional name. Give Voice, Receipt and Manual direct access alongside Quick find. Keep Ask Sarvam. Add entry opens the same capture choices. Preserve SMS, typed description, income and Universal Input. |
| [ ] H04 | Extend | **Quick find.** Ctrl/Cmd+K opens a focused search across pages, actions, merchant names, dated entries and cases. Show amounts and dates, support arrows, Enter, Escape and focus return. Verify V/R/N capture shortcuts, slash for ledger search and Ctrl/Cmd+Enter for a valid reviewed form. Ignore single-letter shortcuts in editable fields. [Search](design-references/rizur/capture-quick-find.png) · [Menu](design-references/rizur/capture-add-entry.png) |
| [ ] H05 | Extend | **Monthly spending.** Show a single leading total for the active month through today. Use confirmed expenses, linked refunds and the user’s portion of split costs. Exclude proposals and settlement transfers. Opening the period must yield exactly the contributing rows. |
| [ ] H06 | Build | **Today.** Show today’s spending and entry count together. Open today’s Activity rows. Verify midnight in the workspace time zone, empty days, mixed income and expenses, and a newly saved entry. |
| [ ] H07 | Build | **Usual by today.** Average the prior three comparable months through the same elapsed day. Clamp shorter months, label the comparison period and show the actual difference above or below usual. Omit unsupported comparisons when only monthly totals exist. |
| [ ] H08 | Extend | **Income and pace.** Show received income, spent percentage, usual marker, remaining income, days left and daily allowance. Preserve the existing budget balance as a separately labeled metric. Example with ₹30,000 income, ₹18,000 spent and ₹25,000 budget gives ₹12,000 income left and ₹7,000 budget left. With four days after today, divide ₹12,000 by five for ₹2,400/day. Test no income, overspend and last day. |
| [ ] H09 | Extend | **Attention list.** Combine due payments, trials and budget proposals in urgency order. Show name, reason, date, amount, action and count. Keep proposal review and dismissal. Show a route to all outstanding items. Inbox review counts and due-action counts have separate definitions. |
| [ ] H10 | Build | **Due payment.** Open the occurrence, review amount, link an existing payment or approve a new entry. Skip affects one occurrence. Retry or double-click produces one ledger movement. Preserve the existing calendar’s paid/unpaid tracker and distinguish a status change from logging an expense. |
| [ ] H11 | Build | **Trial ending.** Show end date and next cost. Acknowledge the reminder or record that the user cancelled. Verify next charge handling, undo and schedule refresh. A local status change never contacts a provider. |
| [ ] H12 | Extend | **Recent activity.** Group previews by Today, Yesterday and date. Include merchant, category, signed amount, income, sharing, multiple categories and missing-price cues. Open the same detail as Activity, then return to the original scroll position. See all opens the full history. |
| [ ] H13 | Extend | **Category breakdown.** Include a segmented ring with accessible text, ranked icon rows, labels, proportional bars, amounts and grouped remainder. Selecting a segment, row or remainder opens matching Activity. Insights inherits the same period and scope. Match totals even when rounded, empty or refunded. |
| [ ] H14 | Build | **Sharing explanation and cleanup.** Explain the personal share and settlement calculation where applicable. Count unresolved categories and link to the relevant Inbox section. Assigning a category clears the prompt and recomputes the breakdown. |
| [ ] H15 | Verify | **Secondary utilities.** Inspect compact rail, account controls, onboarding hints, hide/dismiss state, help launcher and web-to-phone handoff. Use a working BachatCopilot link or QR destination. Track mobile distribution and support as dependencies. |
| [ ] H16 | Extend | **Phone layout.** Preserve the user’s reading order through summary, attention, recent entries and breakdown. Keep search, account, quick capture and bottom navigation reachable. Verify More exposes every desktop page, panels respect safe areas, and actions work with a software keyboard. |
| [ ] H17 | Extend | **Home acceptance.** Reconcile every Home figure with the fixture ledger and destination filters. Test one voice save, one cancelled draft, a split settlement, trial, paid bill, category fix and budget proposal. Reopen with old browser data. Deliver both screenshot pairs and a row-by-row result before moving on. |

### Capture paths opened from Home

These checks belong to H03. Use the same implementation from Activity, Inbox and Insights. Preserve existing [entry forms](../frontend/app/forms.jsx), [voice controls](../frontend/app/voice.jsx) and [Sarvam drafts](../backend/bachatcopilot/assistant.py).

- [ ] **C01 · Manual.** Provide money out/in, amount with currency, merchant autocomplete, suggested and recent categories, date, note, attachment, sharing, cancel and explicit confirmation. Support repeat entry, calculator, missing-field repair, decimal checks and duplicate warnings. Review the saved row in Activity. [Manual reference](design-references/rizur/capture-manual.png)
- [ ] **C02 · Voice and text.** Keep the editable single-expense review. Add language selection, supported live transcription, multi-purchase and income extraction, transcript evidence, clarification for ambiguous fields, background completion and per-draft correction/discard. Verify one note with two expenses and one income, then retry. Only confirmed rows enter the ledger once.
- [ ] **C03 · Receipt.** Support photo/file/PDF, processing state, merchant/date, items, categories, quantities, discounts, taxes, tips and reconciliation. Distinguish a quote from a paid purchase. Link to Bill Check and existing payment evidence. Save one reviewed purchase with item allocations. Repeated receipt or SMS opens duplicate comparison.
- [ ] **C04 · Additional sources.** Preserve pasted bank alerts, payment screenshots, spoken quotes, shopping URLs, split routing and assistant handoff. Add reviewed forwarding and import sources when enabled. Keep sensitive source retention explicit. Test missing access, cancellation, timeout, denied microphone and manual recovery.

- [ ] **C05 · Voice page.** Provide a dedicated page with Space to start or stop when the recorder is focused, recent voice-origin entries, missing-price repairs, Open Activity, examples for dates, currencies and multiple purchases, plus Manual and Receipt switches. [Voice reference](design-references/rizur/capture-voice.png)
- [ ] **C06 · Receipt page.** Provide drag/drop, paste screenshot and file picker for JPG, PNG and WebP plus existing PDF support. Validate size and format before upload. Inspect sample, access and retry states. [Receipt reference](design-references/rizur/capture-receipt.png)

## 2 · Activity

[Desktop](design-references/rizur/activity-desktop.png) · [Long ledger](design-references/rizur/activity-full.png) · [Sort menu](design-references/rizur/activity-sort.png) · [Filters](design-references/rizur/activity-filters.png) · [Selection](design-references/rizur/activity-select.png) · [Detail](design-references/rizur/activity-detail.png)

| ID | Starting point | Required interaction and acceptance check |
|---|---|---|
| [ ] A01 | Extend | Show current-period count and spend alongside a browsable history. Distinguish month totals from all-time and filtered totals. Keep quick capture, search, income and Ask Sarvam accessible. |
| [ ] A02 | Extend | Search merchant, note, category and tags. Add typo tolerance, amount expressions such as >500 or 20-50, slash focus, clear and no-results recovery. Verify INR decimals and Hindi text. |
| [ ] A03 | Extend | Sort by transaction date, date added or amount, in both directions with a stable tie-breaker. Give older rows a deterministic order when creation time is missing. |
| [ ] A04 | Extend | Filter spent, received or all. Include any time, current week/month, previous month, explicit month and custom inclusive dates. Preserve existing month picker and test boundary dates. |
| [ ] A05 | Build | Combine category/subcategory, currency, exact amount, over, under and between. Explain the comparison currency. Apply once, display active filters, clear one or reset all. Preserve filter and scroll on detail return and reload. |
| [ ] A06 | Extend | Group by day with localized Today/Yesterday, merchant icon, signed amount, category, multi-category count, shared and incomplete states. Keep older rows accessible through pagination. Selection and totals span the entire result set. |
| [ ] A07 | Extend | Show spent, received, daily average, period count and incomplete-entry shortcut. Keep net cash flow and recurring detection. Category rows, including Other, filter the list. Reconcile each scope with Home. |
| [ ] A08 | Extend | Entry detail includes timestamp, currency, category, source, paid/share state, note, attachments and linked bill or receipt. Edit, repeat, split, ask Sarvam and share from the same record. Cancel preserves the original. |
| [ ] A09 | Extend | Select, deselect, select all matching across pages, review count and finish selection. Test an off-screen row and filter changes. Exported rows must match the selection. |
| [ ] A10 | Build | Bulk categorize with preview and undo. Bulk share with recipient and visibility confirmation. Confirm deletion, retain an undo path and validate references to payment cases, refunds and splits. Verify permissions before any group action. |
| [ ] A11 | Keep | Filtered and selected CSV export retains notes, exact amounts, dates and Hindi characters. Confirm spreadsheet-safe text handling and correct counts after filters. |
| [ ] A12 | Build | Permit incomplete drafts with missing amount or category. Route to Inbox, exclude unknown amounts from sums and repair the same record. Support refund matching, duplicate comparison and merge with source history. |
| [ ] A13 | Verify | Exercise capture → draft → edit → save → search → detail → Back → bulk actions → export. Check mobile filter sheet, empty personal ledger, more than 200 records, split repayment and retry. Attach the two before/after pairs. |

## 3 · Inbox

[Review queue](design-references/rizur/inbox-full.png) · [Updates](design-references/rizur/inbox-detail.png)

- [ ] **I01 · Extend.** Split To review from Updates. Keep a consistent review badge, separate unread count and Mark all read. Preserve proposals, bill reminders and links to their forms.
- [ ] **I02 · Build.** Group payment verification by source. Confirm or reject with a clear consequence and undo. Show transaction context, amount and timestamp.
- [ ] **I03 · Build.** Resolve missing price, category or uncertain merchant in place. Update Home, Activity, Insights and badges together.
- [ ] **I04 · Build.** Compare likely duplicates side by side with source, items, dates and amounts. Keep both, dismiss a false positive or merge with a preview. Preserve original evidence.
- [ ] **I05 · Build.** Group updates by date with daily summaries, receipt/voice/email success, failures, suggested rules and account notices. Open the source entry or offer recovery from a failed capture.
- [ ] **I06 · Verify.** Resolve one of each issue, refresh, and check that unread updates, pending reviews and Home reminders remain independent.

## 4 · Insights

[Overview](design-references/rizur/insights-desktop.png) · [Loaded charts](design-references/rizur/insights-detail.png)

- [ ] **N01 · Extend.** Add period picker, previous/next, week/month/year/custom, base currency and personal/shared/combined scopes. Apply one scope to the entire page.
- [ ] **N02 · Extend.** Spending, income, daily average, retained amount, payment count and same-day usual comparison open the supporting ledger rows. Explain unusual changes using actual category differences.
- [ ] **N03 · Build.** Spending over time supports line, bars and calendar. Category views support ring, boxes and comparison. Month-by-month supports bars and lines. Each chart has a readable numbers view and keyboard drill-down.
- [ ] **N04 · Keep.** Retain Money Flow, Money River, remaining-budget trend and spoken briefing. Add top merchants by amount and count. Open filtered Activity from each.
- [ ] **N05 · Build.** Suggest repeats, create a schedule after review, break down fixed bills, subscriptions, trial exposure and remaining regular income. Verify against Recurring.
- [ ] **N06 · Build.** Previous-month recap includes top category, largest day, usual comparison, recurring commitments and net. Preview and hide amounts before sharing. Test missing history and zero income.

## 5 · Recurring

[List](design-references/rizur/recurring-full.png) · [Calendar](design-references/rizur/recurring-detail.png)

- [ ] **R01 · Extend.** Give schedules a first-class destination. Support all, subscriptions, bills and income. Group due now, this week and later. Keep existing weekly planner and budget links.
- [ ] **R02 · Build.** Create, edit, pause, resume and end a schedule. Include service presets, fixed/variable amount, frequency, next date, trials, category and reminder timing. Verify repeated skips and month-end dates.
- [ ] **R03 · Extend.** Calendar month navigation, Today, daily amounts, trial and income markers, selected-day breakdown, next items and occurrence-level paid/skip actions. Reuse H10 and H11.
- [ ] **R04 · Build.** Suggest matching earlier entries, distinguish multiple plans from the same merchant, track price changes and review spoken changes. Reconcile committed monthly amounts, expected income and post-trial cost.
- [ ] **R05 · Verify.** Implement notification delivery and private revocable calendar subscription for compatible calendar apps. Verify reminders, skipped dates, retry and cancellation. Test that an existing payment cannot be counted twice.

## 6 · Sharing

[Groups](design-references/rizur/sharing-full.png) · [Group detail](design-references/rizur/sharing-detail.png)

- [ ] **S01 · Build.** Add signed-in identity, synced group records, owner permissions, create/join by code, invite/revoke and leave. Show membership, outstanding balance or all-settled state.
- [ ] **S02 · Extend.** Share selected entries with or without splitting. Confirm payer, participants and shares, including voice intent and Activity bulk preview. Keep private entries private by default.
- [ ] **S03 · Extend.** Group detail shows dated payments, payer, personal share, balance, repayments and settlement history. Preserve exact paise allocation, UPI, translated reminders, playback, WhatsApp drafts and undo.
- [ ] **S04 · Verify.** Use two test accounts. Confirm visibility boundaries, owner-only edits, revocation and consistent individual/group figures after repayment. Track sync and access controls as blockers until tested.

## 7 · Categories

[Category management](design-references/rizur/categories-full.png)

- [ ] **K01 · Build.** Separate spending and income, search parents and children, expand groups, show subcategory and entry counts, add custom name/icon and reorder.
- [ ] **K02 · Build.** Rename, move, hide and restore categories. Historical rows retain hidden categories. A new capture offers active choices. Preserve uncategorized and excluded-from-spending treatment.
- [ ] **K03 · Extend.** Migrate fixed category names to stable identifiers across budgets, assistant actions, imports and charts. Sarvam can suggest user categories. A confirmed correction may create a rule after review.
- [ ] **K04 · Verify.** Rename a category used in past entries, budget and multiple receipt lines. Verify totals, search, bilingual labels, rule suggestions and previous browser data.

## 8 · Merchants

[Merchant directory](design-references/rizur/merchants-full.png)

- [ ] **M01 · Build.** Search all merchants with count, last activity and spend. Open linked rows and show possible duplicate spellings or a clean state.
- [ ] **M02 · Build.** Preview rename/merge across history, retain original source text, maintain aliases and undo. Apply the corrected identity to autocomplete and matching rules.
- [ ] **M03 · Verify.** Merge two spellings while keeping distinct merchants separate. Recheck totals, linked subscriptions, search, category hints and receipt provenance.

## 9 · Import

[File selection](design-references/rizur/import-full.png) · [Published import behavior](https://rizur.app/import-and-export-expenses)

- [ ] **P01 · Build.** Drop or choose CSV, TSV or Excel. Inspect format, encoding, dates, decimal separators, currency and sign conventions. Verify supported backup formats separately.
- [ ] **P02 · Build.** Map amount or debit/credit, date, merchant, category, note and source columns with example rows. Show a preview and unresolved errors.
- [ ] **P03 · Build.** Review proposed rows, duplicate candidates, missing fields, excluded rows and batch totals. Require explicit import. Persist a stable batch identifier and report accepted, skipped and failed counts.
- [ ] **P04 · Verify.** Open imported rows in Activity, retry the file and undo within the reference’s seven-day window. Preserve unrelated entries and resolve later edits safely. Test malformed files and interruption mid-save.

## 10 · Settings and account

- [ ] **T01 · General.** Account identity, sign out, primary currency, date-based conversion or actual charged amount, month start, currency format, theme, visual effects, group links, language, Sarvam access mode, persona and content language. Verify settings survive reload. [General](design-references/rizur/settings-full.png)
- [ ] **T02 · Automation.** Private forwarding address, address rotation, reviewed email/PDF extraction, processing history, recurring schedules, categorization rules and merchant cleanup. An unpaid invoice enters review. [Automation](design-references/rizur/settings-automation.png)
- [ ] **T03 · AI and privacy.** Mask amounts across charts, rows, previews and search. Explain analytics choice and Sarvam data use, consent, attachments and retention. Scope connected AI apps, MCP setup, API access tokens and revocation to services we actually implement. [Privacy](design-references/rizur/settings-ai-and-privacy.png)
- [ ] **T04 · Your data.** Import, complete CSV and JSON exports, backup/restore verification, local reset and account deletion with a clearly tested recovery period. The reference offers 30 days to cancel deletion. [Data](design-references/rizur/settings-your-data.png)
- [ ] **T05 · Help and about.** Support, feedback, feature requests and voting, keyboard help, mobile access, privacy, terms and build version. Validate each destination with real BachatCopilot services. [Help](design-references/rizur/settings-help-and-about.png)
- [ ] **T06 · Verify.** Exercise sign-in/out, access expiry, sync conflicts, temporary offline edits, masking, token revocation, data recovery and deletion with test accounts. Keep existing demo, access-code and personal-key entry points.

## Cross-page release record

Use one line per checklist ID in each implementation handoff. Record current behavior, change, evidence, result and dependency. A visual match alone cannot close a row. Review the [workspace smoke test](../scripts/test_workspace.py), state tests, backend tests and production build after each page. Keep existing hashes, landing page, judge walkthrough and stored ledger migrations covered.

**Preserved BachatCopilot flows.** Purchase checks retains Bill Check, visual evidence, negotiation, revised invoice, payment matching, redacted PDF, replay, Buy Smart and savings history. Budgets retains setup, limits, cards, reviewed moves, savings goals and contribution undo. Splits retains local tracking and reminders. Insights retains the briefing. Ask Sarvam stays reachable from the shared toolbar and relevant records. If any relocation makes a feature unreachable, restore the path before closing the tab.

**Open boundaries.** The public demo cannot establish authenticated saves, full account behavior, paid entitlements or notification delivery. Inspect those with an authorized test account when available. Platform-only widgets, Siri, Control Center, biometric login, Apple Pay automation and Android notification ingestion are tracked separately from the ten browser tabs. Preserve the earlier [capability inventory](WORKSPACE_REDESIGN_ARCHIVE.md) for those dependencies. This document governs implementation order.
