# Workspace screenshot references

Use the [tab-by-tab plan](../../WORKSPACE_REDESIGN.md) for the delivery order and expanded references, including Voice, Receipt, Manual, Activity controls, Inbox updates, Recurring calendar, group detail and Settings sections. The table below records the earlier layout decisions.

Captured from the [Rizur public demo](https://web.rizur.app/) using its sample workspace in dark mode. Desktop captures use a 1440 × 960 viewport. Mobile Home uses a 390 × 844 viewport in a desktop browser. The supplied image is a separate reference at its original size. Each screenshot shows the top of the viewport so the hierarchy and visible actions can be compared at a glance.

## Start with Home

Open the [supplied Home screenshot](home-supplied.png), [desktop Home](home-desktop.png), and [mobile Home](home-mobile.png) alongside the [existing BachatCopilot overview capture](../../../output/workspace-live-overview.png). The desktop reference gives one spending figure prominence and puts due decisions immediately below it. On mobile, the spending figure and first due decision survive the narrower width. For BachatCopilot, keep that reading order and let the existing category rows take people straight to their ledger.

## Reference by decision

| Screenshot | What to look at | Decision for BachatCopilot |
|---|---|---|
| [Activity](activity-desktop.png) | Day headings, consistent amount alignment and a secondary summary beside the ledger | Keep rows scannable. Put split, source evidence and assistant actions in the selected record. |
| [Inbox](inbox-desktop.png) | Review items grouped by the question the person needs to answer | Label the reason and give each item one clear next step. Derive Home’s preview from the same pending records. |
| [Insights](insights-desktop.png) | Period controls sit above summaries and detailed charts | Give Money Flow and Money River a dedicated analysis page. Keep scope visible when drilling down. |
| [Recurring](recurring-desktop.png) | Due items lead, later occurrences follow and monthly commitment sits beside the list | Separate detecting a pattern, scheduling a bill and confirming its payment. |
| [Sharing](sharing-desktop.png) | A small collection of groups and clear settlement status | Lead our Splits screen with outstanding dues. Keep reminder and settlement actions inside the relevant split. |
| [Categories](categories-desktop.png) | Grouped categories with management controls | Put configuration in Settings. Make a category click on Home open spending detail. |
| [Merchants](merchants-desktop.png) | A searchable collection with counts and totals | Give merchant cleanup its own destination when aliases and merge preview are ready. |
| [Import](import-desktop.png) | A single file action and visible progress through the steps | Keep upload, mapping, review and commit sequential. Show validation at the affected step. |
| [Settings](settings-desktop.png) | Preferences grouped by purpose | Keep language, Sarvam access mode and workspace switching easy to find. |

## Review the redesign

1. Compare the proposed first viewport against its reference. Identify the primary figure or decision, its action, and where secondary detail lives. For Home, move repeated monthly totals and expanded analytics to their relevant destinations.
2. Capture the implementation at both reference sizes using sample records, then check an empty personal workspace. Verify the main action, an over-budget amount and a long Hindi label. Check that the mobile Add action and selected row remain reachable.
3. Walk from a category to its entries, from an Inbox decision back to Home, and from a quote to its source evidence. Confirm browser Back restores the relevant context. Use the installed Web Design Guidelines skill to review keyboard access, focus, forms and responsive behavior.
