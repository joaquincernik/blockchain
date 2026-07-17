import { defineStore } from "pinia"
import { ref, shallowRef, markRaw } from "vue"
import { BrowserProvider, getAddress } from "ethers"

export const useBlockchainStore = defineStore("blockchain", () => {
  const ethers = window.ethereum ? markRaw(new BrowserProvider(window.ethereum)) : null
  const account = ref(null)
  const signer = ref(null)

  async function connect() {
    try {
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" })
      await _setAccount(accounts)
      window.ethereum.on("accountsChanged", _setAccount)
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
    }
    window.ethereum.on("chainChanged", () => {
      location.reload()
    })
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

  return { ethers, account, signer, connect, disconnect, init }
})
