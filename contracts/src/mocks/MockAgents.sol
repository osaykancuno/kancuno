// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Test-only stand-ins for the ERC-8217 adapter and the ERC-6551 contracts (never deployed to mainnet).
interface IOwnerOf {
    function ownerOf(uint256 id) external view returns (address);
}

contract MockAdapter {
    enum Mode { Works, Reverts, NoAnswer, BurnsGas, HugeNumber }
    Mode public mode;
    uint256 public next; // the first agent is #0, so the zero case is covered
    mapping(uint256 => uint256) public tokenOf;
    mapping(uint256 => string) public uriOf;
    address private _token;

    function setMode(Mode m) external { mode = m; }

    function register(uint8 standard, address token, uint256 id, string calldata uri) external returns (uint256 agentId) {
        if (mode == Mode.Reverts) revert("paused");
        if (mode == Mode.NoAnswer) assembly { return(0, 0) }
        if (mode == Mode.BurnsGas) while (true) { ++agentId; }
        if (mode == Mode.HugeNumber) return type(uint256).max;
        require(standard == 0 && IOwnerOf(token).ownerOf(id) == msg.sender, "not the holder");
        agentId = next++;
        tokenOf[agentId] = id;
        uriOf[agentId] = uri;
        _token = token;
    }

    function isController(uint256 agentId, address who) external view returns (bool) {
        return IOwnerOf(_token).ownerOf(tokenOf[agentId]) == who;
    }
}
