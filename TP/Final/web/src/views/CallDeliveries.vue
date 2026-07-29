<template>
  <div>
    <div class="mb-4">
      <RouterLink to="/calls" class="text-sm text-red-600 hover:text-red-700 underline">
        &larr; Volver a Llamados
      </RouterLink>
    </div>

    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Entregas del Llamado</h1>

    <div v-if="loading" class="text-gray-500">Cargando entregas…</div>

    <div v-else-if="error" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      {{ error }}
    </div>

    <div v-else-if="!callClosed"
      class="px-4 py-3 bg-gray-50 border border-gray-200 text-gray-500 text-sm rounded-lg">
      Las entregas estarán disponibles después del cierre del llamado.
    </div>

    <div v-else-if="proposals.length === 0" class="text-gray-500 text-sm">
      No hay propuestas presentadas para este llamado.
    </div>

    <div v-else class="space-y-4">
      <div v-for="p in proposals" :key="p.proposalId"
        class="bg-white border border-gray-200 rounded-lg p-4">
        <div class="flex items-start justify-between gap-4">
          <div class="min-w-0 flex-1">
            <h3 class="text-sm font-semibold text-gray-900 font-mono break-all">{{ p.proposalId.slice(0, 20) }}…</h3>
            <div class="text-xs text-gray-500 mt-1">
              Presentada: {{ p.timestamp }}
            </div>
            <div class="text-xs text-gray-500">
              Presentante: <span class="font-mono">{{ ensNames[p.sender] || p.sender.slice(0, 10) }}…</span>
            </div>
            <div class="mt-2">
              <span v-if="p.delivered"
                class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                Entregada {{ p.deliveryTimestamp }}
              </span>
              <span v-else
                class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">
                Sin entrega
              </span>
            </div>
          </div>
          <div class="shrink-0">
            <button v-if="p.delivered" @click="toggleFiles(p.proposalId)"
              class="text-xs text-red-600 hover:text-red-700 underline">
              {{ expandedProposal === p.proposalId ? 'Ocultar archivos' : 'Ver archivos' }}
            </button>
          </div>
        </div>

        <div v-if="expandedProposal === p.proposalId" class="mt-3 pt-3 border-t border-gray-100">
          <div v-if="loadingFiles[p.proposalId]" class="text-xs text-gray-500">Cargando archivos…</div>
          <div v-else-if="filesError[p.proposalId]" class="text-xs text-red-500">{{ filesError[p.proposalId] }}</div>
          <ul v-else-if="filesMap[p.proposalId]?.length" class="space-y-1">
            <li v-for="f in filesMap[p.proposalId]" :key="f.name" class="flex items-center gap-2 text-xs">
              <a :href="`${apiUrl}/files/${callId}/${p.proposalId}/${f.name}`" target="_blank"
                class="text-red-600 hover:text-red-700 underline font-mono">
                {{ f.name }}
              </a>
              <span class="text-gray-400">({{ (f.size / 1024).toFixed(1) }} KB)</span>
            </li>
          </ul>
          <div v-else class="text-xs text-gray-400">No hay archivos disponibles</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from "vue"
import { useRoute } from "vue-router"
import axios from "axios"
import { useContractStore } from "../stores/contract"
import { useEnsDisplay } from "../composables/useEnsDisplay"

const { apiUrl } = useContractStore()
const route = useRoute()
const callId = computed(() => route.params.callId)
const { ensNameFor } = useEnsDisplay()

const loading = ref(true)
const error = ref(null)
const callClosed = ref(false)
const proposals = ref([])
const expandedProposal = ref(null)
const filesMap = ref({})
const loadingFiles = ref({})
const filesError = ref({})
const ensNames = ref({})

onMounted(async () => {
  try {
    try {
      const res = await axios.get(`${apiUrl}/closing-time/${callId.value}`)
      const closingTime = new Date(res.data.closingTime)
      callClosed.value = closingTime < new Date()
    } catch { /* empty */ }

    if (!callClosed.value) {
      loading.value = false
      return
    }

    const res = await axios.get(`${apiUrl}/deliveries/${callId.value}/proposals`)
    proposals.value = res.data
    const senders = [...new Set(res.data.map(p => p.sender))]
    const results = await Promise.all(senders.map(async (addr) => {
      const name = await ensNameFor(addr)
      return { addr, name }
    }))
    const map = {}
    for (const { addr, name } of results) {
      map[addr] = name
    }
    ensNames.value = map
  } catch {
    error.value = "Error al cargar entregas"
  } finally {
    loading.value = false
  }
})

async function toggleFiles(proposalId) {
  if (expandedProposal.value === proposalId) {
    expandedProposal.value = null
    return
  }
  expandedProposal.value = proposalId
  if (filesMap.value[proposalId]) return

  loadingFiles.value = { ...loadingFiles.value, [proposalId]: true }
  try {
    const res = await axios.get(`${apiUrl}/files/${callId.value}/${proposalId}`)
    filesMap.value = { ...filesMap.value, [proposalId]: res.data }
  } catch {
    filesError.value = { ...filesError.value, [proposalId]: "Error al cargar archivos" }
  } finally {
    loadingFiles.value = { ...loadingFiles.value, [proposalId]: false }
  }
}
</script>
