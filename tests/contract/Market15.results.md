# AICMarketV3-1.5: what was tested, and how

Run on 22 Dec 2026 in Remix (compiler 0.8.34, EVM version cancun, optimizer 200 runs) on the Remix VM, with `Market15.t.sol`
and a pretend USDC that checks real EIP-3009 signatures. The contract was put in without comments, so the code is the same.

| Run | What | Checks passed | Failed |
|---|---|---|---|
| 1, 2, 3 (TestsA) | a buyer without registration, the stake of a complaint, plain x402 and bound sales, changed and stolen signatures | 99 | 0 |
| 4, 5, 6 (TestsB) | join, confirm, complain and deliver by signature; judge and owner limits; no delivery, late marks | 76 | 0 |
| 7, 8, 9 (TestsB) | 3 x 40 random steps: the money in the contract always equals what it owes, every deal can be finished, nothing stays behind | 24 | 0 |

Size of the contract: about 17 KB (limit 24 KB). A sale with `sell()` used 223,461 gas inside the test, about 250,000 as a transaction.

Not tested here: the real USDC contract, a smart contract wallet as buyer (EIP-1271), long random runs. No outside audit.
