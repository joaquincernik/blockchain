import { defineStore } from "pinia"
import { ref } from "vue"
import { ethers } from "ethers"
import { useContractStore } from "./contract"
import { useBlockchainStore } from "./blockchain"

export const useTokenStore = defineStore("token", () => {
  const contract = useContractStore()
  const blockchain = useBlockchainStore()

  const balance = ref(null)
  const price = ref(null)
  const buyLoading = ref(false)
  const redeemLoading = ref(false)

  function getToken(signerOrProvider) {
    if (!contract.tokenAddress || !contract.tokenABI) return null
    return new ethers.Contract(contract.tokenAddress, contract.tokenABI, signerOrProvider)
  }

  async function fetchPrice() {
    try {
      const token = getToken(new ethers.JsonRpcProvider(contract.hardhatUrl))
      if (!token) return
      price.value = await token.price()
    } catch {
      price.value = null
    }
  }

  async function fetchBalance() {
    if (!blockchain.account || !contract.tokenAddress || !contract.tokenABI) {
      balance.value = null
      return
    }
    try {
      const token = getToken(new ethers.JsonRpcProvider(contract.hardhatUrl))
      if (!token) return
      balance.value = await token.balanceOf(blockchain.account)
    } catch {
      balance.value = null
    }
  }

  async function buy(ethAmount) {
    if (!blockchain.signer || !contract.tokenAddress || !contract.tokenABI) {
      throw new Error("Wallet no conectada o token no disponible")
    }
    buyLoading.value = true
    try {
      const token = getToken(blockchain.signer)
      const tx = await token.buy({ value: ethAmount })
      await tx.wait()
      await fetchBalance()
    } finally {
      buyLoading.value = false
    }
  }

  async function redeem(tokenAmount) {
    if (!blockchain.signer || !contract.tokenAddress || !contract.tokenABI) {
      throw new Error("Wallet no conectada o token no disponible")
    }
    redeemLoading.value = true
    try {
      const token = getToken(blockchain.signer)
      const tx = await token.redeem(tokenAmount)
      await tx.wait()
      await fetchBalance()
    } finally {
      redeemLoading.value = false
    }
  }

  async function approve(spender, amount) {
    if (!blockchain.signer || !contract.tokenAddress || !contract.tokenABI) {
      throw new Error("Wallet no conectada o token no disponible")
    }
    const token = getToken(blockchain.signer)
    const tx = await token.approve(spender, amount)
    return await tx.wait()
  }

  async function allowance(spender) {
    if (!blockchain.account || !contract.tokenAddress || !contract.tokenABI) return 0n
    const token = getToken(new ethers.JsonRpcProvider(contract.hardhatUrl))
    if (!token) return 0n
    return await token.allowance(blockchain.account, spender)
  }

  return { balance, price, buyLoading, redeemLoading, fetchPrice, fetchBalance, buy, redeem, approve, allowance, getToken }
})
