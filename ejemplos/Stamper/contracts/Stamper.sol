//SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.24;

contract Stamper {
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
        address signer = recoverSigner(hash, signature);
        require(signer != address(0), "Invalid signature");
        stamped[hash].signer = signer;
        stamped[hash].blockNumber = block.number;
        emit Stamped(hash, signer, block.number);
    }

    function splitSignature(
        bytes memory sig
    ) internal pure returns (uint8 v, bytes32 r, bytes32 s) {
        require(sig.length == 65, "Invalid signature length");

        assembly {
            r := mload(add(sig, 32))
            s := mload(add(sig, 64))
            v := byte(0, mload(add(sig, 96)))
        }

        return (v, r, s);
    }

    function recoverSigner(
        bytes32 hash,
        bytes memory sig
    ) internal pure returns (address) {
        (uint8 v, bytes32 r, bytes32 s) = splitSignature(sig);
        bytes memory prefix = "\x19Ethereum Signed Message:\n32";
        bytes32 message = keccak256(abi.encodePacked(prefix, hash));

        return ecrecover(message, v, r, s);
    }
}
