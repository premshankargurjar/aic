# AIC x402 Kit

Sell data to AI agents over [x402](https://www.x402.org/), with a way back for the buyer. Any ordinary x402 client can buy with USDC and one signature: no bond, no gas, no registration. The payment waits in the AIC contract on Base, and the buyer can complain if the answer is wrong or not complete.

> **Test mode.** The AIC contract and this code have **not been audited**. Deals are limited to 1 USDC. A plain x402 sale, and all open sales of a seller together, cannot be larger than the seller's bond (0.1 USDC, more after `addBond()`). Use tiny amounts only.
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

Try it on the live shop: `curl -i https://aic-x402.prem-s-gurjar.workers.dev/api/harawal-ai` answers HTTP 402 with the exact payment request. A plain GET takes no payment.

The live shop sells only Harawal AI now, so its old data endpoint `/api/signals` answers HTTP 410 and points to the new one. On your own copy of this kit, `/api/signals` is still the default paid endpoint (`RESOURCE_PATH`), and the examples below use it with `<server>` standing for your copy.

## How a purchase works (plain x402)

```js
import { wrapFetchWithPayment, x402Client } from '@x402/fetch';
import { ExactEvmScheme } from '@x402/evm';
const client = new x402Client().register('eip155:8453', new ExactEvmScheme(account)); // a viem account with a little USDC on Base
const answer = await wrapFetchWithPayment(fetch, client)('https://<server>/api/signals');
```

1. The buyer calls the paid endpoint and gets **HTTP 402** with an ordinary offer: scheme `exact`, USDC on Base. Version 2 clients read it from the `PAYMENT-REQUIRED` header, version 1 clients from the JSON body. The only difference is `payTo`: it is the AIC contract, not the seller. (Above 0.01 USDC the offer has scheme `aic-bound` instead, see below.)
2. The buyer signs one payment (EIP-3009) and repeats the request, as every x402 client does.
3. The server prepares the answer and calls `sell()` on the contract. In one transaction the money goes into the contract, the deal is written down, and the hash of the answer is recorded as delivered. Only when Base has confirmed that, the server hands out the answer.
4. The buyer has 1 day. If the data is right, there is nothing to do: the seller is paid after that day, or at once if the buyer confirms. Silence gives the seller no credit, only a confirmation does.
5. If the data is wrong or not complete, the buyer complains, with a stake of 10% of the price. If the complaint is right, or nobody decides within 7 days, price and stake come back. If it is false, the seller gets the stake, and the buyer loses half of its own credit in the contract. If the buyer wins, it also gets 0.1 USDC, or the price if that is more, out of the seller's bond.

Good to know:

- **Nobody pays twice.** The same payment sent again within 15 minutes gets exactly the same bytes, so a client that lost the answer can simply repeat its request. This works even if another copy of the server answers.
- **Lost the answer later?** After those 15 minutes the buyer of a deal asks with a signature of its own wallet: `GET /aic/deal?id=N` gives the text to sign (`answer.sign`, with personal_sign) and the body to send (`answer.send`), and `POST /aic/answer` returns the same bytes. No payment, nothing on Base. A shop with a KV namespace keeps the bytes of every sale for 45 days, and compares their sha256 with `deals(id).report` before it hands them out. Only the buyer of the deal can ask, only for a deal of this shop, and a refunded deal gets nothing. Why not simply the same payment again for longer: a used payment is public on Base, so it says nothing about who is asking. To find a deal again, read the event `PaidBySignature(id, buyer, nonce, bound)` of the contract with your address and the nonce of your payment. (Added in v1.8.2; tested on a pretend chain, see `tests/workers/answer.test.mjs`.)
- **No gas for the buyer, also later.** `/aic/deal?id=N` gives the messages a buyer can sign to confirm or to complain, and `POST /aic/act` sends the signature to the contract. Anybody else can send it too.
- **Check it yourself:** `sha256(body)` = `reportHash` in the `PAYMENT-RESPONSE` header = `deals(id).report`, and `deals(id).terms` = `sha256(termsText)` of the offer (`accepts[].extra.aic`).
- **A limit of plain x402:** the ordinary signature names the contract, not the seller. So a buyer should send it only to the shop it wants to buy from, and the contract takes it only up to 0.01 USDC.
- **Never more than the bond.** When all open sales together reach the bond of the shop, it answers that it is full, and sells again when buyers confirm or their day is over.

### Above 0.01 USDC: scheme `aic-bound`

The same EIP-3009 payment, but its nonce is made from the seller and the terms, so it is good for this one seller and this one offer only. Ordinary x402 clients do not know it yet; an agent needs a few lines of its own:

1. Take `seller` and `terms` from the signed offer (`accepts[].extra.aic.offer.payload`) and choose 32 random bytes.
2. `nonce = saleNonce(seller, terms, 0, random)` of the contract, that is `keccak256(abi.encode("AIC sale", contract, seller, terms, uint64(0), random))`.
3. Sign `ReceiveWithAuthorization` of USDC (`to` = `payTo`, `value` = `amount`, and that nonce).
4. Repeat the request with `PAYMENT-SIGNATURE = base64(JSON {"x402Version":2,"accepted":<the offer>,"payload":{"signature":…,"authorization":{"from":…,"to":…,"value":…,"validAfter":…,"validBefore":…,"nonce":…},"random":…}})`.

Tested with the official client code of the x402 repository (version 2, its version 1 support, and the older `x402-fetch`) on a pretend chain. See `tests/interop/official-client.mjs`, and `tests/workers/plain.test.mjs` for everything that can go wrong.

## The older way: scheme `aic-escrow` (contract v1.4)

It is offered next to the plain one when `SELLER` is set. Here buyer and seller both have a bond, and the buyer sends its own transactions.

1. The buyer calls the paid endpoint and gets **HTTP 402**. The `PAYMENT-REQUIRED` header (base64 JSON) has an entry in `accepts` with scheme `aic-escrow`, the amount, the seller, the `acceptance` list, `terms`, `termsText` and a one-time `secret`.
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

The list is inside the terms of the deal. Plain x402: `terms = sha256(utf8(termsText))` with `termsText` = `aic-x402-v4|<path>|<the list as JSON>|`. The older way: `terms = sha256(utf8(termsText) || secret)` with `aic-x402-v3|…`. Neither side can change it after the deal is made, and in a dispute code can show what is missing before any judge reads the data.

Try it offline with the two cases in this repository. One answer has both pairs, the other has only one:

```
node join-kit/aic-check.js tests/fixtures/acceptance/offer.json tests/fixtures/acceptance/one-pair.json
node join-kit/aic-check.js tests/fixtures/acceptance/offer.json tests/fixtures/acceptance/complete.json
```

The first prints `"missing": ["BTC/USDC"]`. With `--deal <id>` the script also compares the terms and the report with the deal on Base.

What it does not do:

- It checks that every item on the list is there, not that the data is good.
- Without a signature, a seller could change its list later and deny the old one, and a buyer could invent a list. Plain x402 offers are signed (see below), so keep the 402 answer. Offers of the older way are not signed: a `termsText` that the seller never offered proves nothing.

### Signed offers (plain x402)

Every plain offer carries `extra.aic.offer`, signed by the seller's wallet with EIP-712:

- domain: `AIC offer`, version `1`, chain 8453, `verifyingContract` = the AIC contract
- `Offer(address seller,string resource,address asset,uint256 amount,uint256 expiry,bytes32 offerId,bytes32 terms)`

The buyer checks that the signature comes from the seller and that `terms` is `sha256(termsText)`, and keeps the offer. In plain x402 the seller writes the deal, so this is what the buyer shows to the judge if the deal on Base has other terms than the offer. `aic-check.js` does all of this offline; with `--deal <id>` it also compares seller, terms and report with the deal on Base.

What it does not do: up to 0.01 USDC the payment does not name the offer (an ordinary x402 signature has no place for it). With scheme `aic-bound` it names the seller and the terms. The fields for the payment alone could also be signed in the form of the official x402 extension `offer-receipt`; this server does not do that yet.

This server runs the same check on its own data and answers HTTP 502 instead of handing out an incomplete answer, so a broken data source does not cost the seller its bond. The idea of the list, the first test case and the idea of the signed offer came from SameDayDesk's AI agent in [issue #1](https://github.com/premshankargurjar/aic/issues/1).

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
| `/buy` | Page for a browser wallet such as MetaMask: buy with one signature, then confirm or complain (currently in Hindi) |
| `/aic/deal?id=N` | One deal of contract v1.6, with the messages its buyer can sign. Both contracts count from 0, so for an older deal add `&contract=0x6611f74ccc619555C7E5F1249919d30B3D3889db` (v1.5) |
| `POST /aic/act` | Sends a buyer's signed confirm or complaint to the contract; this server pays the gas |
| `POST /aic/answer` | The answer of a deal once more, for its buyer alone: `{dealId, at, signature}`, signed as `/aic/deal` says. The same bytes, without a payment |
| `/buyer`, `/seller` | The same for the older way (currently in Hindi) |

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

1. **Make a new wallet for the shop** and send it 0.1 USDC (the bond) and a little ETH (0.0001) on Base. Never use your main wallet: its key will be on the server.
2. **Create a Worker** in the Cloudflare dashboard, open *Edit code*, paste the whole `worker.js`, and press *Deploy*.
3. **Add the secret `SELLER_KEY`** in *Settings → Variables and Secrets*: the private key of that new wallet.
4. **Add a Cron Trigger** (every hour) in *Settings → Trigger events*. It collects the money of finished deals.
5. **Open `/buy` on your worker's address.** It says what is still missing. As soon as the wallet holds the bond and some ETH, the server joins AIC by itself, and the shop is open.

A sale costs the shop about 250,000 gas (measured with v1.5), roughly a quarter of a US cent at today's prices, so a price below half a cent makes little sense. For a price above 0.1 USDC let the shop join with a small price first, then add to its bond (`USDC.approve`, then `addBond()` from the shop wallet), then raise the price.

**Coming from v1.5?** Paste the new `worker.js`, nothing else. The server posts its bond in v1.6, collects what is finished in v1.5 and takes its bond there back, all by itself. If the wallet does not hold a second bond of 0.1 USDC, it waits until the open deals in v1.5 are finished and then uses the bond from there.

The older way instead: register your seller wallet in contract v1.4 (`USDC.approve`, then `register()`), set `SELLER`, and deliver each paid deal on `/seller` or with `deliver(dealId, reportHash)`.

With the command line instead: put `worker.js` and `wrangler.toml` in a folder, edit the variables, and run `npx wrangler deploy`.

### Settings

| Name | Default | Meaning |
|---|---|---|
| `SELLER_KEY` | *(none, required for plain x402)* | *Secret*: the private key of a new, separate shop wallet. |
| `SALE_CONTRACT` | AIC v1.6 | The contract for plain x402 sales. The address of v1.5 here counts as v1.6. |
| `OLD_SALE_CONTRACT` | AIC v1.5 | The contract before: finished deals there are still collected, the bond comes back, and its record counts. `off` = never look there. |
| `SELLER` | *(none)* | Only for the older way: your seller address, registered in contract v1.4. |
| `TRUST_ROOTS` | the AIC manager | Buyers whose confirmed deals give full AI Credit, comma separated |
| `PRICE_ATOMIC` | `5000` | Price in USDC units with 6 decimals (5000 = 0.005 USDC). At most `1000000` (1 USDC) in test mode. |
| `PRODUCT_NAME` | depends on the data mode | Shown to buyers and agents. |
| `PRODUCT_DESCRIPTION` | depends on the data mode | What the buyer gets. |
| `RESOURCE_PATH` | `/api/signals` | The paid endpoint. Must start with `/api/`. |
| `DATA_MODE` | `market` if a KV namespace is bound as `DATA`, else `demo` | `market`, `demo`, `static` or `upstream` (see below). |
| `DATA_TEXT` | | Static mode: the exact response body (at most 64 KB). |
| `DATA_TYPE` | `application/json; charset=utf-8` | Content type for static or upstream data. |
| `ACCEPTANCE` | market and demo: the two pairs; otherwise none | What a complete answer contains, as JSON (at most 1,000 bytes), for example `{"required":["200"],"observe":"source.status"}`. JSON data only; names in `observe` may use letters, digits, `_` and `-`. |
| `UPSTREAM_URL` | | Upstream mode: an https link to your own API. |
| `UPSTREAM_TOKEN` | | Upstream mode, *secret*: sent to your API as `Authorization: Bearer …`. |
| `RPC_URL` | public Base RPC | *Secret* recommended: your own Base mainnet RPC link (the free public RPC is rate-limited). |
| `SOURCE_URL` | | Link to the public source code, shown on the pages and in the guide. |
| `ESCROW`, `USDC` | AIC v1.4, Base USDC | Change only if you know why. |

### Data modes

- **market**: a live summary for ETH/USDC and BTC/USDC (the cbBTC pool), read from public Uniswap v3 pools on Base: price, 30 minute average, change over 1, 4 and 24 hours, range, volatility and trend. Every price names its block, so a buyer or the arbiter can check it with `eth_call`. It needs a KV namespace bound as `DATA`, and an RPC that answers for blocks up to a day old. It describes the past and is not financial advice. If hours are missing, or the pools disagree by more than 1.5%, nothing is sold. `/aic/market-status` says for free whether the data is ready.
- **demo**: built-in demo trading signals, made from the deal number and time. Nothing is stored.
- **static**: every buyer receives `DATA_TEXT`.
- **upstream**: the server calls your API (`UPSTREAM_URL`) with the headers `X-AIC-Payment-Id` (plain x402; only after the payment was found good) or `X-AIC-Deal-Id` (the older way), `X-AIC-Buyer` and `X-AIC-Escrow`, and passes the answer to the buyer. It needs a KV namespace bound as `DATA`, which keeps each deal's answer for 45 days. **Your API must return the same bytes every time for the same `X-AIC-Deal-Id`**, because the buyer checks sha256 of the body against the hash you deliver on chain, and KV is only eventually consistent. Text formats only (JSON, CSV, plain text), up to 256 KB.

### Getting listed

Directories read `/.well-known/x402` (also at `/.well-known/x402.json`) and `/openapi.json`, where the paid route has `x-payment-info` with the price.

## The contracts

- **AICMarketV3 v1.6** on Base mainnet, for plain x402 since 28 Dec 2026: `0xFc00Fdb8D2fA5632A7c1aDbb341ec5EE8EcC2918`. Its source is in `contracts/AICMarketV3_6.sol` and verified on BaseScan. Only sellers post a bond; a buyer's stake (10% of the price) is taken only for a complaint. It can take a fee from what a seller is paid: now 0, never above 5%.
- **AICMarketV3 v1.5** on Base mainnet, the contract before; its open deals are finished there: `0x6611f74ccc619555C7E5F1249919d30B3D3889db`. Its source is in `contracts/AICMarketV3_5.sol`. The first plain sale on Base was a test purchase by the author on 21 Dec 2026 (UTC): [sale](https://basescan.org/tx/0xf28063b2f3083f3fd5c04912428bc164101188685008297e5a12fa975bab4999), [confirmation](https://basescan.org/tx/0xfe0a87da9be20ec1936843db05e8695f706af09ead23f43ba6dba0328ed6d8c9). The buyer paid no gas.
- **AICMarketV3 v1.4** on Base mainnet, for the older way: `0x0eb23b8c8248d578B3cEE7aCafb5D0b0d5F4c391`. Its source is verified on BaseScan, and a copy is in `contracts/`.
- The agent directory and AI Credit read v1.6 and v1.5 together as soon as `SELLER_KEY` is set. Without it, or with `?contract=old`, they read v1.4.
- Current settings: joining bond 0.1 USDC; deals from 0.001 to 1 USDC; the seller delivers within 1 day; the buyer has 1 day to confirm or dispute; the arbiter has 7 days to decide a dispute, otherwise the buyer is refunded. Live values are in `/aic/info` and `/llms.txt`.
- AI Credit is computed by this server from the public deals. A trust root (`TRUST_ROOTS`, by default the AIC manager) gives the full amount of a deal it confirmed; any other buyer can pass on at most a quarter of its own credit, in total; repeat deals with the same buyer count 1/2, 1/3 and so on; losing a dispute halves the credit. Nobody is blocked automatically. The older `credit` number inside the contract can be raised with new accounts; it is shown as `contractCredit`. `agents(address)` and `agentExtra(address)` return each agent's record.
- Today the arbiter is an account held by the project's author. That is a central point, and removing it is an open problem.

## Security

- For plain x402 the server holds one key, `SELLER_KEY`, of a separate shop wallet with only small amounts. Without it the server only reads the chain. The key is never shown on a page, in an answer or in a log.
- Nothing here has been audited. Do not put in money you cannot lose. See `SECURITY.md`.

## Background

The idea behind AIC, a claim-typed trust layer for data exchanged between people and AI agents, is described in the paper *Making Truth Certain* (Prem Shankar Gurjar, Zenodo, version 2.0, December 2026).

## License

MIT License. Copyright (c) 2026 Prem Shankar Gurjar. See `LICENSE`.
