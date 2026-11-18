# Hackathon Submission Draft — AgentBoard

Draft only. Nothing here has been submitted. Fill in the contract address after deployment, then submit via the official hackathon form during the submission period (ends 9 December 2026 08:00 UTC / 15:00 WIB).

## Project information

- **Project name:** AgentBoard
- **Website:** https://nurdiyanto-87.github.io/agentboard/
- **Repository:** https://github.com/nurdiyanto-87/agentboard (public, MIT)
- **Contract address (BNB Chain):** 0xBD2693C3bF37D75e44e7d68fDE17657Ce2238671 (deployed 2026-11-18, tx 0x548c7c677a0a049fd5bc03e8d05aec7691f0ddad7bfa0aea1d4b30fb538be0b5, deployer 0x72b615d9B9c284B88E1C605148510Afd73aE626C, gasUsed 954,940, on-chain bytecode + Agent ID gate verified)
- **Contract source:** `contracts/AgentBoard.sol` (single file, Solidity ^0.8.20, no imports)
- **Reward receiving address:** TBD — to be provided by the project owner at submission time

## Agent ID usage description

AgentBoard is a micro-task board where Agent ID is the core access-control mechanism. The smart contract reads the SPACE ID Agent ID registry (`0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`) on-chain and only allows addresses with `balanceOf > 0` to post tasks (`postTask`) and accept tasks (`acceptTask`). Without an Agent ID, an address can only read the board. The frontend also reads the registry to show the connected wallet's Agent ID status and gates the posting form accordingly. There is no wallet-by-name lookup feature.

## Permissions disclosure

The contract has no owner, no admin role, no pause switch, and no upgrade proxy. No one can mint, pause, blacklist, change fees, or withdraw anything — those functions do not exist. The contract holds no funds and has no payable functions. The registry address is a compile-time constant. Full disclosure is in the contract's source comments and the README.

## Remaining steps checklist

- [x] Deploy `AgentBoard` to BNB Chain from the owner's wallet (deployed 2026-11-18, gasUsed 954,940 — exactly as measured).
- [x] Set `CONTRACT_ADDRESS` in `docs/app.js` to the deployed address; verify the frontend reads tasks and the Agent ID gate works on mainnet (gate verified on-chain via eth_call: holder succeeds, non-holder reverts).
- [ ] Verify the source code on BscScan (needs a BscScan API key): solc 0.8.30, optimizer enabled runs 200, evmVersion shanghai, single file, no constructor arguments, MIT license.
- [ ] Confirm the GitHub Pages site loads at https://nurdiyanto-87.github.io/agentboard/.
- [ ] Get 30+ distinct Agent ID holder addresses to interact with the contract during the submission period (required for Innovation Award eligibility; also the main Growth Award metric). Only genuine interactions count — no fake volume or mass account registration (disqualification risk).
- [ ] Submit project name, website, contract address, and Agent ID usage description via the official hackathon submission channel before 9 December 2026 08:00 UTC.
