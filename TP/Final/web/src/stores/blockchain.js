import { defineStore } from "pinia"
import { ref, computed, markRaw } from "vue"
import { BrowserProvider, getAddress } from "ethers"

const HARHAT_CHAIN_ID = 31337

export const useBlockchainStore = defineStore("blockchain", () => {
  const ethers = window.ethereum ? markRaw(new BrowserProvider(window.ethereum)) : null
  const account = ref(null)
  const signer = ref(null)
  const chainId = ref(null)

  const isCorrectChain = computed(() => chainId.value === HARHAT_CHAIN_ID)

  async function connect() {
    try {
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" })
      await _setAccount(accounts)
      window.ethereum.on("accountsChanged", _setAccount)
      await _updateChainId()
      window.ethereum.on("chainChanged", async () => {
        await _updateChainId()
      })
    } catch (err) {
      if (err.code === 4001) {
        throw new Error("El usuario denegó la conexión de MetaMask")
      }
      throw err
    }
  }

  function disconnect() {
    account.value = null
    signer.value = null
  }

  async function init() {
    if (!ethers) return
    const accounts = await window.ethereum.request({ method: "eth_accounts" })
    if (accounts.length > 0) {
      await _setAccount(accounts)
      window.ethereum.on("accountsChanged", _setAccount)
      await _updateChainId()
      window.ethereum.on("chainChanged", async () => {
        await _updateChainId()
      })
    }
  }

  async function _updateChainId() {
    try {
      const id = await window.ethereum.request({ method: "eth_chainId" })
      chainId.value = parseInt(id, 16)
    } catch {
      chainId.value = null
    }
  }

  async function switchToHardhat() {
    const hexChainId = "0x" + HARHAT_CHAIN_ID.toString(16)
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: hexChainId }],
      })
    } catch (err) {
      if (err.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: hexChainId,
            chainName: "Hardhat Local",
            rpcUrls: ["http://127.0.0.1:8545"],
            nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
          }],
        })
      }
    }
  }

  async function _setAccount(accounts) {
    if (!accounts || accounts.length === 0) {
      account.value = null
      signer.value = null
      return
    }
    account.value = getAddress(accounts[0])
    signer.value = await ethers.getSigner(accounts[0])
  }

  return { ethers, account, signer, chainId, isCorrectChain, connect, disconnect, init, switchToHardhat }
})
