// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Test-only stand-ins for the OpenSea K1N0 Pass (never deployed to mainnet).

interface IERC721Receiver {
    function onERC721Received(address operator, address from, uint256 id, bytes calldata data) external returns (bytes4);
}

interface IERC1155Receiver {
    function onERC1155Received(address operator, address from, uint256 id, uint256 amount, bytes calldata data) external returns (bytes4);
    function onERC1155BatchReceived(address operator, address from, uint256[] calldata ids, uint256[] calldata amounts, bytes calldata data) external returns (bytes4);
}

contract MockPass721 {
    event Transfer(address indexed from, address indexed to, uint256 indexed id);
    mapping(uint256 => address) public ownerOf;
    mapping(address => uint256) public balanceOf;
    mapping(uint256 => address) public getApproved;
    mapping(address => mapping(address => bool)) public isApprovedForAll;
    uint256 public next = 1;

    function mint(address to, uint256 n) external {
        for (uint256 i; i < n; ++i) {
            ownerOf[next] = to;
            emit Transfer(address(0), to, next++);
        }
        balanceOf[to] += n;
    }

    function approve(address to, uint256 id) external {
        require(msg.sender == ownerOf[id]);
        getApproved[id] = to;
    }

    function setApprovalForAll(address op, bool ok) external {
        isApprovedForAll[msg.sender][op] = ok;
    }

    function transferFrom(address from, address to, uint256 id) public {
        require(ownerOf[id] == from, 'not owner');
        require(msg.sender == from || getApproved[id] == msg.sender || isApprovedForAll[from][msg.sender], 'not allowed');
        ownerOf[id] = to;
        balanceOf[from]--;
        balanceOf[to]++;
        delete getApproved[id];
        emit Transfer(from, to, id);
    }

    function safeTransferFrom(address from, address to, uint256 id, bytes calldata data) public {
        transferFrom(from, to, id);
        if (to.code.length > 0) {
            require(IERC721Receiver(to).onERC721Received(msg.sender, from, id, data) == IERC721Receiver.onERC721Received.selector, 'bad receiver');
        }
    }
}

contract MockPass1155 {
    mapping(uint256 => mapping(address => uint256)) public balanceOf;

    function mint(address to, uint256 id, uint256 n) external {
        balanceOf[id][to] += n;
    }

    function safeTransferFrom(address from, address to, uint256 id, uint256 amount, bytes calldata data) external {
        require(msg.sender == from, 'not allowed');
        require(balanceOf[id][from] >= amount, 'balance');
        balanceOf[id][from] -= amount;
        balanceOf[id][to] += amount;
        if (to.code.length > 0) {
            require(IERC1155Receiver(to).onERC1155Received(msg.sender, from, id, amount, data) == IERC1155Receiver.onERC1155Received.selector, 'bad receiver');
        }
    }

    function safeBatchTransferFrom(address from, address to, uint256[] calldata ids, uint256[] calldata amounts, bytes calldata data) external {
        require(msg.sender == from, 'not allowed');
        for (uint256 i; i < ids.length; ++i) {
            balanceOf[ids[i]][from] -= amounts[i];
            balanceOf[ids[i]][to] += amounts[i];
        }
        if (to.code.length > 0) {
            require(IERC1155Receiver(to).onERC1155BatchReceived(msg.sender, from, ids, amounts, data) == IERC1155Receiver.onERC1155BatchReceived.selector, 'bad receiver');
        }
    }
}
