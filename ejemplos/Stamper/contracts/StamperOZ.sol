//SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

contract StamperOZ {
    error HashAlreadyStamped(bytes32 hash);

    struct StampRecord {
        address signer;
        uint blockNumber;
    }
    mapping(bytes32 => StampRecord) public stamped;

    event Stamped(bytes32 indexed hash, address indexed signer, uint blockNumber);

    function stamp(bytes32 hash) public {
        if (stamped[hash].blockNumber != 0) revert HashAlreadyStamped(hash);
        stamped[hash].signer = msg.sender;
        stamped[hash].blockNumber = block.number;
        emit Stamped(hash, msg.sender, block.number);
    }

    function stampSigned(bytes32 hash, bytes memory signature) public {
        if (stamped[hash].blockNumber != 0) revert HashAlreadyStamped(hash);
        bytes32 message = MessageHashUtils.toEthSignedMessageHash(hash);
        address signer = ECDSA.recover(message, signature);
        stamped[hash].signer = signer;
        stamped[hash].blockNumber = block.number;
        emit Stamped(hash, signer, block.number);
    }
}
