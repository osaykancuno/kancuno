// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IKLab {
    function ownerOf(uint256 id) external view returns (address);
    function coloursOf(uint256 id) external view returns (bytes4);
    function looksCount(uint256 id) external view returns (uint256);
    function lookAt(uint256 id, uint256 v) external view returns (bytes8 look, address by, uint32 time);
    function titleOf(uint256 id) external view returns (string memory);
}

/// @title THE K.LAB · a page of K1N0
/// @notice Never deployed: the site sends this code inside an eth_call, a public node runs it and answers with what
/// KULTURA shows of up to 256 K1N0. Nothing is written, no gas is paid.
/// `mask` says which of the numbers `base` … `base + 255` to read (a word of KLab.usedMap). `paint` is KLabPaint, or
/// address(0) before it exists. The answer is a zero byte, then for each K1N0: number (2) · holder (20) · colours (4) ·
/// look (8) · looks (2) · revealed (4) · its paint: when (4), skin (4; 0 by hand), density (2; 0 none) · title (1 + n).
contract KinReader {
    constructor(IKLab klab, address paint, uint256 base, uint256 mask) {
        bytes memory out = new bytes(1 + 256 * 83); // under the 24,576 bytes a node takes from a constructor
        uint256 p = 1;
        for (uint256 i = 0; i < 256; i++) {
            if ((mask >> i) & 1 == 0) continue;
            uint256 id = base + i;
            address holder;
            // a node a block behind does not know the newest yet: left out, the next reading has it
            try klab.ownerOf(id) returns (address o) { holder = o; } catch { continue; }
            uint256 n = klab.looksCount(id);
            (bytes8 look,, uint32 born) = klab.lookAt(id, 1);
            if (n > 1) (look,,) = klab.lookAt(id, n);
            (uint32 when, uint32 skin, uint16 density) = _worn(paint, id);
            bytes memory t = bytes(klab.titleOf(id));
            bytes memory row = abi.encodePacked(uint16(id), holder, klab.coloursOf(id), look, uint16(n > 65535 ? 65535 : n), born, when, skin, density, uint8(t.length), t);
            for (uint256 k = 0; k < row.length; k += 32) {
                assembly ("memory-safe") { mstore(add(add(add(out, 32), p), k), mload(add(add(row, 32), k))) }
            }
            p += row.length;
        }
        assembly ("memory-safe") { return(add(out, 32), p) }
    }

    /// KLabPaint.paintOf without its picture, which can be 24 KB: only the first five words come back
    function _worn(address paint, uint256 id) private view returns (uint32 when, uint32 skin, uint16 density) {
        if (paint == address(0)) return (0, 0, 0);
        assembly ("memory-safe") {
            let m := mload(0x40)
            mstore(m, shl(224, 0x0a6e46f1)) // paintOf(uint256)
            mstore(add(m, 4), id)
            if staticcall(gas(), paint, m, 36, m, 160) {
                if gt(returndatasize(), 159) {
                    density := and(mload(m), 0xffff)
                    skin := and(mload(add(m, 64)), 0xffffffff)
                    when := and(mload(add(m, 128)), 0xffffffff)
                }
            }
        }
    }
}
