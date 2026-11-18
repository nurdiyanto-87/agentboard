// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice Minimal stand-in for the SPACE ID Agent ID registry, for LOCAL TESTS ONLY.
/// Never deployed to mainnet. Lets the test grant/revoke Agent ID holder status.
contract MockAgentIDRegistry {
    mapping(address => uint256) private balances;

    function setBalance(address owner, uint256 amount) external {
        balances[owner] = amount;
    }

    function balanceOf(address owner) external view returns (uint256) {
        return balances[owner];
    }
}
