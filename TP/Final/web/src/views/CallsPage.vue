<template>
  <div>
    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Llamados</h1>

    <div class="flex gap-4 mb-6 flex-wrap">
      <input v-model="addressFilter" placeholder="Filtrar por nombre o dirección de creador"
        class="w-full sm:w-80 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
      <select v-model="statusFilter"
        class="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500">
        <option value="all">Todos</option>
        <option value="open">Abiertos</option>
        <option value="closed">Cerrados</option>
      </select>
    </div>

    <div v-if="loading" class="text-gray-500">Cargando llamados…</div>

    <div v-else-if="error" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      {{ error }}
    </div>

    <div v-else-if="filtered.length === 0" class="text-gray-500 text-sm">
      No hay llamados disponibles.
    </div>

    <template v-else>
      <section v-if="Object.keys(openFiltered).length > 0" class="mb-10">
        <h2 class="text-lg font-title font-semibold text-gray-900 mb-4">Llamados Abiertos</h2>

        <div v-for="(calls, creator) in openFiltered" :key="creator" class="mb-6">
          <h3 class="text-sm font-title font-mono text-gray-500 mb-2">
            Creador: <span class="text-gray-700">{{ calls[0]?.creatorName || shortAddress(creator) }}</span>
          </h3>

          <div class="space-y-3">
              <div v-for="c in calls" :key="c.callId"
              class="bg-white border border-gray-200 rounded-lg p-4 hover:border-green-300 transition-colors">
              <div class="flex items-start justify-between gap-4">
                <div class="min-w-0 flex-1">
                  <h4 class="text-sm font-semibold text-gray-900 truncate">{{ c.title }}</h4>
                  <p v-if="c.description" class="text-xs text-gray-500 mt-1 line-clamp-2">{{ c.description }}</p>
                  <div class="flex items-center gap-2 mt-1 flex-wrap">
                    <span v-if="c.guaranteeAmount && c.guaranteeAmount !== '0'"
                      class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-amber-100 text-amber-700">
                      Garantía: {{ formatTokens(c.guaranteeAmount) }} tokens
                    </span>
                  </div>
                  <p v-if="c.cfp" class="text-xs text-gray-400 mt-1 font-mono">
                    ENS llamado: {{ cfpEnsMap.get(c.cfp.toLowerCase()) || shortAddress(c.cfp) }}
                  </p>
                  <p class="text-xs text-gray-300 mt-1 line-clamp-2">CallId: {{ c.callId }}</p>
                </div>
                <div class="flex items-center gap-3 shrink-0">
                  <template v-if="userProposalsMap.has(c.callId)">
                    <span class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-purple-100 text-purple-700">
                      Ya presentaste propuesta
                    </span>
                    <button @click="downloadReceipt(c.callId)"
                      class="text-xs text-purple-600 hover:text-purple-700 underline whitespace-nowrap">
                      Descargar recibo
                    </button>
                  </template>
                  <RouterLink v-else-if="creator.toLowerCase() !== blockchain.account?.toLowerCase()" :to="`/submit-proposal/${c.callId}`"
                    class="text-xs text-red-600 hover:text-red-700 underline whitespace-nowrap">
                    Presentar propuesta
                  </RouterLink>
                  <div class="text-xs text-gray-400 whitespace-nowrap">
                    Cierra: {{ c.closingTimeFormatted }}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section v-if="Object.keys(closedFiltered).length > 0">
        <h2 class="text-lg font-title font-semibold text-gray-900 mb-4">Llamados Cerrados</h2>

        <div v-for="(calls, creator) in closedFiltered" :key="creator" class="mb-6">
          <h3 class="text-sm font-title font-mono text-gray-500 mb-2">
            Creador: <span class="text-gray-700">{{ calls[0]?.creatorName || shortAddress(creator) }}</span>
          </h3>

          <div class="space-y-3">
            <div v-for="c in calls" :key="c.callId"
              class="bg-white border border-gray-200 rounded-lg p-4 opacity-70 hover:opacity-100 transition-opacity">
              <div class="flex items-start justify-between gap-4">
                <div class="min-w-0 flex-1">
                  <h4 class="text-sm font-semibold text-gray-700 truncate">{{ c.title }}</h4>
                  <p v-if="c.description" class="text-xs text-gray-400 mt-1 line-clamp-2">{{ c.description }}</p>
                  <div class="flex items-center gap-2 mt-1 flex-wrap">
                    <span v-if="c.guaranteeAmount && c.guaranteeAmount !== '0'"
                      class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-amber-100 text-amber-700">
                      Garantía: {{ formatTokens(c.guaranteeAmount) }} tokens
                    </span>
                    <span v-if="c.finalized"
                      class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-blue-100 text-blue-700">
                      Finalizado
                    </span>
                    <span v-else-if="c.hasGuarantee"
                      class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-green-100 text-green-700">
                      En proceso de presentación de documentos finales
                    </span>
                    <span v-else
                      class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-500">
                      Cerrado
                    </span>
                  </div>
                  <p v-if="c.cfp" class="text-xs text-gray-400 mt-1 font-mono">
                    Llamado: {{ cfpEnsMap.get(c.cfp.toLowerCase()) || shortAddress(c.cfp) }}
                  </p>
                </div>
                <div class="flex items-center gap-3 shrink-0">
                  <template v-if="userProposalsMap.has(c.callId)">
                    <span class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-purple-100 text-purple-700 whitespace-nowrap">
                      Ya presentaste propuesta
                    </span>
                    <button @click="downloadReceipt(c.callId)"
                      class="text-xs text-purple-600 hover:text-purple-700 underline whitespace-nowrap">
                      Descargar recibo
                    </button>
                  </template>
                  <RouterLink :to="`/calls/${c.callId}`"
                    class="text-xs text-red-600 hover:text-red-700 underline font-medium whitespace-nowrap">
                    Ver detalle →
                  </RouterLink>
                  <div class="text-xs text-gray-400 whitespace-nowrap">
                    Cerró: {{ c.closingTimeFormatted }}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, reactive } from "vue"
import { RouterLink } from "vue-router"
import axios from "axios"
import { ethers } from "ethers"
import { useContractStore } from "../stores/contract"
import { useBlockchainStore } from "../stores/blockchain"
import { useEnsDisplay } from "../composables/useEnsDisplay"

const { apiUrl } = useContractStore()
const contract = useContractStore()
const blockchain = useBlockchainStore()
const { ensNameFor } = useEnsDisplay()

const loading = ref(true)
const error = ref(null)
const calls = ref([])
const addressFilter = ref("")
const statusFilter = ref("all")
const cfpEnsMap = reactive(new Map())
const userProposalsMap = reactive(new Map())

const filtered = computed(() => {
  return calls.value.filter(c => {
    if (!c.creator) return false
    if (addressFilter.value) {
      const filter = addressFilter.value.toLowerCase()
      if (!c.creator.toLowerCase().includes(filter) && !(c.creatorName && c.creatorName.toLowerCase().includes(filter))) return false
    }
    if (statusFilter.value === "open" && !c._open) return false
    if (statusFilter.value === "closed" && c._open) return false
    return true
  })
})

const openFiltered = computed(() => {
  const groups = {}
  for (const c of filtered.value) {
    if (!c.creator || !c._open) continue
    if (!groups[c.creator]) groups[c.creator] = []
    groups[c.creator].push(c)
  }
  return groups
})

const closedFiltered = computed(() => {
  const groups = {}
  for (const c of filtered.value) {
    if (!c.creator || c._open) continue
    if (!groups[c.creator]) groups[c.creator] = []
    groups[c.creator].push(c)
  }
  return groups
})

function shortAddress(addr) {
  return addr.slice(0, 6) + "…" + addr.slice(-4)
}

function formatTokens(wei) {
  try {
    const val = BigInt(wei)
    if (val === 0n) return "0"
    return ethers.formatEther(val)
  } catch {
    return wei
  }
}

function formatDate(isoString) {
  if (!isoString) return null
  const d = new Date(isoString)
  return d.toLocaleDateString("es-AR", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

async function downloadReceipt(callId) {
  try {
    const res = await axios.get(`${apiUrl}/calls/${callId}/receipt/${blockchain.account}`)
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `recibo-${callId.slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  } catch {
    alert("Error al descargar el recibo")
  }
}

onMounted(async () => {
  try {
    const res = await axios.get(`${apiUrl}/calls`)
    const now = new Date()
    calls.value = (res.data || [])
      .filter(c => c.creator)
      .map(c => ({
        ...c,
        closingTimeFormatted: formatDate(c.closingTime),
        _open: c.closingTime ? new Date(c.closingTime) > now : false,
      }))

    const cfpAddrs = [...new Set(calls.value.map(c => c.cfp).filter(Boolean))]
    await Promise.all(cfpAddrs.map(async (addr) => {
      const name = await ensNameFor(addr)
      if (name) cfpEnsMap.set(addr.toLowerCase(), name)
    }))

    const closedWithGuarantee = calls.value.filter(c => !c._open && c.guaranteeAmount && c.guaranteeAmount !== '0')
    if (closedWithGuarantee.length > 0 && contract.factoryAddress && contract.factoryABI) {
      try {
        const provider = new ethers.JsonRpcProvider(contract.hardhatUrl)
        const factory = new ethers.Contract(contract.factoryAddress, contract.factoryABI, provider)
        const cfpAbi = [
          "function finalized() view returns (bool)",
          "function guaranteeAmount() view returns (uint256)",
        ]
        await Promise.all(closedWithGuarantee.map(async (c) => {
          try {
            const callInfo = await factory.calls(c.callId)
            if (callInfo.cfp && callInfo.cfp !== ethers.ZeroAddress) {
              const cfp = new ethers.Contract(callInfo.cfp, cfpAbi, provider)
              c.finalized = await cfp.finalized()
              c.hasGuarantee = (await cfp.guaranteeAmount()) > 0n
            }
          } catch { /* empty */ }
        }))
      } catch { /* empty */ }
    }

    if (blockchain.account) {
      const guaranteeCalls = calls.value.filter(c => c.guaranteeAmount && c.guaranteeAmount !== '0')
      await Promise.all(guaranteeCalls.map(async (c) => {
        try {
          const res = await axios.get(`${apiUrl}/calls/${c.callId}/check-proposal/${blockchain.account}`)
          if (res.data.hasProposal) {
            userProposalsMap.set(c.callId, res.data)
          }
        } catch { /* empty */ }
      }))
    }

    for (const c of calls.value) {
      if (c.finalized === undefined) c.finalized = false
      if (c.hasGuarantee === undefined) c.hasGuarantee = !!(c.guaranteeAmount && c.guaranteeAmount !== '0')
    }
  } catch (err) {
    error.value = "Error al cargar los llamados"
  } finally {
    loading.value = false
  }
})
</script>
