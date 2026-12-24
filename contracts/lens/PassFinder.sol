// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title THE K.LAB · which passes a wallet holds
/// @notice Never deployed: the site sends this code inside an eth_call, a public node runs it and answers with
/// the numbers. A drop made on OpenSea has no list of what a wallet holds, and public nodes no longer give the
/// history of transfers, so the owner of each pass is asked, thousands in one read. Nothing is written, no gas is paid.
/// Answers with the pass numbers between `from` and `to` held by `who`, one word each; it stops once it has `want`.
contract PassFinder {
    constructor(address pass, address who, uint256 from, uint256 to, uint256 want) {
        assembly {
            let out := mload(0x40)
            let n := 0
            mstore(0x00, shl(224, 0x6352211e)) // ownerOf(uint256)
            for { let id := from } and(iszero(gt(id, to)), lt(n, want)) { id := add(id, 1) } {
                mstore(0x04, id)
                // a number that does not exist reverts: not this wallet's
                if staticcall(gas(), pass, 0x00, 0x24, 0x24, 0x20) {
                    if and(gt(returndatasize(), 0x1f), eq(mload(0x24), who)) {
                        mstore(add(out, shl(5, n)), id)
                        n := add(n, 1)
                    }
                }
            }
            return(out, shl(5, n))
        }
    }
}
