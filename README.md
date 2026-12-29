<div align="center">

# BachatCopilot

**What you spend. What you keep.**

Sarvam Year-End Hackathon · Save More Money

[**Open the demo**](https://bachatcopilot-43vn.onrender.com/app?demo=1) · [**Check a bill**](https://bachatcopilot-43vn.onrender.com/judge) · [Watch the product tour](frontend/public/landing/tour.mp4)

</div>

BachatCopilot is a multilingual money diary for Indian households. Speak several expenses in one go, check a handwritten estimate before you pay, or ask how much you can spend today. You review each proposed change before it reaches your ledger.

| [Home](https://bachatcopilot-43vn.onrender.com/app?demo=1#dashboard) | [Voice review](https://bachatcopilot-43vn.onrender.com/app?demo=1#voice) | [Ask Sarvam](https://bachatcopilot-43vn.onrender.com/app?demo=1#assistant) |
| :---: | :---: | :---: |
| [![Home in the sample workspace](frontend/public/landing/screen-dashboard.webp)](frontend/public/landing/screen-dashboard.webp) | [![Voice review in the sample workspace](frontend/public/landing/screen-voice.webp)](frontend/public/landing/screen-voice.webp) | [![Ask Sarvam in the sample workspace](frontend/public/landing/screen-assistant.webp)](frontend/public/landing/screen-assistant.webp) |

[Try the samples](#try-the-samples) · [App flow](#app-flow) · [Sarvam architecture](#sarvam-architecture) · [Run locally](#run-locally) · [Verification](#verification)

## Try the samples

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

<details>
<summary><strong>Explore the workspace · seven more mobile screenshots</strong></summary>

| [Receipt](https://bachatcopilot-43vn.onrender.com/app?demo=1#receipt) | [Bank SMS](https://bachatcopilot-43vn.onrender.com/app?demo=1#intake) | [Activity](https://bachatcopilot-43vn.onrender.com/app?demo=1#activity) |
| :---: | :---: | :---: |
| [![Receipt in the sample workspace](frontend/public/landing/screen-receipt.webp)](frontend/public/landing/screen-receipt.webp) | [![Bank SMS in the sample workspace](frontend/public/landing/screen-intake.webp)](frontend/public/landing/screen-intake.webp) | [![Activity in the sample workspace](frontend/public/landing/screen-activity.webp)](frontend/public/landing/screen-activity.webp) |

| [Budgets](https://bachatcopilot-43vn.onrender.com/app?demo=1#budgets) | [Recurring payments](https://bachatcopilot-43vn.onrender.com/app?demo=1#recurring) | [Insights](https://bachatcopilot-43vn.onrender.com/app?demo=1#insights) |
| :---: | :---: | :---: |
| [![Budgets in the sample workspace](frontend/public/landing/screen-budgets.webp)](frontend/public/landing/screen-budgets.webp) | [![Recurring payments in the sample workspace](frontend/public/landing/screen-recurring.webp)](frontend/public/landing/screen-recurring.webp) | [![Insights in the sample workspace](frontend/public/landing/screen-insights.webp)](frontend/public/landing/screen-insights.webp) |

[View the UPI split screen](frontend/public/landing/screen-split.webp) · [Browse all ten screens](https://bachatcopilot-43vn.onrender.com/#screens)

</details>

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