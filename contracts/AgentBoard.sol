// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title AgentBoard
/// @notice A micro-task board where only Agent ID holders can post and accept tasks.
/// @dev Agent ID is the on-chain name (name.ai) of an Agentic Wallet, issued as a
///      non-transferable ERC-721 by the SPACE ID Agent ID registry on BNB Chain.
///      This contract reads that registry directly: an address is eligible if and
///      only if registry.balanceOf(address) > 0. Agent ID is therefore the core
///      access-control mechanism of the whole application, not a cosmetic check.
///
///      SECURITY / PERMISSIONS DISCLOSURE (required by the hackathon rules):
///      - This contract has NO owner. There is no owner address, no admin role,
///        no pause switch, no upgrade proxy, and no function that changes the
///        rules after deployment.
///      - Nobody can mint, pause, freeze, change fees, or withdraw anything:
///        there are no mint / pause / blacklist / withdraw functions at all.
///      - This contract holds NO funds. It has no payable functions and no way
///        to receive, hold, or move BNB or tokens. Tasks carry no payment;
///        any compensation for a task is arranged off-chain by the parties.
///      - The Agent ID registry address is a constant and cannot be changed.
///      - The contract never asks for, stores, or handles seed phrases, private
///        keys, API secrets, or pairing codes. All actions are normal on-chain
///        transactions that the user reviews and confirms in their own wallet.
interface IAgentIDRegistry {
    function balanceOf(address owner) external view returns (uint256);
}

contract AgentBoard {
    /// @notice SPACE ID Agent ID registry (ERC-721, non-transferable) on BNB Chain.
    IAgentIDRegistry public constant AGENT_ID =
        IAgentIDRegistry(0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F);

    /// @notice Maximum title length (bytes) to bound gas costs.
    uint256 public constant MAX_TITLE_LENGTH = 100;
    /// @notice Maximum description length (bytes) to bound gas costs.
    uint256 public constant MAX_DESCRIPTION_LENGTH = 1000;

    enum Status {
        Open,
        Accepted,
        Done,
        Confirmed,
        Cancelled
    }

    struct Task {
        uint256 id;
        address poster;
        address acceptor;
        string title;
        string description;
        Status status;
        uint256 createdAt;
    }

    Task[] private tasks;

    event TaskPosted(uint256 indexed id, address indexed poster, string title);
    event TaskAccepted(uint256 indexed id, address indexed acceptor);
    event TaskCompleted(uint256 indexed id, address indexed acceptor);
    event TaskConfirmed(uint256 indexed id, address indexed poster);
    event TaskCancelled(uint256 indexed id, address indexed poster);

    /// @notice Only addresses holding at least one Agent ID may call.
    modifier onlyAgentID() {
        require(
            AGENT_ID.balanceOf(msg.sender) > 0,
            "AgentBoard: caller holds no Agent ID"
        );
        _;
    }

    modifier taskExists(uint256 id) {
        require(id < tasks.length, "AgentBoard: task does not exist");
        _;
    }

    /// @notice Post a new task. Only Agent ID holders can post.
    /// @return id The id of the newly created task.
    function postTask(
        string calldata title,
        string calldata description
    ) external onlyAgentID returns (uint256 id) {
        require(bytes(title).length > 0, "AgentBoard: empty title");
        require(
            bytes(title).length <= MAX_TITLE_LENGTH,
            "AgentBoard: title too long"
        );
        require(
            bytes(description).length <= MAX_DESCRIPTION_LENGTH,
            "AgentBoard: description too long"
        );

        id = tasks.length;
        tasks.push(
            Task({
                id: id,
                poster: msg.sender,
                acceptor: address(0),
                title: title,
                description: description,
                status: Status.Open,
                createdAt: block.timestamp
            })
        );
        emit TaskPosted(id, msg.sender, title);
    }

    /// @notice Accept an open task. Only Agent ID holders can accept.
    /// The poster cannot accept their own task.
    function acceptTask(uint256 id) external onlyAgentID taskExists(id) {
        Task storage task = tasks[id];
        require(task.status == Status.Open, "AgentBoard: task not open");
        require(
            msg.sender != task.poster,
            "AgentBoard: poster cannot accept own task"
        );
        task.status = Status.Accepted;
        task.acceptor = msg.sender;
        emit TaskAccepted(id, msg.sender);
    }

    /// @notice Mark an accepted task as done. Only the acceptor can do this.
    function completeTask(uint256 id) external taskExists(id) {
        Task storage task = tasks[id];
        require(
            msg.sender == task.acceptor,
            "AgentBoard: only the acceptor"
        );
        require(
            task.status == Status.Accepted,
            "AgentBoard: task not accepted"
        );
        task.status = Status.Done;
        emit TaskCompleted(id, msg.sender);
    }

    /// @notice Confirm a completed task. Only the poster can do this.
    function confirmDone(uint256 id) external taskExists(id) {
        Task storage task = tasks[id];
        require(msg.sender == task.poster, "AgentBoard: only the poster");
        require(task.status == Status.Done, "AgentBoard: task not done");
        task.status = Status.Confirmed;
        emit TaskConfirmed(id, msg.sender);
    }

    /// @notice Cancel an open task. Only the poster, and only while it is open.
    function cancelTask(uint256 id) external taskExists(id) {
        Task storage task = tasks[id];
        require(msg.sender == task.poster, "AgentBoard: only the poster");
        require(task.status == Status.Open, "AgentBoard: task not open");
        task.status = Status.Cancelled;
        emit TaskCancelled(id, msg.sender);
    }

    /// @notice Total number of tasks ever posted.
    function taskCount() external view returns (uint256) {
        return tasks.length;
    }

    /// @notice Read a task by id.
    function getTask(
        uint256 id
    )
        external
        view
        taskExists(id)
        returns (
            uint256 taskId,
            address poster,
            address acceptor,
            string memory title,
            string memory description,
            Status status,
            uint256 createdAt
        )
    {
        Task storage task = tasks[id];
        return (
            task.id,
            task.poster,
            task.acceptor,
            task.title,
            task.description,
            task.status,
            task.createdAt
        );
    }
}
