# Deploy BachatCopilot

The [Render Blueprint](../render.yaml) deploys the existing Next.js frontend and FastAPI backend as one Docker web service. Next.js serves the public port and forwards API traffic to FastAPI on loopback. The /healthz route checks that both processes are responding.

## Publish a preview

1. Push the deployment files to the GitHub branch you want to publish.
2. In your Render workspace, create a Blueprint from that branch and review the service plan before applying it. See the [Render Blueprint reference](https://render.com/docs/blueprint-spec).
3. Start with Instant Demo and BYOK. To enable Access Code mode, set SARVAM_API_KEY and APP_ACCESS_CODE together in the service's environment settings. Share the access code privately. Keep API keys out of Git, chat, and screenshots.
4. Open the generated HTTPS URL in a fresh browser. Check /healthz, Instant Demo, and the live fixture walkthrough in [the teammate handoff](../pre_collab.md).

Use one service instance for this preview. In-progress scan and payment state is in memory and expires. Savings history stays in the current browser. A new deployment or service restart can end an outstanding scan, so finish comparison and export before restarting.

## Enable hosted accounts

Use the same Render workspace and region as the web service. Create a PostgreSQL database and set `BACHAT_DATABASE_URL` to its **internal database URL** in the web service’s environment, then deploy. The app creates its tables on first use. Open `/app?account=register` and verify registration, sign-in, and saving an entry. The demo and judge walkthrough are available independently of account storage.

For the judging window, Render Free Postgres can pair with the existing free web service. It expires after 30 days. [Render Free plan limits](https://render.com/docs/free)

For a SQLite deployment, set `BACHAT_SHARING_DB` to a database file on a persistent disk. Local developers can continue to use the existing SQLite file. Switching stores does not migrate existing records.

## Build locally with Docker

~~~powershell
docker build -t bachatcopilot-preview .
docker run --rm -p 10000:10000 bachatcopilot-preview
~~~

Open [the local container preview](http://127.0.0.1:10000/app). The /healthz route should return an OK status.
