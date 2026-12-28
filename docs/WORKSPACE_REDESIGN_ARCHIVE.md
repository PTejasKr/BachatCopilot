# Archived workspace capability inventory

The [tab-by-tab plan](WORKSPACE_REDESIGN.md) supersedes the implementation order below.

## Visual reference before implementation

Open the [screenshot index](design-references/rizur/README.md) before changing a workspace screen. It pairs the supplied Home screenshot with captures from the public demo and identifies the layout decision each screen illustrates. For Home, start with the existing BachatCopilot overview and both reference viewport sizes. Sketch the BachatCopilot layout with real labels and amounts before editing components.

During review, capture the implemented screen at the same viewport sizes. Check which number draws attention first, whether the next action can be found without opening Tools, and whether every detail has a destination. Use Superdesign for optional visual exploration and Vercel’s Web Design Guidelines for implementation review. Keep reference imagery in design documentation.

## The first release

A person opening BachatCopilot should be able to answer three questions in a few seconds. How much have I spent? Does anything need my decision? How do I log or check something? Give each question one obvious place. Keep the product name, rupee formatting, bilingual interface, and evidence-backed Bill Check workflow.

The existing Home renders Budget Overview, Budget Cards, Money Flow, category spending, recent activity, upcoming bills and budget proposals. Expense entry, Universal Input, Assistant and All Tools compete for attention. The app already has a ledger, useful reports and functional tools. Most of the first release is moving those capabilities to better destinations. [Home implementation](../frontend/app/dashboard.jsx) · [Workspace and persistence](../frontend/app/workspace.jsx)

## What the reference establishes

The supplied screenshot shows Home. I also opened the read-only public demo and inspected its daily and management destinations. Activity has sort, selection and filters. Inbox groups decisions. Recurring has a list and a calendar. Insights supports period selection and drill-down. Import walks through file selection, column mapping and review. Settings groups preferences by task. The catalog also describes native, account-backed and paid capabilities. A demo screen demonstrates placement and interaction intent. Editing, background delivery, billing and authenticated sync need separate verification. [Web demo](https://web.rizur.app/) · [Public feature catalog](https://rizur.app/features) · [Product overview](https://rizur.app/)

## Desktop layout and mobile behavior

| Area | BachatCopilot design |
|---|---|
| Navigation | A compact left rail with Home, Activity, Inbox and Insights. A second group holds Bills & budgets, Purchase checks and Splits. Settings sits with the workspace identity at the bottom. Show a count only on actionable Inbox items. Collapse the rail to labeled-on-focus icons at intermediate widths. |
| Top bar | Show the destination title, Search and one prominent Add entry button with a method picker. Keep Bill Check one click from Purchase checks and searchable from anywhere. Open search with Ctrl/Cmd+K. Index destinations and the active workspace’s transactions, merchants and cases as those records become available. |
| Home, first row | Put the month’s spending in a full-width summary band, with remaining budget and days left alongside it. Link the remaining budget directly to limits. Show a setup action when a limit is missing. A comparison to usual requires actual comparable history. |
| Home, second row | Put up to three outstanding decisions in the larger column, ordered by urgency, with a link to Inbox. Put ranked category bars in the adjacent column. Selecting a bar opens Activity with the period and category applied. An empty queue collapses to a quiet status line. |
| Home, last row | Show the five latest movements in a compact ledger with dates and aligned amounts. Open the full record on selection. Put the full cash-flow chart, animated Money River, budget grid and calendar in their own destinations. |
| Visual language | Use BachatCopilot’s existing brandmark and a restrained version of its lime accent, ink headings, warm neutral surfaces, narrow dividers and tabular rupee amounts. Reserve color for an action, a category or a meaningful state. Give case review its own side-by-side document and findings layout. |
| Mobile | Use Home, Activity, Add, Inbox and More in bottom navigation. More exposes the full destination list and Settings. Stack Home in reading order. Open entry as a full-height sheet. On a narrow Bill Check screen, let the reviewer switch between the finding and its source without losing the selected line. |
| Navigation behavior | Use full pages for browsing collections and working through cases. Use dialogs for a single focused edit or decision. Preserve filtered lists, focus and scroll when the user returns. Support keyboard navigation, visible focus, 200% zoom, readable Hindi labels, reduced motion and text alternatives for charts. |

## Where every current workflow goes

| Destination | Existing capabilities to carry forward | Build or change |
|---|---|---|
| Add entry | Quick Log, manual expense, SMS paste, voice and review, Universal Input, income form | Open directly into the chosen method. Accept text, audio, receipt, payment screenshot or link. Carry the file and draft across handoffs. Ask whether the user is checking a quote or logging a paid purchase when ambiguous. Keep income directly selectable. |
| Activity | Expenses and income, edit record, ask about expense, split existing expense | Group by date. Add search, filters, selection, filtered total and export. Link back to source, split or bill where an association exists. |
| Inbox | Sample and personal budget proposals with review and dismiss | Start with real outstanding proposals and due records. Later include saved incomplete captures, possible duplicates, unmatched payments and recurring suggestions. Each row has a reason, source and next action. A cleared row disappears everywhere. |
| Insights | Monthly summary, category detail, Money Flow, Money River, contextual assistant | Move historical analysis here. Show period and scope beside totals. Start with available history. Add comparisons and merchant trends as the underlying data supports them. |
| Bills & budgets | Monthly budget setup, category limits and edits, calendar records, detected recurring expenses, savings goals | Provide Budget, Schedule and Goals views. Keep historical recurring detections distinct from future obligations. Put full category budget cards here. Surface due occurrences in Inbox and Home. |
| Purchase checks | Bill Check, Activa replay, synthetic AC/retail/service cases, agreement examples, visual X-ray, spoken quote, revised invoice, payment match, redacted evidence report, Buy Smart, savings history | Give Bill Check and Buy Smart named entry points on one page. Keep the evidence workflow together from quote to outcome. Link a payment-matched outcome to savings history, then offer an explicit goal contribution. Keep demo and live paths labeled. |
| Splits | Standalone or transaction-linked split, exact paise allocation, tracked dues, UPI link, editable reminder, translation, playback, WhatsApp handoff, settlement and undo | Land on outstanding dues with a New split action. Keep paid and outstanding people visible inside each split. Add shared household/group accounts in a later release. |
| Ask Sarvam | Voiced Assistant, personas, daily briefing, translation, speech and reviewed budget proposals | Offer Ask Sarvam from search and in relevant records, categories and Insights. Keep briefing in Insights. Preserve language selection and access prompts. A budget suggestion opens a review with current and proposed limits. |
| Settings & data | English/Hindi UI, content language and persona preferences, demo/personal switch, Access Code and BYOK | Group preferences, access and data management. Add Categories, Merchants and Import as named subpages with direct search shortcuts. Preserve existing access controls and demo behavior. |
| Entry points outside the workspace | Landing page, judge walkthrough, recorded replay and existing hash links | Keep the landing and judge journeys working. Map old hashes to their new destination, including direct links to briefing, replay, tools, goals and savings. The old Tools link can open the searchable destination list. |

## Three journeys to build against

1. **Log a paid receipt.** Add entry → Receipt → Sarvam extraction → review merchant, amount, date and category beside the source → confirm → open the saved Activity row. A second submission of the same receipt offers comparison. A timeout preserves the draft for retry or manual entry.
2. **Check a quote before paying.** Purchase checks → Bill Check → review quote lines and evidence → choose adjustments → compare revised invoice → match payment evidence → save outcome → optionally assign savings to a goal. A quote never increases spending, and a proposed reduction never funds a goal.
3. **Act on a bill.** Home → due item → review the dated occurrence → link an existing payment, record a payment, or skip once → return to Home. Resolving it updates the Inbox count and schedule. Linking an existing payment leaves the ledger total unchanged.

## Reference feature backlog

The phase column identifies the first delivery that can support the workflow. Retain a row even when the feature needs a native client, a new service, or a product decision. These are proposed BachatCopilot implementations. [Rizur feature inventory](https://rizur.app/features) · [Import and export](https://rizur.app/import-and-export-expenses) · [Forwarding workflow](https://rizur.app/email-expense-tracker)

| Phase | Capability family | Deliverable and dependency |
|---|---|---|
| 1 | Workspace and fast access | Responsive shell, one capture action, working navigation, simple search, Home summary, real review items and category-to-ledger drill-down. Preserve existing specialized tools. |
| 2 | Rich capture | Editable multi-entry speech and text, spoken-language preference, partial transcripts where supported, recent-entry reuse, clarifying questions, merchant suggestions, optional receipt/PDF attachment and per-item categories. Validate Sarvam accuracy before exposing streaming or background completion. Keep totals reconciled across line items. |
| 2 | Ledger and cleanup | Expense, income and linked refund types, note tags, amount calculator, suspicious amount checks, missing-field prompts, accent-tolerant search, review status, duplicate comparison and user-controlled merge. Support undo and preserve source references. |
| 2 | Categories and merchants | Stable IDs, nested/custom categories, spending and income groups, reorder/hide, merchant aliases, merge preview and category rules learned from confirmed corrections. Migrate existing category names and preserve stored budget references. |
| 2 | Data portability | CSV, TSV and XLSX intake with column mapping, preview, validation, duplicate handling, grouped import and undo. Export selected or filtered rows and a workspace backup. Preview restore counts before applying. |
| 3 | Deeper insights | Day/week/month/year/custom and payday periods, spend/income/net, usual-to-date comparisons, daily trend/calendar, top merchants, category comparisons and shareable monthly recap with hidden amounts. Require sufficient history for comparisons. |
| 3 | Recurring | Bills, subscriptions and income schedules, trials, variable amounts, service presets, list/calendar, due/paid/skipped occurrence state, repeat suggestions, links to prior payments, price history, monthly commitments, skip follow-ups and reviewed voice edits. Add reminder scheduling and calendar subscriptions when a delivery service exists. |
| 3 | Currency | Preserve original currency and amount, applicable minor units, dated exchange rate or actual charged home amount. Validate aggregation, refunds and imports across currencies before enabling mixed-currency totals. |
| 3 | Privacy and appearance | Hide amounts across summaries, tables, search and exports/previews where requested, with a separate export choice. Add light/dark/system, reduced effects, explicit attachment retention, deletion and local backup controls. Test offline reading and queued edits with recovery. |
| 4 | Household and group sharing | Identity and a synced store, invite/join flow, private-by-default records, shared visibility with or without a split, payer/share balances, reviewed bulk sharing, reviewed voice sharing and owner permissions. Protect personal totals from repayment double counting. |
| 4 | Automated intake and assistant connectors | Private forwarding address, sender and attachment handling, provenance and deduplication. Shared text ingestion and optional external assistant connector with scoped access. BachatCopilot’s own inference uses Sarvam. |
| 4 / native | Device integrations | Home and Lock Screen widgets, tablet layouts, voice shortcuts, Control Center/app shortcuts, Apple Pay automation, end-of-day nudges, biometric locking and platform-protected storage. Track Android notification capture separately as an announced reference feature. |
| Product decision | Account lifecycle and plans | Define sync, device management, account deletion, export, usage limits, free/paid entitlements and ad policy before offering accounts or subscriptions. Keep the current demo, access-code and personal-key paths usable throughout the redesign. |

## Sarvam and money handling

Reuse the existing Saaras speech path, Document AI extraction, Prism classification, structured assistant drafts, Mayura translations and Bulbul speech. A review shows what was extracted and which fields require attention. Keep the source and corrected fields connected. Opening a page, typing in Quick find or viewing a sample should cause zero live model calls. [Existing Sarvam adapters](../backend/app/sarvam) · [Assistant](../backend/bachatcopilot/assistant.py)

The ledger owns amounts, dates, split allocation, payment links and totals. Use integer paise for INR. Save a reviewed entry once using a stable draft or import-row ID. Keep proposals, paid expenses, split repayments, invoice reductions and goal contributions distinct. Stored data belongs to the active demo or personal workspace. [Ledger logic](../backend/bachatcopilot/finance.py) · [Goal state](../frontend/app/savings-goals-state.mjs)

## Implementation order and release checks

| Step | Work in the repo | Ready to ship when |
|---|---|---|
| 1A. Establish the shell | Introduce a destination registry in the workspace. Reuse the existing navigation, session and mutation boundaries. Move long tools into pages, retain focused editors and old hash aliases. Separate the workspace styling from landing and judge styles. | Every old tab and tool resolves from a fresh URL and from search. Back, refresh and Escape behave correctly. Existing sample/personal ledgers, proposals, goals, preferences and splits survive. |
| 1B. Simplify Home | Refactor dashboard composition. Reuse summary and category calculations, recent records and review callbacks. Move Money River and Money Flow into Insights. Move budget cards and the full calendar into Bills & budgets. | Desktop shows one headline figure and a clear next decision. At 390px the summary and Add entry remain easy to reach. Empty, over-budget and no-budget states show accurate labels. Selecting a category opens exactly the rows behind its amount. |
| 1C. Prove the workflows | Wire shared Add entry, quick search, Inbox and Purchase checks through current handlers. Use a single selector for inbox count and Home preview. Start with actionable persistent records. | Manual expense, income, SMS, voice draft, quote review, Buy Smart, split, goal allocation and budget review work from their new locations. Verify Hindi and English, direct links and the demo-to-personal switch. |
| 2. Improve the ledger | Introduce stable entity IDs and versioned migrations before category management, richer capture, import, undo or merges. Add a migration fixture from the current browser state. | Preview and confirm an import, retry it, resolve a duplicate, export filtered rows, then undo the batch. Pre-existing rows and references survive. An ambiguous voice amount stays in review. |
| 3. Extend analysis and schedules | Introduce occurrence IDs, payment associations and period-aware query helpers before building recurring actions and deeper charts. Add currency support as its own migration. | Paying, linking or skipping an occurrence twice leaves consistent totals. February, month boundaries, refunds and incomplete months produce explainable figures. Chart, filtered ledger and export totals reconcile. |
| 4. Add connected services | Deliver identity/sync, permissions, retention and deletion before enabling shared accounts, external capture or cross-device notifications. Scope native clients separately. | Two test accounts see only authorized entries. Replayed uploads and offline retries create one record. Personal and group totals reconcile after settlements. Each integration has a working revocation path. |

Update the existing workspace navigation smoke test for desktop and mobile. Keep the judge walkthrough, backend tests, frontend state tests and production build in the release checks. Add targeted coverage for deep links, old browser data, empty states, repeat submissions and provider failures. Check keyboard focus and screen-reader names in both UI languages. Compare saved record IDs and paise totals before and after migration. [Workspace smoke test](../scripts/test_workspace.py) · [Judge smoke test](../scripts/test_judge.py) · [Existing product roadmap](IMPLEMENTATION_PLAN.md)

**First implementation milestone:** ship 1A–1C as one usable workspace redesign. A user can enter a purchase, answer a pending question, inspect category spending and complete a bill check from the new navigation. The later phases add capabilities independently, with a visible destination only once its workflow works.
