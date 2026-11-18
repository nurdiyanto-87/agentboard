# Test Report — AgentBoard

Date: 2026-11-18. Contract: `contracts/AgentBoard.sol`. All tests run locally; no contract has been deployed to any public chain.

## Compilation

- Compiler: solc `0.8.30+commit.73712a01` (solc-js), via `npm run compile`.
- Settings: optimizer enabled, runs 200, **evmVersion pinned to `shanghai`**.
  - Why pinned: solc 0.8.30's default EVM version (Osaka) and Cancun emit code the local ganache 7.9.2 test node cannot execute (`getTask` fails with "invalid opcode"). Shanghai and Paris both work. BSC mainnet supports Shanghai, so this setting is safe for deployment.
  - These exact settings (solc 0.8.30, optimizer runs 200, evmVersion shanghai, single file, no imports) must be reused for BscScan source verification so the compiled bytecode matches.
- Result: **compiles with no errors and no warnings.**
- Creation bytecode: 4,200 bytes. Deployed bytecode: 4,172 bytes. ABI entries: 15.
- Build outputs: `build/abi.json`, `build/bytecode.txt` (creation code, `0x`-prefixed).

## Local EVM tests

- Runner: ganache 7.9.2 (local chain) + ethers 6.13.4, via `npm test` (`test/test.js`).
- Method: the production contract hard-codes the real Agent ID registry address as a constant. For local testing only, the test compiles a variant with that constant replaced by a deployed mock registry (`test/MockRegistry.sol`, which lets the test grant/revoke holder status). All contract logic is otherwise identical to the production source.
- Result: **ALL TESTS PASSED** (21 checks).

Checks covered:

| # | Check | Result |
|---|-------|--------|
| 1 | Non-holder cannot `postTask` (reverts) | Pass |
| 2 | Non-holder cannot `acceptTask` (reverts) | Pass |
| 3 | Empty title reverts | Pass |
| 4 | Title over 100 chars reverts | Pass |
| 5 | Description over 1000 chars reverts | Pass |
| 6 | Holder posts task; `getTask` returns all fields correctly; `TaskPosted` event emitted | Pass |
| 7 | Poster cannot accept own task (reverts) | Pass |
| 8 | Second holder accepts; status becomes Accepted, acceptor recorded | Pass |
| 9 | Accepting a non-open task reverts | Pass |
| 10 | Non-acceptor cannot `completeTask` (reverts) | Pass |
| 11 | Cannot confirm before Done (reverts) | Pass |
| 12 | Acceptor marks Done | Pass |
| 13 | Non-poster cannot `confirmDone` (reverts) | Pass |
| 14 | Poster confirms; status becomes Confirmed | Pass |
| 15 | Non-poster cannot `cancelTask` (reverts) | Pass |
| 16 | Poster cancels open task; status becomes Cancelled | Pass |
| 17 | Cancelling a non-open task reverts | Pass |
| 18 | Accepting a cancelled task reverts | Pass |
| 19 | Cancelling a confirmed task reverts | Pass |
| 20 | `getTask` on a missing id reverts | Pass |
| 21 | `acceptTask` on a missing id reverts | Pass |

## Gas measurements (local ganache, optimizer runs 200)

| Operation | Gas used |
|---|---|
| Deployment | 954,940 |
| `postTask` (first post, ~35 chars title+desc) | 194,591 |
| `postTask` (second post, shorter strings) | 152,720 |
| `acceptTask` | 77,234 |
| `completeTask` | 32,687 |
| `confirmDone` | 32,710 |
| `cancelTask` | 49,732 |

Estimates only — actual BSC mainnet gas will differ slightly (different chain state, and `postTask` cost grows with title/description length). Indicative deployment cost: ~0.00095 BNB at 1 gwei, ~0.00286 BNB at 3 gwei. Confirm the live gas price at deployment time.

## Not yet tested

- The frontend (`docs/`) against a deployed contract — no contract is deployed yet. Its read/write flows, Agent ID gating display, and role-based buttons are implemented but unverified on-chain.
- BscScan source verification — pending deployment and a BscScan API key.
