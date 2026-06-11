import { defineStore } from "pinia"
import { ref, computed, watch } from "vue"
import axios from "axios"
import { useBlockchainStore } from "./blockchain"
import { useContractStore } from "./contract"

export const useRegistrationStore = defineStore("registration", () => {
  const blockchain = useBlockchainStore()
  const contract = useContractStore()

  const status = ref(null)
  const nonce = ref(null)
  const name = ref("")
  const loading = ref(false)

  const isRegistered = computed(() =>
    status.value === "registered" || status.value === "authorized"
  )
  const isAuthorized = computed(() => status.value === "authorized")

  async function fetch() {
    loading.value = true
    if (!blockchain.account) {
      status.value = null
      nonce.value = null
      name.value = ""
      loading.value = false
      return
    }
    try {
      const res = await axios.get(`${contract.apiUrl}/registrations/${blockchain.account}`)
      status.value = res.data.status || null
      nonce.value = res.data.nonce ?? null
      name.value = res.data.name || ""
    } catch {
      status.value = null
      nonce.value = null
      name.value = ""
    } finally {
      loading.value = false
    }
  }

  watch(() => blockchain.account, fetch, { immediate: true })

  return { status, nonce, name, loading, isRegistered, isAuthorized, fetch }
})
