<template>
  <div>
    <div class="mb-4">
      <RouterLink to="/dashboard" class="text-sm text-red-600 hover:text-red-700 underline">
        &larr; Volver al Dashboard
      </RouterLink>
    </div>

    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Crear Llamado</h1>

    <div v-if="!account" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Conectá tu wallet para crear un llamado.
    </div>

    <div v-else-if="role === 'admin'" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      La cuenta administradora no puede crear llamados.
    </div>

    <div v-else-if="!registration.isAuthorized" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Necesitás estar autorizado como creador para crear llamados.
      <RouterLink to="/dashboard" class="text-red-600 hover:text-red-700 underline ml-1">Ver estado</RouterLink>
    </div>

    <div v-else-if="!temporalCheckDone" class="px-4 py-3 bg-gray-50 border border-gray-200 text-gray-500 text-sm rounded-lg max-w-lg">
      Verificando llamados pendientes…
    </div>

    <div v-else-if="openTemporals.length > 0 && !selectedTemporal" class="space-y-4 max-w-lg">
      <div class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
        Tenés {{ openTemporals.length }} llamado{{ openTemporals.length > 1 ? 's' : '' }} pendiente{{ openTemporals.length > 1 ? 's' : '' }} por completar. Completalo antes de crear uno nuevo.
      </div>
      <div v-for="tc in openTemporals" :key="tc.callId"
        class="bg-white border border-gray-200 rounded-lg p-4 space-y-2">
        <div class="text-sm font-medium text-gray-900">{{ tc.title }}</div>
        <div class="text-xs text-gray-500 truncate">{{ tc.description }}</div>
        <button @click="selectedTemporal = tc"
          class="px-4 py-1.5 bg-red-600 text-white text-xs rounded hover:bg-red-700 transition-colors">
          Completar llamado
        </button>
      </div>
      <div v-if="temporalCalls.length > openTemporals.length"
        class="px-4 py-3 bg-gray-50 border border-gray-200 text-gray-500 text-sm rounded-lg">
        {{ temporalCalls.length - openTemporals.length }} llamado{{ temporalCalls.length - openTemporals.length > 1 ? 's' : '' }} {{ temporalCalls.length - openTemporals.length > 1 ? 'están' : 'está' }} cerrado{{ temporalCalls.length - openTemporals.length > 1 ? 's' : '' }} y ya no se puede{{ temporalCalls.length - openTemporals.length > 1 ? 'n' : '' }} completar.
      </div>
    </div>

    <div v-else-if="selectedTemporal" class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
      <div v-if="createError" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
        {{ createError }}
      </div>
      <div v-if="createSuccess" class="px-4 py-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">
        Llamado completado correctamente.
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">Título</label>
        <input :value="selectedTemporal.title" disabled
          class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-100" />
      </div>
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
        <textarea :value="selectedTemporal.description" disabled rows="3"
          class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-100" />
      </div>
      <button @click="handleContinueCall"
        :disabled="creating"
        class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors">
        {{ creating ? 'Completando…' : 'Completar llamado' }}
      </button>
    </div>

    <div v-else-if="creating" class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
      <div class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
        {{ ens.txStep || 'Iniciando...' }}<br>
        <span class="text-xs">Aceptá la transacción en MetaMask.</span>
      </div>
    </div>

    <div v-else class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
      <div v-if="createError" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
        {{ createError }}
      </div>
      <div v-if="createSuccess" class="px-4 py-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">
        Llamado creado correctamente.
      </div>

      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">Nombre del llamado (ENS)</label>
        <div class="flex gap-2">
          <input v-model="callEnsName" type="text" placeholder="mi-llamado"
            class="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
          <span class="flex items-center px-3 py-2 bg-gray-100 border border-gray-300 rounded-lg text-sm text-gray-500">
            .llamados.cfp
          </span>
        </div>
        <p v-if="callEnsName && !callNameAvailable" class="text-xs text-red-500 mt-1">
          Ese nombre ya está registrado. Elegí otro.
        </p>
        <p v-else-if="callEnsName && callNameAvailable" class="text-xs text-green-600 mt-1">
          Nombre disponible.
        </p>
      </div>

      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">Título</label>
        <input v-model="callTitle" type="text" placeholder="Título del llamado"
          class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
      </div>

      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
        <textarea v-model="callDescription" rows="3" placeholder="Descripción del llamado"
          class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
      </div>

      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">
          Fecha de cierre
          <span class="text-gray-400 font-normal">(opcional — default 7 días)</span>
        </label>
        <input v-model="callClosingTime" type="datetime-local"
          class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
      </div>

      <div class="border-t border-gray-200 pt-4">
        <label class="flex items-center gap-3 cursor-pointer">
          <input type="checkbox" v-model="requiresGuarantee"
            class="w-4 h-4 text-red-600 border-gray-300 rounded focus:ring-red-500" />
          <span class="text-sm font-medium text-gray-700">Requiere garantía de oferta</span>
        </label>
        <p class="text-xs text-gray-400 mt-1 ml-7">Los oferentes deberán depositar tokens como garantía al presentar propuesta.</p>

        <div v-if="requiresGuarantee" class="mt-3 ml-7 space-y-2">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Monto de garantía (tokens)</label>
            <input v-model="guaranteeAmountInput" type="number" step="1" min="1" placeholder="10"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
          </div>
          <p v-if="guaranteeAmountInput && Number(guaranteeAmountInput) > 0" class="text-xs text-gray-500">
            Equivalente a {{ estimatedEthCost }} ETH (a {{ formatPrice(tokenStore.price) }} ETH/token)
          </p>
        </div>
      </div>

      <button @click="handleCreateCall"
        :disabled="!callTitle.trim() || !callDescription.trim() || !callEnsName.trim() || !callNameAvailable || creating"
        class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
        {{ creating ? 'Creando…' : 'Crear Llamado' }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from "vue"
import axios from "axios"
import { ethers } from "ethers"
import { signCreateRequest } from "../utils/signatures.js"
import { storeToRefs } from "pinia"
import { useBlockchainStore } from "../stores/blockchain"
import { useContractStore } from "../stores/contract"
import { useRoleStore } from "../stores/role"
import { useRegistrationStore } from "../stores/registration"
import { useEnsStore } from "../stores/ens"
import { useTokenStore } from "../stores/token"

const blockchain = useBlockchainStore()
const contract = useContractStore()
const { account } = storeToRefs(blockchain)
const { role } = storeToRefs(useRoleStore())
const registration = useRegistrationStore()
const ens = useEnsStore()
const tokenStore = useTokenStore()

const callTitle = ref("")
const callDescription = ref("")
const callClosingTime = ref("")
const callEnsName = ref("")
const callNameAvailable = ref(false)
const creating = ref(false)
const createError = ref(null)
const createSuccess = ref(false)
const temporalCalls = ref([])
const temporalCheckDone = ref(false)
const selectedTemporal = ref(null)

const requiresGuarantee = ref(false)
const guaranteeAmountInput = ref("")

watch(requiresGuarantee, async (val) => {
  if (val && !tokenStore.price) {
    try { await tokenStore.fetchPrice() } catch { /* empty */ }
  }
})

const estimatedEthCost = computed(() => {
  if (!guaranteeAmountInput.value || !tokenStore.price) return "0"
  const amount = ethers.parseEther(String(guaranteeAmountInput.value))
  const cost = amount * tokenStore.price / ethers.parseEther("1")
  return ethers.formatEther(cost)
})

function formatPrice(wei) {
  return ethers.formatEther(wei)
}

const openTemporals = computed(() =>
  temporalCalls.value.filter(tc => tc.closingTimestamp * 1000 > Date.now()),
)

watch(() => blockchain.account, async (newAccount) => {
  temporalCheckDone.value = false
  temporalCalls.value = []
  selectedTemporal.value = null

  if (!newAccount) {
    temporalCheckDone.value = true
    return
  }

  try {
    const res = await axios.get(`${contract.apiUrl}/calls-temporal/${newAccount}`)
    temporalCalls.value = res.data || []
  } catch {
    temporalCalls.value = []
  } finally {
    temporalCheckDone.value = true
  }
}, { immediate: true })

watch(callEnsName, async (val) => {
  if (!val || val.length < 2) {
    callNameAvailable.value = false
    return
  }
  try {
    callNameAvailable.value = await ens.checkNameAvailable(val, "llamados.cfp")
  } catch {
    callNameAvailable.value = false
  }
})

function computeCallId(title, description) {
  const encoded = ethers.encodeRlp([
    ethers.toUtf8Bytes(title.trim()),
    ethers.toUtf8Bytes((description ?? "").trim()),
  ])
  return ethers.keccak256(encoded)
}

async function handleCreateCall() {
  if (!blockchain.account || !blockchain.signer || !contract.factoryAddress || !contract.factoryABI) return
  if (!callEnsName.value.trim() || !callNameAvailable.value) return

  creating.value = true
  createError.value = null
  createSuccess.value = false

  const title = callTitle.value.trim()
  const description = callDescription.value.trim()
  const callId = computeCallId(title, description)

  let closingTimestamp
  if (callClosingTime.value) {
    closingTimestamp = Math.floor(new Date(callClosingTime.value).getTime() / 1000)
  } else {
    closingTimestamp = Math.floor(Date.now() / 1000) + 7 * 24 * 3600
  }

  try {
    ens.txTotal = 5

    // TX 1/5: Registrar nombre ENS del llamado
    ens.txStep = "TX 1/5: Registrando nombre ENS..."
    ens.txCurrent = 1
    await ens.fetchConfig()
    await ens.registerCallENS(callEnsName.value.trim())

    // TX 2/5: Crear llamado en el contrato
    ens.txStep = "TX 2/5: Creando llamado en la blockchain..."
    ens.txCurrent = 2
    const c = new ethers.Contract(contract.factoryAddress, contract.factoryABI, blockchain.signer)

    const tokenAddr = requiresGuarantee.value && contract.tokenAddress ? contract.tokenAddress : ethers.ZeroAddress
    const guaranteeAmt = requiresGuarantee.value && guaranteeAmountInput.value ? ethers.parseEther(String(guaranteeAmountInput.value)) : 0
    const tx = await c.create(callId, closingTimestamp, tokenAddr, guaranteeAmt)
    await tx.wait()

    // 3. Obtener dirección del CFP desplegado
    const callData = await c.calls(callId)
    const cfpAddress = callData.cfp

    // TX 3-5/5: Configurando resolución ENS completa (directa + inversa)
    await ens.configureCallENS(callEnsName.value.trim(), cfpAddress, callId, { startStep: 3, total: 5 })

    try {
      await axios.post(`${contract.apiUrl}/call-temporal`, {
        callId,
        creator: blockchain.account,
        title,
        description,
        closingTimestamp,
      })
    } catch { /* empty */ }

    const signature = await signCreateRequest(blockchain.signer, contract.factoryAddress, callId)
    await axios.post(`${contract.apiUrl}/create`, {
      callId,
      title,
      description,
      signature,
    })

    createSuccess.value = true
    callTitle.value = ""
    callDescription.value = ""
    callClosingTime.value = ""
    callEnsName.value = ""
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      createError.value = "Firma rechazada en MetaMask"
    } else if (err.response) {
      createError.value = err.response.data.message || "Error en la API"
    } else {
      createError.value = err.message || "Error inesperado"
    }
  } finally {
    creating.value = false
  }
}

async function handleContinueCall() {
  if (!blockchain.account || !blockchain.signer || !contract.factoryAddress || !contract.factoryABI || !selectedTemporal.value) return

  creating.value = true
  createError.value = null
  createSuccess.value = false

  const temporal = selectedTemporal.value

  try {
    const signature = await signCreateRequest(blockchain.signer, contract.factoryAddress, temporal.callId)

    await axios.post(`${contract.apiUrl}/create`, {
      callId: temporal.callId,
      title: temporal.title,
      description: temporal.description,
      signature,
    })

    createSuccess.value = true
    selectedTemporal.value = null

    const res = await axios.get(`${contract.apiUrl}/calls-temporal/${blockchain.account}`)
    temporalCalls.value = res.data || []
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      createError.value = "Firma rechazada en MetaMask"
    } else if (err.response) {
      createError.value = err.response.data.message || "Error en la API"
    } else {
      createError.value = err.message || "Error inesperado"
    }
  } finally {
    creating.value = false
  }
}
</script>
