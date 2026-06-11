import { defineStore } from "pinia"
import { computed } from "vue"
import { useBlockchainStore } from "./blockchain"
import { useContractStore } from "./contract"

export const useRoleStore = defineStore("role", () => {
  const blockchain = useBlockchainStore()
  const contract = useContractStore()

  const role = computed(() => {
    if (!blockchain.account) return null
    const addr = blockchain.account.toLowerCase()
    if (contract.adminAddress && addr === contract.adminAddress.toLowerCase()) return "admin"
    if (contract.ownerAddress && addr === contract.ownerAddress.toLowerCase()) return "owner"
    return "external"
  })

  return { role }
})
