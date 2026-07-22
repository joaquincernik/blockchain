// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;


contract Stamper {
    struct Stamped {
        address signer;
        uint blockNumber;
    }
    mapping(bytes32 => Stamped) public stamped;
    address payable owner;

    error AlreadyStamped(bytes32 hash);
    error OnlyOwner();

    event FileStamped(address indexed signer, bytes32 indexed hash, uint256 blockNumber);

    constructor() {
        owner = payable(msg.sender);
    }

    /**
     * @dev Stamps a hash with the sender's address and the current block number.
     * @param hash The hash to stamp.
     */
    function stamp(bytes32 hash) public {
        if (stamped[hash].blockNumber != 0) revert AlreadyStamped(hash);
        stamped[hash].signer = msg.sender;
        stamped[hash].blockNumber = block.number;
        emit FileStamped(msg.sender, hash, block.number);
    }

    /**
     * @dev Stamps a hash with the specified signer's address and the current block number.
     * @param signer The address of the signer.
     * @param hash The hash to stamp.
     */
    function stampFor(address signer, bytes32 hash) public {
        if (stamped[hash].blockNumber != 0) revert AlreadyStamped(hash);
        if (msg.sender != owner) revert OnlyOwner();
        stamped[hash].signer = signer;
        stamped[hash].blockNumber = block.number;
        emit FileStamped(signer, hash, block.number);
    }
}
