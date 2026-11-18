// Compiles contracts/AgentBoard.sol with solc-js and writes build/abi.json + build/bytecode.txt.
// Usage: node scripts/compile.js
const fs = require("fs");
const path = require("path");
const solc = require("solc");

const root = path.join(__dirname, "..");
const sourcePath = path.join(root, "contracts", "AgentBoard.sol");
const source = fs.readFileSync(sourcePath, "utf8");

const input = {
  language: "Solidity",
  sources: { "AgentBoard.sol": { content: source } },
  settings: {
    // Pinned to Shanghai: the newest EVM version supported by every tool in
    // this repo's test chain AND by BSC mainnet. solc 0.8.30's default
    // (Osaka) emits code the local ganache test node cannot execute.
    // These exact settings must be reused for BscScan verification.
    evmVersion: "shanghai",
    optimizer: { enabled: true, runs: 200 },
    outputSelection: { "*": { "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object"] } },
  },
};

const output = JSON.parse(solc.compile(JSON.stringify(input)));

if (output.errors) {
  const errors = output.errors.filter((e) => e.severity === "error");
  const warnings = output.errors.filter((e) => e.severity === "warning");
  for (const w of warnings) console.log("warning:", w.formattedMessage);
  if (errors.length > 0) {
    for (const e of errors) console.error(e.formattedMessage);
    process.exit(1);
  }
}

const contract = output.contracts["AgentBoard.sol"]["AgentBoard"];
fs.mkdirSync(path.join(root, "build"), { recursive: true });
fs.writeFileSync(
  path.join(root, "build", "abi.json"),
  JSON.stringify(contract.abi, null, 2) + "\n"
);
fs.writeFileSync(
  path.join(root, "build", "bytecode.txt"),
  "0x" + contract.evm.bytecode.object + "\n"
);
const deployedBytes = contract.evm.deployedBytecode.object.length / 2;
const creationBytes = contract.evm.bytecode.object.length / 2;
console.log("Compiled OK. solc:", solc.version());
console.log("Creation bytecode bytes:", creationBytes);
console.log("Deployed bytecode bytes:", deployedBytes);
console.log("ABI entries:", contract.abi.length);
