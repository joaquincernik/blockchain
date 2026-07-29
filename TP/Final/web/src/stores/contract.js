import { defineStore } from "pinia"
import { ref } from "vue"
import axios from "axios"
import { ethers } from "ethers"

export const useContractStore = defineStore("contract", () => {
  const apiUrl = "http://127.0.0.1:5000"
  const hardhatUrl = "http://127.0.0.1:8545"

  const factoryABI = ref(null)
  const cfpABI = ref(null)
  const factoryAddress = ref(null)
  const adminAddress = ref(null)
  const ownerAddress = ref(null)

  const tokenAddress = ref(null)
  const tokenABI = ref(null)

  async function fetchConfig() {
    const requests = [
      axios.get(`${apiUrl}/contract-owner`).then(r => { ownerAddress.value = r.data.address }).catch(() => {}),
      axios.get(`${apiUrl}/admin/address`).then(r => { adminAddress.value = r.data.address }).catch(() => {}),
      axios.get(`${apiUrl}/contract-abi`).then(r => {
        factoryABI.value = r.data.factoryABI
        cfpABI.value = r.data.cfpABI
      }).catch(() => {}),
      axios.get(`${apiUrl}/contract-address`).then(r => { factoryAddress.value = r.data.address }).catch(() => {}),
      axios.get(`${apiUrl}/token/config`).then(r => {
        tokenAddress.value = r.data.address
        tokenABI.value = r.data.abi
      }).catch(() => {}),
    ]
    await Promise.all(requests)
  }

  function getContract(signerOrProvider) {
    if (!factoryAddress.value || !factoryABI.value) return null
    return new ethers.Contract(factoryAddress.value, factoryABI.value, signerOrProvider)
  }

  return { apiUrl, hardhatUrl, factoryABI, cfpABI, factoryAddress, adminAddress, ownerAddress, tokenAddress, tokenABI, fetchConfig, getContract }
})
