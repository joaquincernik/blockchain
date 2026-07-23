<template>
  <div>
    <div class="mb-4">
      <RouterLink to="/dashboard" class="text-sm text-red-600 hover:text-red-700 underline">
        &larr; Volver al Dashboard
      </RouterLink>
    </div>

    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Finalizar Llamado</h1>

    <div v-if="!blockchain.account" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Conectá tu wallet para finalizar el llamado.
    </div>

    <div v-else-if="loading" class="text-gray-500">Cargando información…</div>

    <div v-else-if="error" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      {{ error }}
    </div>

    <div v-else-if="success" class="px-4 py-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">
      Llamado finalizado correctamente. Los oferentes seleccionados pueden reclamar sus devoluciones.
    </div>

    <template v-else-if="callData">
      <div class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4 mb-6">
        <div class="text-sm text-gray-600">
          <strong>Llamado:</strong> <span class="font-mono text-xs">{{ callEnsName || callId }}</span>
        </div>
        <div class="text-sm text-gray-600">
          <strong>Monto de garantía:</strong> {{ formatTokens(callData.guaranteeAmount) }} tokens
        </div>
        <div class="text-sm text-gray-600">
          <strong>Propuestas presentadas:</strong> {{ proposals.length }}
        </div>
        <div v-if="deliveryTotal > 0" class="text-sm text-gray-600">
          <strong>Archivos entregados:</strong> {{ deliveredCount }} de {{ deliveryTotal }} ({{ deliveryPercent }}%)
          <div class="mt-1 w-full bg-gray-200 rounded-full h-2">
            <div class="h-2 rounded-full transition-all"
              :class="deliveryPercent === 100 ? 'bg-green-500' : deliveryPercent > 0 ? 'bg-amber-400' : 'bg-gray-300'"
              :style="{ width: deliveryPercent + '%' }"></div>
          </div>
        </div>
        <div v-if="callData.finalized" class="px-3 py-2 bg-blue-50 border border-blue-200 text-blue-700 text-xs rounded-lg">
          Este llamado ya fue finalizado.
        </div>
      </div>

      <div v-if="!callData.finalized && proposals.length > 0" class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
        <h2 class="text-lg font-title font-semibold text-gray-900">Seleccionar beneficiarios de devolución</h2>
        <p class="text-xs text-gray-500">Los beneficiarios marcados podrán reclamar la devolución de su garantía.</p>

        <div class="space-y-2">
          <label v-for="p in proposals" :key="p.proposalId"
            class="flex items-center gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer">
            <input type="checkbox" v-model="selectedProposers" :value="p.sender"
              class="w-4 h-4 text-red-600 border-gray-300 rounded focus:ring-red-500" />
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <div class="text-sm font-medium text-gray-700 truncate">{{ senderEnsMap.get(p.sender.toLowerCase()) || shortAddr(p.sender) }}</div>
                <span v-if="deliveryMap.get(p.proposalId) === true"
                  class="inline-block px-1.5 py-0.5 text-xs font-medium rounded bg-green-100 text-green-700">Entregó</span>
                <span v-else-if="deliveryMap.has(p.proposalId)"
                  class="inline-block px-1.5 py-0.5 text-xs font-medium rounded bg-red-100 text-red-600">Sin entrega</span>
              </div>
              <div class="text-xs text-gray-400">Propuesta: {{ p.proposalId.slice(0, 10) }}…</div>
              <button @click.stop="toggleFiles(p.proposalId)"
                class="text-xs text-red-600 hover:text-red-700 underline mt-1">
                {{ expandedProposal === p.proposalId ? 'Ocultar archivos' : 'Ver archivos' }}
              </button>
              <div v-if="expandedProposal === p.proposalId" class="mt-2 pl-2 border-l-2 border-gray-200">
                <div v-if="loadingFiles[p.proposalId]" class="text-xs text-gray-500">Cargando archivos…</div>
                <div v-else-if="filesError[p.proposalId]" class="text-xs text-red-500">{{ filesError[p.proposalId] }}</div>
                <ul v-else-if="filesMap[p.proposalId]?.length" class="space-y-1">
                  <li v-for="f in filesMap[p.proposalId]" :key="f.name" class="flex items-center gap-2 text-xs">
                    <a :href="`${contract.apiUrl}/files/${callId}/${p.proposalId}/${f.name}`" target="_blank"
                      class="text-red-600 hover:text-red-700 underline font-mono">
                      {{ f.name }}
                    </a>
                    <span class="text-gray-400">({{ (f.size / 1024).toFixed(1) }} KB)</span>
                  </li>
                </ul>
                <div v-else class="text-xs text-gray-400">No hay archivos disponibles</div>
              </div>
            </div>
          </label>
        </div>

        <div class="flex gap-2 text-xs text-gray-500">
          <button @click="selectAll" class="text-red-600 hover:text-red-700 underline">Seleccionar todos</button>
          <span>|</span>
          <button @click="deselectAll" class="text-red-600 hover:text-red-700 underline">Deseleccionar todos</button>
          <span>|</span>
          <button @click="selectNone" class="text-red-600 hover:text-red-700 underline">Ninguno (desierto)</button>
        </div>

        <div v-if="txStep" class="px-4 py-3 bg-blue-50 border border-blue-200 text-blue-700 text-sm rounded-lg">
          {{ txStep }}
        </div>

        <div v-if="finalizeError" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {{ finalizeError }}
        </div>

        <button @click="handleFinalize"
          :disabled="finalizing"
          class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors">
          {{ finalizing ? 'Finalizando…' : 'Finalizar llamado' }}
        </button>
      </div>

      <div v-else-if="!callData.finalized && proposals.length === 0"
        class="px-4 py-3 bg-gray-50 border border-gray-200 text-gray-500 text-sm rounded-lg">
        No hay propuestas presentadas en este llamado.
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, watch, reactive } from "vue"
import { useRoute } from "vue-router"
import { ethers } from "ethers"
import { storeToRefs } from "pinia"
import axios from "axios"
import { useContractStore } from "../stores/contract"
import { useBlockchainStore } from "../stores/blockchain"
import { useEnsDisplay } from "../composables/useEnsDisplay"

const contract = useContractStore()
const blockchain = useBlockchainStore()
const { account } = storeToRefs(blockchain)
const { ensNameFor } = useEnsDisplay()
const route = useRoute()

const callId = computed(() => route.params.callId)

const loading = ref(true)
const error = ref(null)
const success = ref(false)
const finalizing = ref(false)
const finalizeError = ref(null)
const txStep = ref("")

const callData = ref(null)
const proposals = ref([])
const selectedProposers = ref([])
const senderEnsMap = reactive(new Map())
const callEnsName = ref(null)
const deliveryMap = reactive(new Map())
const deliveredCount = ref(0)
const deliveryTotal = ref(0)

const expandedProposal = ref(null)
const filesMap = ref({})
const loadingFiles = ref({})
const filesError = ref({})

const deliveryPercent = computed(() => {
  if (deliveryTotal.value === 0) return 0
  return Math.round((deliveredCount.value / deliveryTotal.value) * 100)
})

function shortAddr(addr) {
  return addr ? addr.slice(0, 6) + "…" + addr.slice(-4) : ""
}

function formatTokens(wei) {
  try {
    return ethers.formatEther(BigInt(wei))
  } catch {
    return "0"
  }
}

function selectAll() {
  selectedProposers.value = proposals.value.map(p => p.sender)
}

function deselectAll() {
  selectedProposers.value = []
}

function selectNone() {
  selectedProposers.value = []
}

async function toggleFiles(proposalId) {
  if (expandedProposal.value === proposalId) {
    expandedProposal.value = null
    return
  }
  expandedProposal.value = proposalId
  if (filesMap.value[proposalId]) return

  loadingFiles.value = { ...loadingFiles.value, [proposalId]: true }
  try {
    const res = await axios.get(`${contract.apiUrl}/files/${callId.value}/${proposalId}`)
    filesMap.value = { ...filesMap.value, [proposalId]: res.data }
  } catch {
    filesError.value = { ...filesError.value, [proposalId]: "Error al cargar archivos" }
  } finally {
    loadingFiles.value = { ...loadingFiles.value, [proposalId]: false }
  }
}

async function handleFinalize() {
  if (!blockchain.signer || !contract.factoryAddress || !contract.factoryABI) return

  finalizing.value = true
  finalizeError.value = null
  txStep.value = "Finalizando llamado..."

  try {
    const c = new ethers.Contract(contract.factoryAddress, contract.factoryABI, blockchain.signer)
    const tx = await c.finalizeCall(callId.value, selectedProposers.value)
    await tx.wait()
    success.value = true
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      finalizeError.value = "Transacción rechazada en MetaMask"
    } else if (err.reason) {
      finalizeError.value = err.reason
    } else {
      finalizeError.value = err.message || "Error al finalizar"
    }
  } finally {
    finalizing.value = false
    txStep.value = ""
  }
}

watch([() => contract.factoryAddress, () => contract.factoryABI], async () => {
  if (!contract.factoryAddress || !contract.factoryABI) return
  try {
    const provider = new ethers.JsonRpcProvider(contract.hardhatUrl)
    const c = new ethers.Contract(contract.factoryAddress, contract.factoryABI, provider)
    const callInfo = await c.calls(callId.value)

    if (callInfo.creator === ethers.ZeroAddress) {
      error.value = "El llamado no existe"
      loading.value = false
      return
    }

    const cfpAbi = [
      "function guaranteeAmount() view returns (uint256)",
      "function finalized() view returns (bool)",
      "function proposalCount() view returns (uint256)",
      "function proposals(uint256) view returns (bytes32)",
      "function proposalData(bytes32) view returns (tuple(address sender, uint256 blockNumber, uint256 timestamp))"
    ]
    const cfp = new ethers.Contract(callInfo.cfp, cfpAbi, provider)

    const ga = await cfp.guaranteeAmount()
    const fin = await cfp.finalized()
    const pCount = Number(await cfp.proposalCount())

    const props = []
    for (let i = 0; i < pCount; i++) {
      const pHash = await cfp.proposals(i)
      const pData = await cfp.proposalData(pHash)
      props.push({ proposalId: pHash, sender: pData.sender })
    }

    callData.value = {
      creator: callInfo.creator,
      cfp: callInfo.cfp,
      guaranteeAmount: ga.toString(),
      finalized: fin,
    }
    proposals.value = props

    if (props.length > 0) {
      try {
        const propRes = await axios.get(`${contract.apiUrl}/deliveries/${callId.value}/proposals`)
        const deliveryProps = propRes.data || []
        deliveryTotal.value = deliveryProps.length
        deliveredCount.value = deliveryProps.filter(p => p.delivered).length
        for (const p of deliveryProps) {
          deliveryMap.set(p.proposalId, p.delivered)
        }
      } catch { /* empty */ }
    }

    ensNameFor(callInfo.cfp).then(name => {
      callEnsName.value = name
    })

    for (const p of props) {
      ensNameFor(p.sender).then(name => {
        senderEnsMap.set(p.sender.toLowerCase(), name || shortAddr(p.sender))
      })
    }
  } catch (err) {
    error.value = err.message || "Error al cargar el llamado"
  } finally {
    loading.value = false
  }
}, { immediate: true })
</script>
