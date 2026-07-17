import { ethers } from "ethers"

export async function computeFileHash(file) {
  const arrayBuffer = await file.arrayBuffer()
  const bytes = new Uint8Array(arrayBuffer)
  return ethers.keccak256(bytes)
}

export function verifyMerkleProof(proof, root, leaf) {
  let current = leaf.toLowerCase()
  const targetRoot = root.toLowerCase()

  for (const sibling of proof) {
    const s = sibling.toLowerCase()
    const min = current < s ? current : s
    const max = current < s ? s : current
    current = ethers.keccak256(min + max.slice(2))
  }

  return current === targetRoot
}
