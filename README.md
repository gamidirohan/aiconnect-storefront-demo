# TensorPass AI Connect storefront demo

A mini e-commerce storefront with an AI shopping assistant built on [TensorPass AI Connect](https://github.com/tensorpass/aiconnect). The assistant answers on the visitor's own AI account and calls tools on a mock MCP server.

| Folder | What it is |
| --- | --- |
| [`frontend/`](frontend) | React 19 + Vite storefront. Uses `@tensorpass/aiconnect` and `@tensorpass/aiconnect-react` (`AiChatPopup`). Deploys to Cloudflare Pages or Vercel. |
| [`mcp-server/`](mcp-server) | Stateless MCP server over Streamable HTTP at `/mcp`, running on Cloudflare Workers. Mock data lives in memory. |

## Tools

| Tool | Type | What it does |
| --- | --- | --- |
| `search_products` | read | Search by keyword, category, max price, stock. |
| `check_availability` | read | Stock check for a product and quantity. |
| `get_order_status` | read | Status, items and tracking. Needs order id and the email on the order. |
| `cancel_order` | write | Cancels a `processing` order, in two steps (below). |

Mock customers: `alex@example.com` (ORD-1001 processing, ORD-1002 shipped), `sam@example.com` (ORD-1003 delivered, ORD-1004 processing), `jo@example.com` (ORD-1005 cancelled).

### How `cancel_order` is confirmed

1. **Preview.** Call with `order_id` and `email`. Nothing changes. The server returns the order summary, refund amount and a `confirmation_token`: an HMAC-signed value bound to that order and email, valid 5 minutes. It needs no shared storage, so it works across Worker isolates.
2. **Commit.** Call again with the token. The server cancels only if the token is valid, unexpired and for the same order and email. A missing, forged, expired or other-order token is rejected and nothing changes.

The frontend adds a second gate. Its `approval` policy lets step 1 run, and shows an Approve / Decline card before step 2. The server check does not depend on the page, so a client that skips the card still cannot cancel in one call.

A token proves the call followed a preview. It does not prove a human clicked Approve. For production, add the SDK's approval tokens (`verify` or `cosign` rules, `@tensorpass/aiconnect/approval-token`) and real customer authentication.

## Run locally

Needs Node.js 20+ and a browser with [AI Wallet](https://tensorpass.app/wallet) or the TensorPass app, with one AI account connected.

```bash
npm run install:all

# 1. MCP server on http://localhost:8787/mcp
cp mcp-server/.dev.vars.example mcp-server/.dev.vars   # then set CONFIRM_SECRET
npm run dev:mcp

# 2. Storefront on http://localhost:5173 (second terminal)
cp frontend/.env.example frontend/.env.local            # then set VITE_TENSORPASS_SITE_KEY
npm run dev:web
```

Get a site key (free, signs you in via the browser): `npx @tensorpass/aiconnect site-key localhost`. Keys work on `localhost` at any port.

Checks:

```bash
npm test            # MCP server tests (tools, CORS, confirmation flow)
npm run typecheck
npm run build       # frontend production build
```

Quick check of the endpoint:

```bash
curl -s localhost:8787/mcp -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## Environment variables

**`frontend`** (public, bundled into the browser build):

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_TENSORPASS_SITE_KEY` | yes | `tpk_...` key for your domain. Without it, free answers and sign in are off and the SDK warns in the console. |
| `VITE_MCP_URL` | yes in production | Full URL of the MCP endpoint, for example `https://tensorpass-demo-mcp.<account>.workers.dev/mcp`. Defaults to `http://localhost:8787/mcp`. |

**`mcp-server`** (Worker):

| Variable | Kind | Description |
| --- | --- | --- |
| `CONFIRM_SECRET` | secret | 32+ character random string that signs confirmation tokens. Without it `cancel_order` refuses to run. |
| `ALLOWED_ORIGINS` | var | Comma-separated browser origins allowed to call `/mcp` (your storefront URL), or `*`. Other origins get 403. Set in `wrangler.toml`. |

## Deploy

Deploy the MCP server first, because the frontend build needs its URL.

### 1. MCP server on Cloudflare Workers

```bash
cd mcp-server
npx wrangler login
openssl rand -base64 48 | npx wrangler secret put CONFIRM_SECRET
npx wrangler deploy
```

Note the printed URL. Your endpoint is `https://<name>.<account>.workers.dev/mcp`. After the frontend is live, set `ALLOWED_ORIGINS` in `wrangler.toml` to its origin (for example `https://shop.pages.dev`) and run `npx wrangler deploy` again.

State is per Worker isolate and resets on cold start. To persist it, replace `src/data.ts` with D1, KV or a Durable Object.

Other hosts: `src/index.ts` exports `handle(request, env)`, a standard `Request` to `Response` function. It runs on any runtime with Web Crypto and `fetch` types, including AWS Lambda behind a function URL with a thin adapter. This repo ships only the Workers setup.

### 2. Frontend on Cloudflare Pages

Create a Pages project from this repository with:

- Root directory: `frontend`
- Build command: `npm run build`
- Output directory: `dist`
- Environment variables: `VITE_TENSORPASS_SITE_KEY`, `VITE_MCP_URL`

Or from the CLI: `cd frontend && npm run build && npx wrangler pages deploy dist`.

### 2 (alt). Frontend on Vercel

Import the repository and set the root directory to `frontend`. Vercel detects Vite (`vercel.json` pins the settings). Add the two environment variables for Production, then redeploy so they reach the build.

### 3. Publish the site key line (optional)

So the TensorPass app can list your site in Explore, serve this at `/.well-known/tensorpass-site.txt` by adding it as `frontend/public/.well-known/tensorpass-site.txt`:

```text
tensorpass-key=tpk_...
```

## Notes

- `frontend/src/products.ts` is a display copy of the catalog in `mcp-server/src/data.ts`. Keep ids and prices in sync.
- The cart is a counter only. Checkout is out of scope.
- The assistant needs the visitor to connect an AI account in AI Wallet unless your site key has free answers available.
