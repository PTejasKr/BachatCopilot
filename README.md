<p align="center">
  <img src="frontend/public/bachatcopilot-mark.png" width="96" alt="BachatCopilot logo" />
</p>

<h1 align="center">BachatCopilot</h1>

<p align="center"><strong>What you spend. What you keep.</strong></p>

<p align="center">A multilingual money diary built with eight Sarvam products. Capture your spending by voice, question charges before paying, track shared expenses and see what remains in your budget.</p>

<p align="center">
  <a href="https://bachatcopilot-43vn.onrender.com/app?demo=1"><strong>Try the app ↗</strong></a> ·
  <a href="https://bachatcopilot-43vn.onrender.com/judge"><strong>60-second judge demo ↗</strong></a> ·
  <a href="frontend/public/landing/tour.mp4">Product tour</a> ·
  <a href="#sarvam-architecture">Sarvam architecture</a>
</p>

<!-- YouTube walkthrough: replace the empty destination when the video is uploaded. -->
<!-- [Watch the full submission video]() -->

<p align="center">
  <img alt="Document AI" src="https://img.shields.io/badge/Document%20AI-reads%20bills-C66B32?style=flat-square" />
  <img alt="Prism" src="https://img.shields.io/badge/Prism-classifies%20charges-C66B32?style=flat-square" />
  <img alt="Sarvam 105B" src="https://img.shields.io/badge/Sarvam%20105B-reasoning-C66B32?style=flat-square" />
  <img alt="Saaras" src="https://img.shields.io/badge/Saaras-voice%20input-C66B32?style=flat-square" />
  <img alt="Dictate" src="https://img.shields.io/badge/Dictate-expense%20batches-474A50?style=flat-square" />
  <img alt="Token Factory" src="https://img.shields.io/badge/Token%20Factory-merchant%20matching-474A50?style=flat-square" />
  <img alt="Mayura" src="https://img.shields.io/badge/Mayura-translation-474A50?style=flat-square" />
  <img alt="Bulbul" src="https://img.shields.io/badge/Bulbul-voice%20output-474A50?style=flat-square" />
</p>
<p align="center">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-111111?style=flat-square&logo=nextdotjs" />
  <img alt="React 19" src="https://img.shields.io/badge/React-19-087EA4?style=flat-square&logo=react&logoColor=white" />
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" />
  <img alt="Python 3.11+" src="https://img.shields.io/badge/Python-3.11%2B-3776AB?style=flat-square&logo=python&logoColor=white" />
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white" />
  <img alt="Public zero-key demo" src="https://img.shields.io/badge/Demo-no%20key%20required-16866B?style=flat-square" />
</p>

<p align="center">
  <a href="https://bachatcopilot-43vn.onrender.com/app?demo=1"><img src="docs/demo/readme/showcase.webp" alt="Five BachatCopilot mobile screens showing receipt capture, voice review, home, Ask Sarvam and UPI split" width="100%" /></a>
</p>

<p align="center"><strong>Sarvam Year-End Hackathon · Save More Money</strong></p>

## Why BachatCopilot

Money decisions are scattered across handwritten estimates, verbal quotes, UPI alerts and shared payments. A household needs a way to understand those charges, record spending without typing every detail and follow up when an amount changes.

BachatCopilot connects those interactions in a single workspace, with a review step before financial records change.

| Capability | What you can do |
|---|---|
| Bill Check | Read a quote, inspect the source of a charge, compare reference prices and draft a counter-offer. |
| Voice capture | Turn one conversation into reviewed expense drafts, with an optional merchant suggestion. |
| Ask Sarvam | Ask about spending, inspect proposed actions, choose language and tone, and listen to replies. |
| Invoice reconciliation | Compare revised bills, check supplied payment evidence and export a redacted report. |
| Budget and cash flow | Review spending, income, budgets, activity, recurring payments and insights. |
| UPI and groups | Split bills, track pending shares, prepare reminders and record settlements. |

## Try it in 60 seconds · for judges

Start without an account or API key. The samples use prepared data and recorded results. For a fresh scan or conversation, [connect Sarvam](#live-access-and-storage).

| Open a sample | What to try | Expected result |
|---|---|---|
| [One voice note](https://bachatcopilot-43vn.onrender.com/app?demo=1&capture=dictate#voice) | Select **Try three-expense sample**. Review chai, lunch and an auto ride. | ₹80 + ₹240 + ₹160 becomes three editable expenses totalling **₹480**. |
| [Merchant matching](https://bachatcopilot-43vn.onrender.com/app?demo=1&capture=merchant-match#voice) | Select **Check for a match** on “Swiggy order”. | The app suggests **Swiggy**. You choose which name to save. |
| [Activa estimate](https://bachatcopilot-43vn.onrender.com/app?demo=1#xray-replay) | Inspect the grip cover and optional polish. Play the counter-offer. | A **₹1,154** quote becomes an **₹804** proposal. |
| [UPI split](https://bachatcopilot-43vn.onrender.com/app?demo=1#split) | Split ₹360 equally between two people. Track the other share. | A **₹180** reminder is ready to review. Settlement can be undone. |

## How a rider can question ₹350

The Activa replay shows why it helps to keep the source document beside the model output. The grip cover has a part number, so the rider can ask about a specific price.

| Charge | Evidence | Adjustment |
|---|---|---:|
| Type 2 grip cover | The estimate says ₹154. The [Honda catalogue entry](corpus/two_wheeler.json) for `08301K0PH01` says ₹54. | −₹100 |
| Cosmetic polish | The rider can decline the optional service. | −₹250 |
| Miscellaneous workshop fee | The ₹100 fee needs an explanation. It stays in the calculation. | ₹0 |

**₹1,154 − ₹100 − ₹250 = ₹804.** The ₹350 difference is a proposed saving. The revised invoice and payment evidence tell us what happened next.

> Estimate के लिए धन्यवाद। Honda की list में part 08301K0PH01 की कीमत ₹54 प्रति piece है। कृपया cosmetic polish हटा दीजिए। कृपया total ₹804 कर दीजिए।

[Recorded response and model trace](fixtures/replays/activa-service.json) · [Hear the English offer](fixtures/replays/activa-service.mp3) · [Calculation rules](backend/bachatcopilot/bills.py)

## App flow

~~~mermaid
flowchart TD
    A["Add an expense or check a bill"] --> B["Voice, receipt or bank alert"]
    A --> C["Written estimate and spoken quote"]
    B --> D["Review merchant, amount and category"]
    D --> E["Save approved entries"]
    E --> F["Activity, budgets and insights"]
    C --> G{"Same work, parts and taxes?"}
    G -->|Unclear| H["Ask for clarification"]
    H --> C
    G -->|Yes| I["Review charges and draft an offer"]
    I --> J["Compare the revised invoice"]
    J --> K{"Payment evidence confirmed?"}
    K -->|No| L["Keep under review"]
    K -->|Yes| M["Record the comparison once"]
    M --> N["Export redacted evidence"]
    M -->|Reduction only| O["Allocate to a savings goal"]
~~~

## Screens

The screenshots come from the current app's sample workspace. The animated tiles cycle through these actual captures.

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/demo/readme/phone-dashboard.webp" width="230" alt="Home in BachatCopilot" /><br/><sub><strong>Home</strong> · See today’s spending and what remains.</sub></td>
    <td align="center" width="33%"><img src="docs/demo/readme/phone-voice.webp" width="230" alt="Voice review in BachatCopilot" /><br/><sub><strong>Voice review</strong> · Confirm amount, merchant and date.</sub></td>
    <td align="center" width="33%"><img src="docs/demo/readme/phone-assistant.webp" width="230" alt="Ask Sarvam in BachatCopilot" /><br/><sub><strong>Ask Sarvam</strong> · Speak or type, then approve changes.</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/demo/readme/phone-receipt.webp" width="230" alt="Receipt in BachatCopilot" /><br/><sub><strong>Receipt</strong> · Preview a sample PDF before review.</sub></td>
    <td align="center" width="33%"><img src="docs/demo/readme/phone-intake.webp" width="230" alt="Bank SMS in BachatCopilot" /><br/><sub><strong>Bank SMS</strong> · Extract transaction details.</sub></td>
    <td align="center" width="33%"><img src="docs/demo/readme/phone-activity.webp" width="230" alt="Activity in BachatCopilot" /><br/><sub><strong>Activity</strong> · Inspect individual entries.</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/demo/readme/phone-budgets.webp" width="230" alt="Budgets in BachatCopilot" /><br/><sub><strong>Budgets</strong> · Track spending limits.</sub></td>
    <td align="center" width="33%"><img src="docs/demo/readme/phone-recurring.webp" width="230" alt="Recurring in BachatCopilot" /><br/><sub><strong>Recurring</strong> · See scheduled expenses.</sub></td>
    <td align="center" width="33%"><img src="docs/demo/readme/phone-insights.webp" width="230" alt="Insights in BachatCopilot" /><br/><sub><strong>Insights</strong> · Review spending patterns.</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/demo/readme/phone-split.webp" width="230" alt="UPI split in BachatCopilot" /><br/><sub><strong>UPI split</strong> · Track everyone’s share.</sub></td>
    <td align="center" width="33%"><img src="docs/demo/readme/capture.gif" width="230" alt="Capture tour in BachatCopilot" /><br/><sub><strong>Capture tour</strong> · Voice, receipt and SMS.</sub></td>
    <td align="center" width="33%"><img src="docs/demo/readme/workspace.gif" width="230" alt="Workspace tour in BachatCopilot" /><br/><sub><strong>Workspace tour</strong> · Home, assistant, budgets and UPI.</sub></td>
  </tr>
</table>

## Sarvam architecture

The Next.js workspace sends selected inputs to FastAPI. Eight Sarvam products handle language, documents and speech. The application calculates amounts in integer paise and asks for approval before saving changes.

~~~mermaid
flowchart TD
    A["Estimate"] --> B["Document AI"]
    B --> C["Prism"]
    B --> D["Sarvam 105B"]
    C --> E["Price checks and bill arithmetic"]
    D --> E
    F["Quick voice entry"] --> G["Saaras"]
    G --> D
    H["Multi-expense note"] --> I["Dictate"]
    I --> J["Expense drafts"]
    D --> J
    J -->|Optional| K["Token Factory"]
    K --> L["Review merchant and amounts"]
    J --> L
    L -->|Approve| M["Ledger"]
    E --> N["Counter-offer"]
    N -->|Translate| O["Mayura"]
    O --> P["Review wording and amounts"]
    N --> P
    P -->|Listen| Q["Bulbul"]
    classDef sarvam fill:#ffead6,stroke:#b96026,color:#432407
    class B,C,D,G,I,K,O,Q sarvam
~~~

| Product | Role in BachatCopilot | Source |
|---|---|---|
| Document AI | Extracts amounts and coordinates so Bill Check can highlight the original charge. | [Extraction](backend/app/sarvam/extract.py) |
| Sarvam Prism | Classifies charges with confidence scores. Application rules determine eligible adjustments. | [`sarvam-prism`](backend/app/sarvam/prism.py) |
| Sarvam 105B | Maps item descriptions, structures spoken expenses, drafts offers and answers budget questions. | [`sarvam-105b`](backend/app/sarvam/llm.py) |
| Saaras | Transcribes up to 30 seconds of code-mixed speech. | [`saaras:v4`](backend/bachatcopilot/assistant.py) |
| Dictate | Turns one multi-purchase note into individual drafts for review. | [`dictate-v1`](backend/bachatcopilot/assistant.py) |
| Token Factory | Compares merchant names using embeddings. A weak match or close tie produces no suggestion. | [`embeddinggemma-2`](backend/bachatcopilot/merchant_match.py) |
| Mayura | Translates wording while the app protects payment details with placeholders. | [`mayura:v1`](backend/bachatcopilot/translation.py) |
| Bulbul | Reads offers, replies and reminders aloud. Speech excludes the UPI link. | [`bulbul:v4-flash`](backend/app/sarvam/tts.py) · [`bulbul:v3`](backend/bachatcopilot/reminders.py) |

**Language support.** The workspace has English and Hindi interfaces. Selected explanations and reminders can be translated into Hindi, Telugu, Tamil, Marathi and Bengali. [Ask Sarvam](https://bachatcopilot-43vn.onrender.com/app?demo=1#assistant) also offers chat language, tone and voice controls.

## Verify the savings

The [guided Bill Check demo](https://bachatcopilot-43vn.onrender.com/judge) uses **three synthetic cases separate from the Activa replay**. It works without live provider calls.

1. Choose **Scooter repair**. Under **Question charges**, select each flagged line to see its source image.
2. Compare the revision, inspect the sample payment and select **Confirm sample payment match**.
3. Select **Save to demo history**, then **Save again**. The case count should remain one.
4. Allocate the reduction to the emergency fund and download the redacted report. Repeat with the other cases.

| Sample | Estimate | Invoice | Reduction |
|---|---:|---:|---:|
| Scooter repair | ₹1,681.50 | ₹1,324.50 | ₹357.00 |
| AC service | ₹3,325.00 | ₹3,175.00 | ₹150.00 |
| Retail invoice | ₹291.35 | ₹303.15 | −₹11.80 |
| **Net** | **₹5,297.85** | **₹4,802.65** | **₹495.20** |

The retail invoice increased, so it cannot fund a savings goal. A match checks the evidence supplied by the user. It cannot independently verify a bank transaction.

[Original fixtures](fixtures/phase1-validation/expected.json) · [Revisions](fixtures/phase1-validation/revised-expected.json) · [Browser regression test](scripts/test_judge.py)

## Run locally

Install Git, Python 3.11+, Node.js 20.9+ and npm. The following commands use PowerShell.

**Terminal 1 · FastAPI**

~~~powershell
git clone https://github.com/oyelurker/BachatCopilot.git
cd BachatCopilot
$env:PYTHONUTF8 = "1"
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn bachatcopilot.api:app --app-dir backend --host 127.0.0.1 --port 8000
~~~

**Terminal 2 · Next.js** — open a second terminal in the cloned repository root. The frontend runs Python to generate sample data before starting.

~~~powershell
$env:PYTHONUTF8 = "1"
$env:Path = "$PWD\.venv\Scripts;$env:Path"
cd frontend
npm ci
npm run dev
~~~

Open [the workspace](http://localhost:3000/app?demo=1), [the guided demo](http://localhost:3000/judge) or [email sign-in](http://localhost:3000/app?account=signin). Next.js forwards API calls to FastAPI on port 8000.

### Live access and storage

- **Instant Demo** uses a separate sample workspace. No Sarvam key is required.
- **Live features** can use your own key or a host access code under **Settings → AI and privacy**. Keys and codes stay in the current tab. Live calls send relevant inputs to the backend and Sarvam. Merchant matching sends the entered name and candidate names on request.
- **Host-funded access** requires `SARVAM_API_KEY` and `APP_ACCESS_CODE` in the backend environment. Keep credentials out of source control. See the [environment template](.env.example).
- **Accounts and sharing** use local SQLite by default. Set `BACHAT_SHARING_DB` for a persistent SQLite path or `BACHAT_DATABASE_URL` for PostgreSQL. Signed-in users can restore private data across devices. Group members can see shared bill history, including bills posted before they joined.
- **Settings → Your data** supports reviewed CSV imports, CSV exports and JSON backups. Email verification and password recovery still require a mail integration.

[Storage implementation](backend/bachatcopilot/sharing.py) · [Deployment guide](docs/DEPLOYMENT.md)

## Verification

With both servers running, use a third PowerShell terminal at the repository root.

~~~powershell
$env:PYTHONUTF8 = "1"
$env:Path = "$PWD\.venv\Scripts;$env:Path"
python -m pytest -q backend/tests
$tests = (Get-ChildItem frontend/app -Filter '*.test.mjs').FullName
node --test $tests
python -B scripts/smoke_release.py --base-url http://localhost:3000
~~~

For a production build, stop the development server and run `npm run build` in Terminal 2. Run `npm start` there to serve the build.