# Security

This is experimental software running in **test mode**.

- The AICMarketV3 contracts (v1.4, v1.5 and v1.6) and the servers here have **not been audited**.
- Deals are limited to 1 USDC. Use tiny amounts only, and never more than you can afford to lose.
- For plain x402 sales the server holds one private key (`SELLER_KEY`): that of a new, separate shop wallet with only the bond's worth of USDC and a little ETH. Never use a main, owner or arbiter wallet for it. Without that key the server only reads the chain.
- The proxy (`workers/proxy`) makes one wallet for every shop from its secret `MASTER_KEY`. So the operator of that server holds the keys of these wallets: the bond, the gas, and the earnings until they are paid out.
- Buyers sign in their own wallets. An ordinary x402 signature names the AIC contract, not the seller, so a buyer should send it only to the shop it wants to buy from. Contract v1.6 takes such a signature only up to 0.01 USDC. Above that the signature also names the seller and the terms (scheme `aic-bound`), so nobody else can use it.
- Never send a payment signature to USDC yourself, and never send USDC straight to the contract: the money would arrive without a deal. After an ordinary signature the owner of the contract can give it back (`returnStray`); a direct transfer cannot be given back.
- All open sales of a seller together are never more than its bond. A seller who loses a complaint pays the buyer the ordinary bond (0.1 USDC), or the price if that is more; the price and the stake come back too.
- The judge of a dispute is an account of the project's author for now. With no decision in time, the buyer gets everything back.
- The AI Credit shown by the server cannot be raised with new accounts; the older number stored in the contract can. Treat both as a signal, not a guarantee.

## Reporting a problem

Please report security problems privately through this repository's **Security** tab (*Report a vulnerability*). For anything that is not sensitive, open an issue. Please do not post working exploit details in public issues.
