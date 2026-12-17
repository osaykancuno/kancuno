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
interface IKLabExtensionMint {
    function extensionMint(address to, bytes4 colours, string calldata title, bytes8 look, uint256 id) external;
    function owner() external view returns (address);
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

    /// Passes redeemed so far
    uint256 public redeemed;
    /// ERC-721 pass number → the K1N0 it became, plus one (0 = not redeemed)
    mapping(uint256 => uint256) private _k1n0Of;

    event Redeemed(uint256 indexed passId, uint256 indexed k1n0Id, address indexed holder);
    event PassReturned(uint256 indexed passId, address indexed to);

    error NotThePass();
    error OnePassAtATime();
    error NotOwner();
    error AlreadyRedeemed();
    error NotHere();

    constructor(address klab_, address pass_, bool passIs1155_) {
        if (klab_.code.length == 0 || pass_.code.length == 0) revert NotThePass();
        klab = IKLabExtensionMint(klab_);
        pass = pass_;
        passIs1155 = passIs1155_;
    }

    // ── Reveal ─────────────────────────────────────────────────────────────

    /// @dev ERC-721 pass: called by the pass contract once the pass is here
    function onERC721Received(address, address from, uint256 passId, bytes calldata design) external returns (bytes4) {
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
        klab.extensionMint(holder, colours, title, look, id);
        unchecked { ++redeemed; }
        emit Redeemed(passId, id, holder);
    }

    /// @notice The K1N0 an ERC-721 pass became: (true, its number), or (false, 0) if not redeemed
    function k1n0Of(uint256 passId) external view returns (bool done, uint256 id) {
        uint256 v = _k1n0Of[passId];
        return v == 0 ? (false, 0) : (true, v - 1);
    }

    // ── A pass sent by mistake ─────────────────────────────────────────────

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
