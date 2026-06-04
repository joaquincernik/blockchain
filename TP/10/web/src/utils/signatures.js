function domain(factoryAddress) {
  return {
    name: "CFP API",
    version: "1",
    chainId: 31337,
    verifyingContract: factoryAddress.toLowerCase(),
  }
}

export async function signRegisterRequest(signer, factoryAddress, nonce, name) {
  const types = {
    RegisterRequest: [
      { name: "operation", type: "string" },
      { name: "contract", type: "address" },
      { name: "nonce", type: "uint256" },
      { name: "name", type: "string" },
    ],
  }

  const value = {
    operation: "register",
    contract: factoryAddress.toLowerCase(),
    nonce,
    name,
  }

  return signer.signTypedData(domain(factoryAddress), types, value)
}

export async function signAdminAction(signer, factoryAddress, nonce, target, operation) {
  const types = {
    AdminActionRequest: [
      { name: "operation", type: "string" },
      { name: "contract", type: "address" },
      { name: "nonce", type: "uint256" },
      { name: "target", type: "address" },
    ],
  }

  const value = {
    operation,
    contract: factoryAddress.toLowerCase(),
    nonce,
    target: target.toLowerCase(),
  }

  return signer.signTypedData(domain(factoryAddress), types, value)
}
