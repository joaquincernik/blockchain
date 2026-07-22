//SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.24;

import { SignatureLib } from "./SignatureLib.sol";

contract StamperLib {
    struct StampRecord {
        address signer;
        uint blockNumber;
    }
    mapping(bytes32 => StampRecord) public stamped;

    event Stamped(bytes32 indexed hash, address indexed signer, uint blockNumber);

    function stamp(bytes32 hash) public {
        require(stamped[hash].blockNumber == 0, "The hash is already stamped");
        stamped[hash].signer = msg.sender;
        stamped[hash].blockNumber = block.number;
        emit Stamped(hash, msg.sender, block.number);
    }

    function stampSigned(bytes32 hash, bytes memory signature) public {
        require(stamped[hash].blockNumber == 0, "The hash is already stamped");
        address signer = SignatureLib.recoverSigner(hash, signature);
        require(signer != address(0), "Invalid signature");
        stamped[hash].signer = signer;
        stamped[hash].blockNumber = block.number;
        emit Stamped(hash, signer, block.number);
    }
}
