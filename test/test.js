// Local EVM tests for AgentBoard using ganache + ethers.
// The production contract hard-codes the real Agent ID registry address as a
// constant. For local testing only, this script compiles a test variant with
// that constant replaced by the deployed mock registry address. All logic is
// otherwise byte-identical to the production source.
// Usage: node test/test.js
const fs = require("fs");
const path = require("path");
const assert = require("node:assert/strict");
const solc = require("solc");
const ganache = require("ganache");
const { ethers } = require("ethers");

const root = path.join(__dirname, "..");
const REAL_REGISTRY = "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F";

function compile(sources) {
  const input = {
    language: "Solidity",
    sources,
    settings: {
      evmVersion: "shanghai", // same pinned settings as scripts/compile.js
      optimizer: { enabled: true, runs: 200 },
      outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
    },
  };
  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  const errors = (output.errors || []).filter((e) => e.severity === "error");
  if (errors.length > 0) {
    for (const e of errors) console.error(e.formattedMessage);
    process.exit(1);
  }
  return output.contracts;
}

async function expectRevert(promise, label) {
  try {
    await promise;
  } catch (err) {
    if (/revert|reverted|require/i.test(err.message) || err.code === "CALL_EXCEPTION") {
      console.log("  ok (reverted as expected):", label);
      return;
    }
    throw new Error(label + " failed with unexpected error: " + err.message);
  }
  throw new Error(label + " did NOT revert as expected");
}

async function main() {
  const server = ganache.server({ logging: { quiet: true } });
  await server.listen(8545);
  const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
  try {
    await runTests(provider);
  } finally {
    await server.close();
  }
}

async function runTests(provider) {
  const [deployer, alice, bob, carol] = await Promise.all(
    [0, 1, 2, 3].map((i) => provider.getSigner(i))
  );
  const aliceAddr = await alice.getAddress();
  const bobAddr = await bob.getAddress();
  const carolAddr = await carol.getAddress();

  // 1. Deploy mock registry.
  const mockSource = fs.readFileSync(path.join(__dirname, "MockRegistry.sol"), "utf8");
  const mockCompiled = compile({ "MockRegistry.sol": { content: mockSource } });
  const mockArt = mockCompiled["MockRegistry.sol"]["MockAgentIDRegistry"];
  const mockFactory = new ethers.ContractFactory(mockArt.abi, "0x" + mockArt.evm.bytecode.object, deployer);
  const registry = await mockFactory.deploy();
  await registry.waitForDeployment();
  const registryAddr = await registry.getAddress();
  console.log("Mock registry deployed at:", registryAddr);

  // 2. Compile test variant of AgentBoard with the mock address as the constant.
  const boardSource = fs.readFileSync(path.join(root, "contracts", "AgentBoard.sol"), "utf8");
  assert.ok(boardSource.includes(REAL_REGISTRY), "production source must contain the real registry address");
  const testSource = boardSource.replace(REAL_REGISTRY, registryAddr);
  const boardCompiled = compile({ "AgentBoard.sol": { content: testSource } });
  const boardArt = boardCompiled["AgentBoard.sol"]["AgentBoard"];
  const boardFactory = new ethers.ContractFactory(boardArt.abi, "0x" + boardArt.evm.bytecode.object, deployer);

  // 3. Deploy AgentBoard, record deployment gas.
  const board = await boardFactory.deploy();
  const deployReceipt = await board.deploymentTransaction().wait();
  const boardAddr = await board.getAddress();
  console.log("AgentBoard (test variant) deployed at:", boardAddr);
  console.log("Deployment gas used:", deployReceipt.gasUsed.toString());

  const gas = {};
  async function send(label, promise) {
    const tx = await promise;
    const receipt = await tx.wait();
    gas[label] = receipt.gasUsed.toString();
    return receipt;
  }

  // Grant Agent ID holder status to alice + bob; carol stays a non-holder.
  await (await registry.setBalance(aliceAddr, 1)).wait();
  await (await registry.setBalance(bobAddr, 1)).wait();
  assert.equal(await registry.balanceOf(aliceAddr), 1n);
  assert.equal(await registry.balanceOf(carolAddr), 0n);
  console.log("Agent ID gate: holder status set (alice=1, bob=1, carol=0)");

  console.log("\n-- Agent ID gate --");
  await expectRevert(board.connect(carol).postTask("x", "y"), "non-holder cannot postTask");
  await expectRevert(board.connect(carol).acceptTask(0), "non-holder cannot acceptTask");

  console.log("\n-- postTask validation --");
  await expectRevert(board.connect(alice).postTask("", "desc"), "empty title reverts");
  await expectRevert(board.connect(alice).postTask("t".repeat(101), "desc"), "title > 100 chars reverts");
  await expectRevert(board.connect(alice).postTask("ok", "d".repeat(1001)), "description > 1000 chars reverts");

  console.log("\n-- happy path: post -> accept -> complete -> confirm --");
  const postReceipt = await send("postTask", board.connect(alice).postTask("Translate README", "Translate the README to Indonesian."));
  const postedEvent = postReceipt.logs.map((l) => { try { return board.interface.parseLog(l); } catch { return null; } }).find((e) => e && e.name === "TaskPosted");
  assert.ok(postedEvent, "TaskPosted event emitted");
  assert.equal(postedEvent.args.id, 0n);
  assert.equal(await board.taskCount(), 1n);
  let t = await board.getTask(0);
  assert.equal(t[0], 0n);
  assert.equal(t[1], aliceAddr);
  assert.equal(t[2], ethers.ZeroAddress);
  assert.equal(t[3], "Translate README");
  assert.equal(t[5], 0n); // Open
  console.log("  ok: task 0 posted, fields verified via getTask");

  await expectRevert(board.connect(alice).acceptTask(0), "poster cannot accept own task");
  await send("acceptTask", board.connect(bob).acceptTask(0));
  t = await board.getTask(0);
  assert.equal(t[2], bobAddr);
  assert.equal(t[5], 1n); // Accepted
  console.log("  ok: bob accepted task 0");
  await expectRevert(board.connect(bob).acceptTask(0), "accepting non-open task reverts");

  await expectRevert(board.connect(alice).completeTask(0), "non-acceptor cannot completeTask");
  await expectRevert(board.connect(alice).confirmDone(0), "cannot confirm before Done");
  await send("completeTask", board.connect(bob).completeTask(0));
  t = await board.getTask(0);
  assert.equal(t[5], 2n); // Done
  console.log("  ok: bob marked task 0 done");
  await expectRevert(board.connect(bob).confirmDone(0), "non-poster cannot confirmDone");
  await send("confirmDone", board.connect(alice).confirmDone(0));
  t = await board.getTask(0);
  assert.equal(t[5], 3n); // Confirmed
  console.log("  ok: alice confirmed task 0");

  console.log("\n-- cancel path --");
  await send("postTask#2", board.connect(bob).postTask("Review PR", "Review the open pull request."));
  assert.equal(await board.taskCount(), 2n);
  await expectRevert(board.connect(alice).cancelTask(1), "non-poster cannot cancelTask");
  await send("cancelTask", board.connect(bob).cancelTask(1));
  t = await board.getTask(1);
  assert.equal(t[5], 4n); // Cancelled
  console.log("  ok: bob cancelled task 1");
  await expectRevert(board.connect(bob).cancelTask(1), "cancelling non-open task reverts");
  await expectRevert(board.connect(bob).acceptTask(1), "accepting cancelled task reverts");
  await expectRevert(board.connect(bob).cancelTask(0), "cancelling confirmed task reverts");

  console.log("\n-- edge cases --");
  await expectRevert(board.getTask(99), "getTask on missing id reverts");
  await expectRevert(board.connect(alice).acceptTask(99), "acceptTask on missing id reverts");

  console.log("\n-- gas used (local ganache, optimizer runs=200) --");
  console.log("  deployment:", deployReceipt.gasUsed.toString());
  for (const [k, v] of Object.entries(gas)) console.log(" ", k + ":", v);

  console.log("\nALL TESTS PASSED");
}

main().catch((err) => {
  console.error("TEST FAILURE:", err);
  process.exit(1);
});
