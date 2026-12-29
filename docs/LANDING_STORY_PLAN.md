# BachatCopilot landing page plan

## A Saturday in rupees

For someone who has just been handed a bill and has ten seconds to decide what to ask. Start there. Then follow the same person through lunch with a friend and the evening check on what is left for the month.

**Primary action** — Try the ₹1,154 example. Open the existing recorded Activa Bill Check directly. Label it “Sample estimate · No key needed”. Keep “Explore demo” as a quiet link. Keep sign-in available in the header. Move the guided /judge walkthrough to the footer. Preserve existing deep links and account flows.

**Scope** — Public landing page only. Proposed copy and art direction for review. No app redesign, new financial logic or live API calls on scroll.

## Reference map

| Look here | What to study | What to make for BachatCopilot |
|---|---|---|
| [Rupya opening](https://rupya.site/) | Near-black stage, oversized serif on the left, dimensional rupee and small credit slip on the right | Give that space to a scooter key resting on a folded estimate. The handwritten total is the focal point. |
| [Rupya receipt scene](https://rupya.site/#adds-up) | Different paper stocks enter from the edges around a short central line | Unfold one estimate. Keep its creases and ink visible as the camera moves to a single charge. |
| [Rupya voice scene](https://rupya.site/#say-it) | Time label, food illustration and a phone caught mid-action | Use a steel lunch plate and a cropped Quick Log panel showing an editable expense. |
| [Rupya group trip](https://rupya.site/#groups) | Boarding pass behind the phone ties the interface to the trip | Let the same lunch token peek out behind the split and reminder. |
| [Rupya salary month](https://rupya.site/#salary-month) | The narrative pauses for readable numbers | End with the real sample Overview balance, then let people explore Money River. |
| [Rizur voice walkthrough](https://rizur.app/#how-it-works) | Plain opening phrase, italic payoff, three numbered screenshots | Give Bill Check three steps. Show the evidence before the suggested reply. |
| [Rizur tour](https://rizur.app/#tour) and [features](https://rizur.app/#features) | Short promises paired with specific product states | Use a compact, optional tour for deeper tools. Choose the number of screens based on what is worth showing. |

## Scroll storyboard and draft copy

### 01 · Saturday, 10:15 am · At the garage

# Before you pay, *take a second look.*

“BachatCopilot checks your estimate against published prices and helps you ask for a better quote.”

Left 45% holds the headline, two lines of copy and the demo action. Right 55% holds the original key and estimate composition. A small pencil circle draws around ₹1,154 once. Keep the total readable without movement. Header holds the brand, How it works, Inside the app, FAQ and Sign in.

### 02 · 10:16 am · The line worth asking about

## ₹154 for a grip cover. *Honda lists ₹54.*

“Same Type 2 grip cover. A ₹100 difference worth asking about.”

Bring the paper to the centre. Give the visitor a moment to spot the line, then underline it and reveal the linked Honda reference alongside. Use the same source as the replay. Offer “Show price reference” and a visible way to skip straight to the reply. No accusation of overcharging.

### 03 · 10:17 am · Back at the counter

## Found the difference. *Now what do I say?*

Show three real crops in reading order, each with a short caption. On desktop these sit on one warm paper spread. On mobile stack them vertically.

1. **The estimate** — ₹1,154 quoted for the service.
2. **The checks** — Highlight the grip cover and show the other adjustments from the full replay. Link to the breakdown.
3. **The reply** — “I saw the grip cover listed at ₹54. Could we check that price and go over the optional items?” This is draft editorial copy. Use the recorded wording when displaying the app itself.

Set ₹804 in large type with “Suggested counter-offer”. Show “₹350 potential saving across the full estimate” beside it. The grip cover explains ₹100 only. If the complete breakdown cannot be displayed, keep the ₹804 example inside the replay. Never animate the budget going up. Actual savings require the amount paid.

### 04 · 1:20 pm · Lunch for two

## “Lunch, three sixty.” *Ready to review.*

“Say what you spent, paste a payment message or type it in. Check the details before you save.”

A steel thali replaces the key. A short waveform resolves into Lunch · ₹360 · Food, with Review and Save visible. Make this an illustrative example using a prepared sample. Do not request microphone access. Offer input tabs only if each reveals a distinct, working preview.

### 05 · 1:25 pm · You picked up the bill

## One lunch. *Two shares of ₹180.*

“You paid ₹360. BachatCopilot keeps track of the ₹180 your friend owes you and drafts a reminder.”

Keep the lunch slip in place. Split the amount visually into two equal columns. Reveal a message preview, “Hey, your share of lunch was ₹180. Can you send it when you get a chance?” Let visitors switch between English and Hindi using reviewed templates. Show Pending → Mark settled → Undo in a resettable sample. No message is sent. Record the expense once. Tracking a share is a separate action and settlement does not change the spending balance.

### 06 · 8:40 pm · Back home

## The day’s done. *What’s left this month?*

“See what you can still spend and where the rest went.”

Open up the layout to a wide Overview. Show the sample balance before and after the saved ₹360 lunch using the same ledger calculation as the app. Keep ₹180 pending separate. Do not assume the garage price was accepted or paid. Use Money River below the number as an optional detail. End the story here.

### 07 · Explore at your own pace

## A closer look. *One screen at a time.*

Offer a small accessible gallery of real screens with descriptive tabs. “Ask a question” shows Assistant, “Check a category” shows Budgets, “Follow the money” shows Money River and “See what’s due” shows Bills. Provide arrows and keyboard controls. No autoplay. Keep Sarvam credits and model details in a disclosure below the tour.

Close with answers about published references, potential versus actual savings, sample versus live access, account storage and what gets sent for processing. Use the current account and device rules. Avoid blanket browser-only claims. Live AI requires an access code or Sarvam key.

## Got a bill in hand? *Start with ours.*

Repeat “Try the ₹1,154 example” with the folded paper and key, now tucked into the footer.

## Visual direction

- Use warm ink #12110F, paper #F6F0E4 and graphite #302E29. Reserve existing lime #A9EB46 for actions and highlights on dark surfaces. Use dark ink for accessible text on paper. Keep the app screenshots in their actual theme.
- Try Instrument Serif for display with italic emphasis and Geist for navigation, numbers and body copy. Verify ₹ and Indian-language glyphs with a suitable fallback. Use 76–96 px desktop headings and 42–52 px mobile, adjusted for wrapping.
- Commission or create original artwork with one consistent overhead light, tactile edges and believable shadows. Assets needed are a service estimate based on the anonymised replay, scooter key, metal thali, lunch token and pencil marks. Keep critical values and citations as selectable text.
- Alternate wide dark scenes with one light comparison spread. Leave generous negative space. Avoid a grid of equal feature boxes. Reuse objects between related moments so each change of scene is intentional.
- Use native scroll. A short sticky desktop sequence may carry the paper from total to line item. On small screens put headline and action first, then full-width art and readable crops. No forced swiping, pinned mobile sections or scroll locking. Reduced motion shows the completed states.

## Implementation sequence for a later build

1. **Prove the opening.** Sketch 1440 px and 390 px frames for the first three scenes. Check the price source, full calculation, exact replay copy and CTA destination against the existing demo. Ask five people what ₹350 represents and what the button opens. Revise if anyone thinks the saving is guaranteed.
2. **Prepare the assets.** Capture actual product states with sanitised sample data. Create original transparent artwork and static fallbacks. Create a consistent ₹360 lunch example since the existing landing example uses ₹240. Keep demo calculations isolated from personal data.
3. **Build the reading experience first.** In frontend/app/page.jsx preserve AccessGate, sign-in and demo handlers. Reorder the current sections, simplify the header and replace the generic opening phone sequence. Scope styles to frontend/app/landing.css. Reuse Overview and Money River. Check the installed Next.js guidance before coding.
4. **Add motion and interaction.** Layer in the pencil reveal, price comparison, review and split sample. Load later images and charts on demand. Keep the main action usable before animation starts and provide a static fallback for every scene.
5. **Verify before release.** Test at 360, 390, 768 and 1440 px, keyboard-only and reduced motion. Verify the demo opens without credentials, sign-in and /judge remain reachable, no live request fires on scroll, the ledger changes once and settlement stays independent. Target mobile LCP ≤2.5 s and CLS ≤0.1. Measure demo opens and completed replays if analytics are available, without collecting bill contents.

**Decision for review** — Lead with Bill Check for first-time visitors. The wider budget story earns its place by answering what happened after the day’s spending. If the primary audience is returning account holders, keep a direct workspace shortcut in the header.
