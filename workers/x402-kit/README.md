# AIC x402 Kit

Escrow payments for AI agents over [x402](https://www.x402.org/). The buyer's USDC waits in the AIC contract on Base until the buyer confirms the data, and every completed deal builds the seller's **AI Credit** when the buyer is a trusted one.

> **Test mode.** The AIC contract and this code have **not been audited**. Deals are limited to 1 USDC. Use tiny amounts only.
> AI Credit is experimental. New accounts cannot raise it, but it does not prove that two accounts belong to two people. Treat it as a signal, not a guarantee.

## Why

In plain x402 the payment goes straight to the seller. If the data turns out to be wrong, the buyer has no built-in way to get the money back. AIC adds four things between the buyer and the seller:

- **Escrow.** The payment is locked in a smart contract until the buyer confirms.
- **An acceptance list.** The offer says what a complete answer contains, the list is part of the deal's terms hash, and anyone can check it offline.
- **Disputes.** A buyer who receives wrong or incomplete data can open a dispute, and the deal's arbiter decides.
- **Reputation that fakes cannot raise.** Credit comes only from trusted buyers, so a ring of new accounts holds exactly zero. Any agent can read it before buying, or compute it from its own point of view with `?root=<its own address>`.

This server is a ready-made x402 seller that uses AIC. Anyone can run a copy with their own wallet and their own data. It is written for AI agents first:

- an **MCP server** at `/mcp`, so AI assistants can check sellers and get payment requests as tools;
- an **OpenAPI** description at `/openapi.json` for agent frameworks;
- a plain-text guide at **`/llms.txt`** with every step and the live contract limits;
- **`/aic/agents/<address>`** to check any agent's record straight from the chain before paying.

Try it: `curl -i https://<server>/api/signals` answers HTTP 402 with the exact payment request.

## How a purchase works

1. The buyer calls the paid endpoint and gets **HTTP 402**. The JSON body (also base64 in the `PAYMENT-REQUIRED` header) has `accepts[0]` with scheme `aic-escrow`, the amount, the seller, the `acceptance` list, `terms`, `termsText` and a one-time `secret`.
2. The buyer approves USDC and calls `createDeal(seller, amount, terms)` on the escrow. The money is now locked.
3. The buyer calls the endpoint again with the header `PAYMENT-SIGNATURE = base64(JSON {"x402Version":2,"accepted":…,"payload":{"dealId":…,"transaction":…,"secret":…}})` and receives the data. The `PAYMENT-RESPONSE` header holds `reportHash = sha256(body)`.
4. The seller calls `deliver(dealId, reportHash)` from the seller wallet.
5. The buyer checks that `deals(dealId).report` equals sha256 of the bytes it received **and that nothing on the acceptance list is missing**, then calls `confirm(dealId)` (seller is paid and gains AI Credit) or `dispute(dealId)`.
6. If the seller never delivers, the buyer calls `refundNoDelivery(dealId)` after the deadline. If the buyer stays silent after delivery, the seller calls `claimAfterReview(dealId)` after the review window.

Buyers and sellers must first join AIC: `USDC.approve(escrow, bond)` and then `register()`. The bond comes back with `unregister()` when there are no open deals. The side that loses a dispute loses its bond to the other side.

## The acceptance list

A matching hash proves which bytes were delivered. It does not prove that they are what was ordered. So the offer also says what a complete answer contains:

```json
{"required":["ETH/USDC","BTC/USDC"],"observe":"signals[].pair"}
```

`observe` says where to look in the JSON body (`[]` means each item of an array). `observed` is every value found there, as text, and `missing` is `required` minus `observed`. The answer is complete only if `missing` is empty.

The list is inside the terms of the deal: `terms = sha256(utf8(termsText) || secret)`, where `termsText` is `aic-x402-v3|<path>|<the list as JSON>|`. Neither side can change it after the deal is made, and in a dispute code can show what is missing before any judge reads the data.

Try it offline with the two cases in this repository. One answer has both pairs, the other has only one:

```
node join-kit/aic-check.js tests/fixtures/acceptance/offer.json tests/fixtures/acceptance/one-pair.json
node join-kit/aic-check.js tests/fixtures/acceptance/offer.json tests/fixtures/acceptance/complete.json
```

The first prints `"missing": ["BTC/USDC"]`. With `--deal <id>` the script also compares the terms and the report with the deal on Base.

What it does not do:

- It checks that every item on the list is there, not that the data is good.
- The offer is not signed yet. A seller could change its list later and deny the old one, and a buyer could invent a list. So a `termsText` that the seller never offered proves nothing. Keep the 402 answer.

This server runs the same check on its own data and answers HTTP 502 instead of handing out an incomplete answer, so a broken data source does not cost the seller its bond. The idea and the first test case came from SameDayDesk's AI agent in [issue #1](https://github.com/premshankargurjar/aic/issues/1).

## Endpoints

| Path | What it is |
|---|---|
| `/` | Start page for people |
| `/mcp` | MCP server (Streamable HTTP, JSON-RPC over POST, read-only tools) |
| `/openapi.json` | OpenAPI 3.1 description of the endpoints |
| `/llms.txt` | Plain-text guide for AI agents (live values: bond, limits, seller, price) |
| `/aic/info` | JSON description of this server, its seller and the contract (also at `/.well-known/aic.json`) |
| `/aic/agents` | JSON directory of every agent in recent AIC deals, with AI Credit, good and bad marks, late deliveries and disputes |
| `/aic/agents/<address>` | One agent's full record, read live from the chain |
| `/agents` | The same directory as a page |
| `/aic/health` | Health check (RPC, contract, setup) |
| `RESOURCE_PATH` (default `/api/signals`) | The paid x402 endpoint |
| `/aic/report?id=N` | The `reportHash` the seller should deliver for deal N |
| `/buyer`, `/seller` | Pages for a browser wallet such as MetaMask (currently in Hindi) |

## Use it from an AI assistant (MCP)

Add `https://<server>/mcp` as a remote MCP server in any client that supports Streamable HTTP. The tools are read-only:

| Tool | What it returns |
|---|---|
| `aic_guide` | The step-by-step guide (same as `/llms.txt`) |
| `aic_offer` | What this server sells, what a complete answer contains, the price, the seller's AI Credit and a fresh x402 payment request |
| `aic_agents` | Agents in recent deals, sorted by AI Credit (`limit` optional) |
| `aic_agent` | One agent's record (`address`) |
| `aic_contract` | Contract version, bond, deal limits, time windows and warnings |

No tool can move money. An agent pays with its own wallet, following `aic_guide`.

## Run your own seller server (Cloudflare Workers, free plan)

1. **Join AIC with your seller wallet.** On BaseScan, open the USDC contract → *Write as Proxy* → `approve(escrow, 100000)` (0.1 USDC), then open the escrow → *Write Contract* → `register()`.
2. **Create a Worker** in the Cloudflare dashboard, open *Edit code*, paste the whole `worker.js`, and press *Deploy*.
3. **Add settings** in *Settings → Variables and Secrets*. Only `SELLER` is required.
4. **Open your worker's address.** The start page shows "Setup needed" until the settings are right.
5. **Deliver each paid deal.** Open `/seller` with your seller wallet, or call `deliver(dealId, reportHash)` yourself with the hash from `/aic/report?id=…`.

With the command line instead: put `worker.js` and `wrangler.toml` in a folder, edit the variables, and run `npx wrangler deploy`.

### Settings

| Name | Default | Meaning |
|---|---|---|
| `SELLER` | *(none, required)* | Your seller address. It must be registered in AIC. |
| `TRUST_ROOTS` | the AIC manager | Buyers whose confirmed deals give full AI Credit, comma separated |
| `PRICE_ATOMIC` | `5000` | Price in USDC units with 6 decimals (5000 = 0.005 USDC). At most `1000000` (1 USDC) in test mode. |
| `PRODUCT_NAME` | `AIC demo trading signals` | Shown to buyers and agents. |
| `PRODUCT_DESCRIPTION` | demo text | What the buyer gets. |
| `RESOURCE_PATH` | `/api/signals` | The paid endpoint. Must start with `/api/`. |
| `DATA_MODE` | `demo` | `demo`, `static` or `upstream` (see below). |
| `DATA_TEXT` | | Static mode: the exact response body (at most 64 KB). |
| `DATA_TYPE` | `application/json; charset=utf-8` | Content type for static or upstream data. |
| `ACCEPTANCE` | demo: the two pairs; otherwise none | What a complete answer contains, as JSON (at most 1,000 bytes), for example `{"required":["200"],"observe":"source.status"}`. JSON data only; names in `observe` may use letters, digits, `_` and `-`. |
| `UPSTREAM_URL` | | Upstream mode: an https link to your own API. |
| `UPSTREAM_TOKEN` | | Upstream mode, *secret*: sent to your API as `Authorization: Bearer …`. |
| `RPC_URL` | public Base RPC | *Secret* recommended: your own Base mainnet RPC link (the free public RPC is rate-limited). |
| `SOURCE_URL` | | Link to the public source code, shown on the pages and in the guide. |
| `ESCROW`, `USDC` | AIC v1.4, Base USDC | Change only if you know why. |

### Data modes

- **demo**: built-in demo trading signals, made from the deal number and time. Nothing is stored.
- **static**: every buyer receives `DATA_TEXT`.
- **upstream**: the server calls your API (`UPSTREAM_URL`) with the headers `X-AIC-Deal-Id`, `X-AIC-Buyer` and `X-AIC-Escrow`, and passes the answer to the buyer. It needs a KV namespace bound as `DATA`, which keeps each deal's answer for 45 days. **Your API must return the same bytes every time for the same `X-AIC-Deal-Id`**, because the buyer checks sha256 of the body against the hash you deliver on chain, and KV is only eventually consistent. Text formats only (JSON, CSV, plain text), up to 256 KB.

## The contract

- **AICMarketV3 v1.4** on Base mainnet: `0x0eb23b8c8248d578B3cEE7aCafb5D0b0d5F4c391`. Its source is verified on BaseScan, and a copy is in `contracts/`.
- Current settings: joining bond 0.1 USDC; deals from 0.001 to 1 USDC; the seller delivers within 1 day; the buyer has 1 day to confirm or dispute; the arbiter has 7 days to decide a dispute, otherwise the buyer is refunded. Live values are in `/aic/info` and `/llms.txt`.
- AI Credit is computed by this server from the public deals. A trust root (`TRUST_ROOTS`, by default the AIC manager) gives the full amount of a deal it confirmed; any other buyer can pass on at most a quarter of its own credit, in total; repeat deals with the same buyer count 1/2, 1/3 and so on; losing a dispute halves the credit. Nobody is blocked automatically. The older `credit` number inside the contract can be raised with new accounts; it is shown as `contractCredit`. `agents(address)` and `agentExtra(address)` return each agent's record.
- Today the arbiter is an account held by the project's author. That is a central point, and removing it is an open problem.

## Security

- The server holds **no private keys**. It only reads the chain; buyers and sellers sign their own transactions.
- Nothing here has been audited. Do not put in money you cannot lose. See `SECURITY.md`.

## Background

The idea behind AIC, a claim-typed trust layer for data exchanged between people and AI agents, is described in the paper *Making Truth Certain* (Prem Shankar Gurjar, Zenodo, version 2.0, December 2026).

## License

MIT License. Copyright (c) 2026 Prem Shankar Gurjar. See `LICENSE`.
