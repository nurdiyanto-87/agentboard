/* ------------------------------------------------------------------ */
/* CONFIG — update CONTRACT_ADDRESS after the contract is deployed.    */
/* ------------------------------------------------------------------ */
const CONFIG = {
  // Zero address = not yet deployed. The UI shows a banner in that case.
  CONTRACT_ADDRESS: "0xBD2693C3bF37D75e44e7d68fDE17657Ce2238671",
  // SPACE ID Agent ID registry (ERC-721, non-transferable) on BNB Chain.
  AGENT_ID_REGISTRY: "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F",
  BSC_RPC_URL: "https://bsc-dataseed1.binance.org",
  BSC_CHAIN_ID: 56,
  BSCSCAN_BASE: "https://bscscan.com",
};

const BOARD_ABI = [
  "function taskCount() view returns (uint256)",
  "function getTask(uint256 id) view returns (uint256 taskId, address poster, address acceptor, string title, string description, uint8 status, uint256 createdAt)",
  "function postTask(string title, string description) returns (uint256)",
  "function acceptTask(uint256 id)",
  "function completeTask(uint256 id)",
  "function confirmDone(uint256 id)",
  "function cancelTask(uint256 id)",
  "function AGENT_ID() view returns (address)",
];

const REGISTRY_ABI = ["function balanceOf(address owner) view returns (uint256)"];

const STATUS_LABELS = ["Open", "Accepted", "Done", "Confirmed", "Cancelled"];

const state = {
  readProvider: null,
  walletProvider: null, // ethers BrowserProvider, once connected
  signer: null,
  account: null,
  isHolder: false,
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function $(id) {
  return document.getElementById(id);
}

function shortAddress(addr) {
  return addr.slice(0, 6) + "…" + addr.slice(-4);
}

function isDeployed() {
  return (
    CONFIG.CONTRACT_ADDRESS &&
    CONFIG.CONTRACT_ADDRESS !== "0x0000000000000000000000000000000000000000"
  );
}

function readContract() {
  return new ethers.Contract(CONFIG.CONTRACT_ADDRESS, BOARD_ABI, state.readProvider);
}

function writeContract() {
  return new ethers.Contract(CONFIG.CONTRACT_ADDRESS, BOARD_ABI, state.signer);
}

async function checkHolder(address) {
  const registry = new ethers.Contract(CONFIG.AGENT_ID_REGISTRY, REGISTRY_ABI, state.readProvider);
  const balance = await registry.balanceOf(address);
  return balance > 0n;
}

function esc(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

/* ------------------------------------------------------------------ */
/* Wallet connection (injected provider only; no QR login, no stored   */
/* sessions, no credentials ever requested)                            */
/* ------------------------------------------------------------------ */

async function connectWallet() {
  if (typeof window.ethereum === "undefined") {
    $("wallet-status").textContent =
      "No injected wallet found. Install a wallet extension (e.g. Binance Wallet) and try again.";
    return;
  }
  try {
    state.walletProvider = new ethers.BrowserProvider(window.ethereum);
    const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
    state.account = ethers.getAddress(accounts[0]);
    state.signer = await state.walletProvider.getSigner();

    const network = await state.walletProvider.getNetwork();
    if (Number(network.chainId) !== CONFIG.BSC_CHAIN_ID) {
      const switched = await switchToBsc();
      if (!switched) {
        $("wallet-status").textContent =
          "Connected to " + shortAddress(state.account) + " — please switch your wallet to BNB Chain (chain ID 56) to interact.";
      }
    }
    await refreshAccountUI();
    await loadTasks();
  } catch (err) {
    $("wallet-status").textContent = "Connection rejected or failed: " + (err && err.message ? err.message : err);
  }
}

async function switchToBsc() {
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: "0x38" }], // 56
    });
    return true;
  } catch (err) {
    return false;
  }
}

async function refreshAccountUI() {
  if (!state.account) return;
  $("wallet-status").textContent = "Connected: " + state.account;
  $("connect-btn").textContent = "Connected";
  $("connect-btn").disabled = true;
  const holderBox = $("holder-status");
  holderBox.hidden = false;
  holderBox.textContent = "Checking Agent ID…";
  try {
    state.isHolder = await checkHolder(state.account);
  } catch (err) {
    holderBox.textContent = "Could not check Agent ID status (RPC error).";
    holderBox.className = "holder-status warn";
    return;
  }
  if (state.isHolder) {
    holderBox.textContent = "✓ This wallet holds an Agent ID. You can post and accept tasks.";
    holderBox.className = "holder-status ok";
  } else {
    holderBox.textContent =
      "This wallet does not hold an Agent ID, so posting and accepting are disabled. Agent IDs can only be claimed inside the Binance App (Wallet → homepage banner → Agent ID).";
    holderBox.className = "holder-status warn";
  }
  updatePostForm();
}

function updatePostForm() {
  const enabled = Boolean(state.account) && state.isHolder && isDeployed();
  $("task-title").disabled = !enabled;
  $("task-desc").disabled = !enabled;
  $("post-btn").disabled = !enabled;
  const note = $("post-gate-note");
  if (!isDeployed()) {
    note.textContent = "The contract is not deployed yet, so posting is disabled.";
  } else if (!state.account) {
    note.textContent = "Connect a wallet that holds an Agent ID to post a task.";
  } else if (!state.isHolder) {
    note.textContent = "Your connected wallet does not hold an Agent ID, so posting is disabled.";
  } else {
    note.textContent = "You hold an Agent ID — posting is enabled. Your wallet will ask you to confirm the transaction.";
  }
}

/* ------------------------------------------------------------------ */
/* Tasks                                                               */
/* ------------------------------------------------------------------ */

async function loadTasks() {
  const note = $("tasks-note");
  const list = $("task-list");
  list.innerHTML = "";
  if (!isDeployed()) {
    note.textContent = "The contract has not been deployed yet. Tasks will appear here after deployment.";
    return;
  }
  note.textContent = "Loading tasks…";
  try {
    const board = readContract();
    const count = await board.taskCount();
    if (count === 0n) {
      note.textContent = "No tasks yet. Be the first to post one.";
      return;
    }
    note.textContent = count.toString() + (count === 1n ? " task" : " tasks") + " on-chain.";
    // Newest first.
    for (let i = Number(count) - 1; i >= 0; i--) {
      const task = await board.getTask(i);
      list.appendChild(renderTask(task));
    }
  } catch (err) {
    note.textContent = "Could not load tasks (RPC error). Please refresh and try again.";
  }
}

function renderTask(task) {
  const id = Number(task.taskId);
  const status = Number(task.status);
  const li = document.createElement("li");
  li.className = "task task-status-" + status;

  const created = new Date(Number(task.createdAt) * 1000).toLocaleString();
  const poster = task.poster;
  const acceptor = task.acceptor;
  const me = state.account ? state.account.toLowerCase() : null;
  const isPoster = me && poster.toLowerCase() === me;
  const isAcceptor = me && acceptor.toLowerCase() === me;

  let acceptorLine = "Unassigned";
  if (acceptor !== ethers.ZeroAddress) {
    acceptorLine = "Accepted by " + shortAddress(acceptor) + " (" + acceptor + ")";
  }

  li.innerHTML =
    "<h3>" + esc(task.title) + "</h3>" +
    "<p>" + esc(task.description) + "</p>" +
    "<p class=\"meta\">#" + id + " · " + STATUS_LABELS[status] +
    " · Posted by " + shortAddress(poster) + " (" + poster + ")" +
    " · " + esc(acceptorLine) + " · " + esc(created) + "</p>" +
    "<div class=\"actions\"></div>";

  const actions = li.querySelector(".actions");
  const addButton = (label, fn) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.addEventListener("click", fn);
    actions.appendChild(btn);
  };

  if (status === 0 && state.account && state.isHolder && !isPoster) {
    addButton("Accept task", () => doAction("acceptTask", [id], "Task accepted."));
  }
  if (status === 1 && isAcceptor) {
    addButton("Mark done", () => doAction("completeTask", [id], "Task marked done."));
  }
  if (status === 2 && isPoster) {
    addButton("Confirm done", () => doAction("confirmDone", [id], "Task confirmed."));
  }
  if (status === 0 && isPoster) {
    addButton("Cancel task", () => doAction("cancelTask", [id], "Task cancelled."));
  }
  return li;
}

async function doAction(method, args, successMessage) {
  if (!state.signer) return;
  try {
    const board = writeContract();
    const tx = await board[method](...args);
    $("post-result").textContent = "Transaction sent (" + tx.hash + "). Waiting for confirmation…";
    await tx.wait();
    $("post-result").innerHTML =
      esc(successMessage) +
      ' <a href="' + CONFIG.BSCSCAN_BASE + "/tx/" + tx.hash + '" target="_blank" rel="noopener">View on BscScan</a>';
    await loadTasks();
  } catch (err) {
    $("post-result").textContent =
      "Transaction failed or rejected: " + (err && err.reason ? err.reason : err.message || err);
  }
}

async function submitPost(event) {
  event.preventDefault();
  const title = $("task-title").value.trim();
  const description = $("task-desc").value.trim();
  if (!title) {
    $("post-result").textContent = "Title is required.";
    return;
  }
  try {
    const board = writeContract();
    const tx = await board.postTask(title, description);
    $("post-result").textContent = "Transaction sent (" + tx.hash + "). Waiting for confirmation…";
    const receipt = await tx.wait();
    $("post-result").innerHTML =
      'Task posted. <a href="' + CONFIG.BSCSCAN_BASE + "/tx/" + tx.hash + '" target="_blank" rel="noopener">View on BscScan</a>';
    $("task-title").value = "";
    $("task-desc").value = "";
    await loadTasks();
  } catch (err) {
    $("post-result").textContent =
      "Transaction failed or rejected: " + (err && err.reason ? err.reason : err.message || err);
  }
}

/* ------------------------------------------------------------------ */
/* Init                                                                */
/* ------------------------------------------------------------------ */

window.addEventListener("DOMContentLoaded", () => {
  state.readProvider = new ethers.JsonRpcProvider(CONFIG.BSC_RPC_URL);
  if (!isDeployed()) {
    const banner = $("deploy-banner");
    banner.hidden = false;
    banner.textContent =
      "The AgentBoard contract has not been deployed yet. This page is in preview mode: browsing is read-only and actions are disabled until a contract address is set.";
  }
  const link = $("contract-link");
  if (isDeployed()) {
    link.textContent = CONFIG.CONTRACT_ADDRESS;
    link.href = CONFIG.BSCSCAN_BASE + "/address/" + CONFIG.CONTRACT_ADDRESS;
  }
  $("connect-btn").addEventListener("click", connectWallet);
  $("post-form").addEventListener("submit", submitPost);
  if (window.ethereum) {
    window.ethereum.on("accountsChanged", () => window.location.reload());
    window.ethereum.on("chainChanged", () => window.location.reload());
  }
  updatePostForm();
  loadTasks();
});
