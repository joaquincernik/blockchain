//SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.24;

library SignatureLib {
    function splitSignature(bytes memory sig)
        internal pure returns (uint8 v, bytes32 r, bytes32 s)
    {
        require(sig.length == 65, "Invalid signature length");
        assembly {
            r := mload(add(sig, 32))
            s := mload(add(sig, 64))
            v := byte(0, mload(add(sig, 96)))
        }
    }

    // public: se despliega como contrato independiente y se invoca con DELEGATECALL.
    function recoverSigner(bytes32 hash, bytes memory sig)
        public pure returns (address)
    {
        (uint8 v, bytes32 r, bytes32 s) = splitSignature(sig);
        bytes32 message = keccak256(
            abi.encodePacked("\x19Ethereum Signed Message:\n32", hash)
        );
        return ecrecover(message, v, r, s);
    }
}
