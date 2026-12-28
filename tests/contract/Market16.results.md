# AICMarketV3-1.6: what was tested, and how

`Market16.t.sol` holds the contract without its comments, the same code as `contracts/AICMarketV3_6.sol`, together with its tests
and a pretend USDC that checks real EIP-3009 signatures. It is only for the Remix VM. Never deploy it on Base.

The author ran it on 28 Dec 2026 in Remix (compiler 0.8.34, EVM version cancun, optimizer 200 runs) on the Remix VM, before he deployed
the contract, and all of it came out correct.

| Group | Buttons | What | Checks |
|---|---|---|---|
| TestsA | run1, run2, run3 | a buyer without registration, the stake of a complaint, sales with an ordinary and with a bound signature, changed and stolen signatures | 105 |
| TestsB | run4, run5, run6 | join, confirm, complain and deliver by signature; limits of the judge and the owner; no delivery, late marks | 79 |
| TestsC | run8 | a false complaint costs the stake and half of the AI Credit; as much bond, as much price | 35 |
| TestsD | run9 | all open sales together are not more than the bond; the checker | 50 |
| TestsE | run10 | forecasts, checked after their time | 43 |
| TestsF | run11 | the fee | 31 |
| TestsG | run12 | a check after a complaint; the time that an order leaves the seller | 84 |
| TestsH | run13, run14 | a late check leaves the buyer the whole time for a complaint; a forecast must come in the first half of the time | 79 |
| TestsR | run7 | 50 random steps with the checker and forecasts: the money in the contract always equals what it owes, every deal can be finished, nothing stays behind | 8 |

514 checks together. To repeat it: compile the file, deploy `Factory`, then a group. Press its buttons, then `report`. It must say ALL OK
and the number of checks above. `run7` can be pressed again and again, each time is another order.

Not tested here: the real USDC contract, a smart contract wallet as buyer (EIP-1271), long random runs. No outside audit.

## On Base mainnet, 28 Dec 2026

`0xFc00Fdb8D2fA5632A7c1aDbb341ec5EE8EcC2918`, block 76364659. The source is verified on BaseScan (0.8.34, cancun, optimizer 200 runs, MIT).
The fee is 0 and no checker is set, so there are no forecast deals yet.
