# AICMarketV3-1.5: what was tested, and how

Run on 22 Dec 2026 in Remix (compiler 0.8.34, EVM version cancun, optimizer 200 runs) on the Remix VM, with `Market15.t.sol`
and a pretend USDC that checks real EIP-3009 signatures. The contract was put in without comments, so the code is the same.

| Run | What | Checks passed | Failed |
|---|---|---|---|
| 1, 2, 3 (TestsA) | a buyer without registration, the stake of a complaint, plain x402 and bound sales, changed and stolen signatures | 99 | 0 |
| 4, 5, 6 (TestsB) | join, confirm, complain and deliver by signature; judge and owner limits; no delivery, late marks | 76 | 0 |
| 7 to 12 (TestsB) | 6 x 40 random steps: the money in the contract always equals what it owes, every deal can be finished, nothing stays behind | 48 | 0 |

Size of the contract: about 17 KB (limit 24 KB).

The transactions that the x402 server (v1.0) really signs were also played to this contract on the Remix VM, exactly as the server made
them: join 156,354 gas, first sale 254,624, second sale 220,436, confirm by signature 210,740, complaint by signature 141,982. All five
were accepted, the report and the terms in the deal were those of the server, and the money added up. The real USDC costs a little more gas.

Not tested here: the real USDC contract, a smart contract wallet as buyer (EIP-1271), long random runs. No outside audit.

## On Base mainnet, 21 Dec 2026 (UTC)

A test purchase by the author, with the live shop. The shop's wallet sent all three transactions; the buyer only signed twice.
This was the real USDC contract, and the buyer's account is an EIP-7702 smart account (MetaMask); its plain signature was accepted.

| Step | Gas used | Transaction |
|---|---|---|
| The shop joins and posts its bond (`registerSigned`) | 179,287 | `0x7ee295be1aa5b8a6eca8f8a64d82027362db2478e29cbb2a372195d749420463` |
| The buyer's x402 signature becomes deal 0 (`sell`) | 280,818 | `0xf28063b2f3083f3fd5c04912428bc164101188685008297e5a12fa975bab4999` |
| The buyer confirms, the shop is paid (`confirmSigned`) | 223,692 | `0xfe0a87da9be20ec1936843db05e8695f706af09ead23f43ba6dba0328ed6d8c9` |
