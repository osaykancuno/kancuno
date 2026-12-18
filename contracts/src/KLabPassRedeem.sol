// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title THE K.LAB · K1N0 Pass reveal
/// @author K4NCUN0 (kancuno.com)
/// @notice A K1N0 Pass (minted on OpenSea) becomes a K1N0 of its holder's own design. The holder
/// sends the pass to this contract with `safeTransferFrom(holder, this, passId, design)`, where
/// `design = abi.encode(bytes4 colours, string title, bytes8 look, uint256 id)`, and in the same
/// transaction K1N0 #id is minted to them through KLab.extensionMint (the K1N0 rules stay the same:
/// #1 to #8362, each combination of colours once). Gas only: the pass was the price.
/// If anything is wrong (a number or colours already taken, a bad design) the whole transaction is
/// undone and the pass stays with its holder. A pass that is redeemed stays here for good: it can
/// never be used twice. Nothing here holds money.
///
/// Every K1N0 revealed here is born an agent NFT, in the same transaction:
/// - it is registered as an ERC-8004 agent through the ERC-8217 adapter, which binds the agent to the
///   K1N0: whoever holds the K1N0 controls the agent, and can point it to a file of their own;
/// - it gets its wallet, an ERC-6551 account: whoever holds the K1N0 controls what is in it.
/// Both are extras from contracts THE K.LAB does not run: if one of them fails, the K1N0 is revealed
/// all the same, and its holder can wake it later by sending it here with safeTransferFrom (it comes
/// back in the same transaction, with its agent and its wallet). The same works for #0 and #1.
/// To register the agent this contract must hold the K1N0 for a moment, so the first look of a K1N0
/// is written in KLab under this contract's address: revealedBy says who really made it.
interface IKLabExtensionMint {
    function extensionMint(address to, bytes4 colours, string calldata title, bytes8 look, uint256 id) external;
    function owner() external view returns (address);
    function ownerOf(uint256 id) external view returns (address);
    function transferFrom(address from, address to, uint256 id) external;
}

/// The ERC-8217 adapter of ERC-8004 agents (Standard 0 = ERC-721)
interface IAgentAdapter {
    function register(uint8 standard, address boundAddress, uint256 tokenId, string calldata agentURI) external returns (uint256 agentId);
}

interface IERC6551Registry {
    function createAccount(address implementation, bytes32 salt, uint256 chainId, address tokenContract, uint256 tokenId) external returns (address);
    function account(address implementation, bytes32 salt, uint256 chainId, address tokenContract, uint256 tokenId) external view returns (address);
}

interface IAccountProxy {
    function initialize(address implementation) external;
}

interface IPass721 {
    function ownerOf(uint256 id) external view returns (address);
    function transferFrom(address from, address to, uint256 id) external;
}

contract KLabPassRedeem {
    /// THE K.LAB · K1N0
    IKLabExtensionMint public immutable klab;
    /// The K1N0 Pass collection (the OpenSea drop)
    address public immutable pass;
    /// true if the pass is an ERC-1155 token, false for ERC-721
    bool public immutable passIs1155;

    /// The ERC-8217 adapter that registers the agents (zero: no agents)
    address public immutable adapter;

    /// The ERC-6551 registry and the Tokenbound account (its proxy, and the version it starts with):
    /// the same addresses on every chain
    address public constant ACCOUNT_REGISTRY = 0x000000006551c19487814612e58FE06813775758;
    address public constant ACCOUNT_PROXY = 0x55266d75D1a14E4572138116aF39863Ed6596E7F;
    address public constant ACCOUNT_IMPLEMENTATION = 0x41C8f39463A868d3A88af00cd0fe7102F30E44eC;
    /// The agent's public file: this, then the number (under 32 bytes, so it takes one storage slot)
    string public constant AGENT_FILE = "https://k1n0.art/agent/";
    /// The most gas each outside step may use, so none of them can ever stop a reveal
    uint256 private constant AGENT_GAS = 400_000;
    uint256 private constant ACCOUNT_GAS = 200_000;

    /// Passes redeemed so far
    uint256 public redeemed;
    /// ERC-721 pass number → the K1N0 it became, plus one (0 = not redeemed)
    mapping(uint256 => uint256) private _k1n0Of;
    /// K1N0 number → who revealed it (low 160 bits) and its agent number plus one (high 96 bits)
    mapping(uint256 => uint256) private _born;

    event Redeemed(uint256 indexed passId, uint256 indexed k1n0Id, address indexed holder);
    event PassReturned(uint256 indexed passId, address indexed to);
    event Awake(uint256 indexed k1n0Id, uint256 indexed agentId);
    event NotAwake(uint256 indexed k1n0Id);
    event K1N0Returned(uint256 indexed k1n0Id, address indexed to);

    error NotThePass();
    error OnePassAtATime();
    error NotOwner();
    error AlreadyRedeemed();
    error NotHere();
    error MoreGas();
    error AlreadyAwake();
    error CannotWake();

    constructor(address klab_, address pass_, bool passIs1155_, address adapter_) {
        if (klab_.code.length == 0 || pass_.code.length == 0 || klab_ == pass_) revert NotThePass();
        if (adapter_ != address(0) && adapter_.code.length == 0) revert CannotWake();
        adapter = adapter_;
        klab = IKLabExtensionMint(klab_);
        pass = pass_;
        passIs1155 = passIs1155_;
    }

    // ── Reveal ─────────────────────────────────────────────────────────────

    /// @dev ERC-721 pass: called by the pass contract once the pass is here (or by KLab, see _wake)
    function onERC721Received(address, address from, uint256 passId, bytes calldata design) external returns (bytes4) {
        if (msg.sender == address(klab)) {
            _wake(from, passId);
            return this.onERC721Received.selector;
        }
        if (msg.sender != pass || passIs1155) revert NotThePass();
        if (IPass721(pass).ownerOf(passId) != address(this)) revert NotThePass();
        if (_k1n0Of[passId] != 0) revert AlreadyRedeemed(); // cannot happen: a redeemed pass never leaves
        uint256 id = _redeem(from, passId, design);
        _k1n0Of[passId] = id + 1;
        return this.onERC721Received.selector;
    }

    /// @dev ERC-1155 pass: one pass, one K1N0
    function onERC1155Received(address, address from, uint256 passId, uint256 amount, bytes calldata design) external returns (bytes4) {
        if (msg.sender != pass || !passIs1155) revert NotThePass();
        if (amount != 1) revert OnePassAtATime();
        _redeem(from, passId, design);
        return this.onERC1155Received.selector;
    }

    /// @dev several passes at once would need several designs: one at a time
    function onERC1155BatchReceived(address, address, uint256[] calldata, uint256[] calldata, bytes calldata) external pure returns (bytes4) {
        revert OnePassAtATime();
    }

    function _redeem(address holder, uint256 passId, bytes calldata design) private returns (uint256 id) {
        (bytes4 colours, string memory title, bytes8 look, uint256 k1n0Id) = abi.decode(design, (bytes4, string, bytes8, uint256));
        id = k1n0Id;
        unchecked { ++redeemed; }
        klab.extensionMint(address(this), colours, title, look, id);
        uint256 agentId = _register(id);
        _born[id] = (agentId << 160) | uint160(holder);
        if (agentId != 0) emit Awake(id, agentId - 1);
        else emit NotAwake(id);
        _openAccount(id);
        klab.transferFrom(address(this), holder, id);
        emit Redeemed(passId, id, holder);
    }

    // ── The agent and its wallet ───────────────────────────────────────────

    /// @dev A K1N0 sent here by its holder with safeTransferFrom: it gets its agent and its wallet and
    /// goes straight back. Here a failure undoes everything: the holder came for the agent.
    function _wake(address holder, uint256 id) private {
        if (klab.ownerOf(id) != address(this)) revert NotHere();
        if (_born[id] >> 160 != 0) revert AlreadyAwake();
        uint256 agentId = _register(id);
        if (agentId == 0) revert CannotWake();
        _born[id] |= agentId << 160;
        emit Awake(id, agentId - 1);
        _openAccount(id);
        klab.transferFrom(address(this), holder, id);
    }

    /// @dev Registers K1N0 #id (held here at this moment): the agent number plus one, or 0 if it failed.
    /// Low-level on purpose: whatever the adapter answers, it cannot undo the reveal. The gas is checked
    /// first, so a wallet's gas estimate can never be one that leaves the agent out.
    function _register(uint256 id) private returns (uint256) {
        if (adapter == address(0)) return 0;
        _needGas(AGENT_GAS);
        (bool ok, bytes memory out) = adapter.call{gas: AGENT_GAS}(
            abi.encodeCall(IAgentAdapter.register, (0, address(klab), id, string.concat(AGENT_FILE, _digits(id))))
        );
        if (!ok || out.length != 32) return 0;
        uint256 agentId = abi.decode(out, (uint256));
        return agentId < type(uint96).max ? agentId + 1 : 0;
    }

    /// @dev Opens the ERC-6551 account of K1N0 #id. Anyone can open it, before or after: if it is already
    /// open, or it cannot be opened now, nothing is lost (its address never changes).
    function _openAccount(uint256 id) private {
        if (ACCOUNT_REGISTRY.code.length == 0 || ACCOUNT_PROXY.code.length == 0) return;
        _needGas(2 * ACCOUNT_GAS);
        (bool ok, bytes memory out) = ACCOUNT_REGISTRY.call{gas: ACCOUNT_GAS}(
            abi.encodeCall(IERC6551Registry.createAccount, (ACCOUNT_PROXY, 0, block.chainid, address(klab), id))
        );
        if (!ok || out.length != 32) return;
        (ok, ) = abi.decode(out, (address)).call{gas: ACCOUNT_GAS}(abi.encodeCall(IAccountProxy.initialize, (ACCOUNT_IMPLEMENTATION)));
    }

    /// @dev A call gets at most 63/64 of the gas left (EIP-150); some is kept to finish the reveal
    function _needGas(uint256 amount) private view {
        if (gasleft() < amount + amount / 32 + 100_000) revert MoreGas();
    }

    function _digits(uint256 v) private pure returns (string memory) {
        if (v == 0) return "0";
        uint256 n;
        for (uint256 x = v; x != 0; x /= 10) ++n;
        bytes memory b = new bytes(n);
        for (; v != 0; v /= 10) b[--n] = bytes1(uint8(48 + (v % 10)));
        return string(b);
    }

    /// @notice The ERC-8004 agent of K1N0 #id: (true, its number), or (false, 0) if it has none from here
    function agentOf(uint256 id) external view returns (bool awake, uint256 agentId) {
        uint256 v = _born[id] >> 160;
        return v == 0 ? (false, 0) : (true, v - 1);
    }

    /// @notice Who revealed K1N0 #id and made its first look (zero for a K1N0 not revealed here)
    function revealedBy(uint256 id) external view returns (address) {
        return address(uint160(_born[id]));
    }

    /// @notice The wallet (ERC-6551 account) of K1N0 #id: the same address whether it is open yet or not
    function accountOf(uint256 id) external view returns (address) {
        return IERC6551Registry(ACCOUNT_REGISTRY).account(ACCOUNT_PROXY, 0, block.chainid, address(klab), id);
    }

    /// @notice The K1N0 an ERC-721 pass became: (true, its number), or (false, 0) if not redeemed
    function k1n0Of(uint256 passId) external view returns (bool done, uint256 id) {
        uint256 v = _k1n0Of[passId];
        return v == 0 ? (false, 0) : (true, v - 1);
    }

    // ── Sent by mistake ────────────────────────────────────────────────────

    /// @notice A K1N0 sent here with a plain transferFrom (nothing ran, so it did not go back by itself)
    /// can be given back by THE K.LAB's owner. No K1N0 ever stays here otherwise.
    function returnK1N0(uint256 id, address to) external {
        if (msg.sender != klab.owner()) revert NotOwner();
        klab.transferFrom(address(this), to, id); // WrongFrom if it is not here
        emit K1N0Returned(id, to);
    }

    /// @notice An ERC-721 pass sent here without a design (plain transferFrom, so no K1N0 was
    /// minted) can be given back by THE K.LAB's owner. A redeemed pass can never leave.
    function returnPass(uint256 passId, address to) external {
        if (msg.sender != klab.owner()) revert NotOwner();
        if (passIs1155) revert NotHere();
        if (_k1n0Of[passId] != 0) revert AlreadyRedeemed();
        if (IPass721(pass).ownerOf(passId) != address(this)) revert NotHere();
        IPass721(pass).transferFrom(address(this), to, passId);
        emit PassReturned(passId, to);
    }

    function supportsInterface(bytes4 i) external pure returns (bool) {
        return i == 0x01ffc9a7 /* ERC-165 */ || i == 0x4e2312e0 /* ERC-1155 receiver */ || i == 0x150b7a02 /* ERC-721 receiver */;
    }
}
