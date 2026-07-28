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
        <button @click="resumeCall(tc)"
          class="px-4 py-1.5 bg-red-600 text-white text-xs rounded hover:bg-red-700 transition-colors">
          Completar llamado
        </button>
      </div>
      <div v-if="temporalCalls.length > openTemporals.length"
        class="px-4 py-3 bg-gray-50 border border-gray-200 text-gray-500 text-sm rounded-lg">
        {{ temporalCalls.length - openTemporals.length }} llamado{{ temporalCalls.length - openTemporals.length > 1 ? 's' : '' }} {{ temporalCalls.length - openTemporals.length > 1 ? 'están' : 'está' }} cerrado{{ temporalCalls.length - openTemporals.length > 1 ? 's' : '' }} y ya no se puede{{ temporalCalls.length - openTemporals.length > 1 ? 'n' : '' }} completar.
      </div>
    </div>

    <div v-else-if="creating" class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
      <div class="px-4 py-3 bg-blue-50 border border-blue-200 text-blue-800 text-sm rounded-lg">
        {{ ens.txStep || 'Iniciando...' }}<br>
        <span class="text-xs">Aceptá la transacción en MetaMask.</span>
      </div>
    </div>

    <div v-else-if="createSuccess" class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
      <div class="px-4 py-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">
        Llamado creado correctamente.
      </div>
      <RouterLink to="/dashboard"
        class="inline-block px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors">
        Volver al Dashboard
      </RouterLink>
    </div>

    <div v-else>
      <!-- PASO 1: Registro ENS del llamado -->
      <div v-if="creationStep === 'ens'" class="bg-blue-50 border border-blue-200 rounded-lg p-6 max-w-lg space-y-4">
        <div class="flex items-center gap-2 text-sm text-gray-500 mb-2">
          <span class="font-bold text-red-600">Paso 1</span>
          <span>→</span>
          <span class="text-gray-400">Paso 2</span>
        </div>

        <p class="text-sm text-gray-600">
          Elegí un nombre para el llamado en el dominio
          <code class="bg-gray-100 px-1 rounded">llamados.cfp</code>.
        </p>

        <div v-if="registerError" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {{ registerError }}
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Nombre del llamado (ENS)</label>
          <div class="flex gap-2">
            <input :value="callEnsName" @input="callEnsName = $event.target.value.toLowerCase()" type="text" placeholder="mi-llamado"
              :disabled="!!callEnsTemporal"
              class="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500 disabled:bg-gray-100 disabled:text-gray-500" />
            <span class="flex items-center px-3 py-2 bg-gray-100 border border-gray-300 rounded-lg text-sm text-gray-500">
              .llamados.cfp
            </span>
          </div>
          <p v-if="callEnsName && !callNameAvailable && !callEnsTemporal" class="text-xs text-red-500 mt-1">
            Ese nombre ya está registrado. Elegí otro.
          </p>
          <p v-else-if="callEnsName && callNameAvailable" class="text-xs text-green-600 mt-1">
            Nombre disponible.
          </p>
        </div>

        <button v-if="!callEnsTemporal" @click="handleRegisterCallENS"
          :disabled="!callEnsName.trim() || !callNameAvailable || ens.loading"
          class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
          {{ ens.loading ? 'Registrando…' : 'Registrar nombre ENS' }}
        </button>

        <div v-else class="flex items-center gap-2 px-4 py-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">
          <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/></svg>
          Nombre <strong>{{ callEnsName }}.llamados.cfp</strong> registrado.
        </div>
      </div>

      <!-- PASO 2: Creación del llamado -->
      <div v-else class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
        <div class="flex items-center gap-2 text-sm text-gray-500 mb-2">
          <span class="text-green-600 font-bold">Paso 1 ✓</span>
          <span>→</span>
          <span class="font-bold text-red-600">Paso 2</span>
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Nombre ENS del llamado</label>
          <div class="flex gap-2">
            <input :value="callEnsName" disabled
              class="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-100 text-gray-500" />
            <span class="flex items-center px-3 py-2 bg-gray-100 border border-gray-300 rounded-lg text-sm text-gray-500">
              .llamados.cfp
            </span>
          </div>
        </div>

        <div v-if="createError" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {{ createError }}
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Título</label>
          <input v-model="callTitle" type="text" placeholder="Título del llamado"
            :disabled="!!selectedTemporal"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500 disabled:bg-gray-100 disabled:text-gray-500" />
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
          <textarea v-model="callDescription" rows="3" placeholder="Descripción del llamado"
            :disabled="!!selectedTemporal"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500 disabled:bg-gray-100 disabled:text-gray-500" />
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">
            Fecha de cierre
            <span class="text-gray-400 font-normal">(opcional — default 7 días)</span>
          </label>
          <input v-model="callClosingTime" type="datetime-local"
            :disabled="!!selectedTemporal"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500 disabled:bg-gray-100 disabled:text-gray-500" />
        </div>

        <div class="border-t border-gray-200 pt-4">
          <label class="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" v-model="requiresGuarantee"
              :disabled="!!selectedTemporal"
              class="w-4 h-4 text-red-600 border-gray-300 rounded focus:ring-red-500 disabled:opacity-50" />
            <span class="text-sm font-medium text-gray-700">Requiere garantía de oferta</span>
          </label>
          <p class="text-xs text-gray-400 mt-1 ml-7">Los oferentes deberán depositar tokens como garantía al presentar propuesta.</p>

          <div v-if="requiresGuarantee" class="mt-3 ml-7 space-y-2">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Monto de garantía (tokens)</label>
              <input v-model="guaranteeAmountInput" type="number" step="1" min="1" placeholder="10"
                :disabled="!!selectedTemporal"
                class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500 disabled:bg-gray-100 disabled:text-gray-500" />
            </div>
            <p v-if="guaranteeAmountInput && Number(guaranteeAmountInput) > 0" class="text-xs text-gray-500">
              Equivalente a {{ estimatedEthCost }} ETH (a {{ formatPrice(tokenStore.price) }} ETH/token)
            </p>
          </div>
        </div>

        <button @click="handleCreateCall"
          :disabled="!callTitle.trim() || !callDescription.trim() || creating"
          class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
          {{ creating ? 'Creando…' : 'Crear Llamado' }}
        </button>
      </div>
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

const creationStep = ref("ens")
const callEnsName = ref("")
const callNameAvailable = ref(false)
const callEnsTemporal = ref(null)
const callTitle = ref("")
const callDescription = ref("")
const callClosingTime = ref("")
const creating = ref(false)
const createError = ref(null)
const createSuccess = ref(false)
const temporalCalls = ref([])
const temporalCheckDone = ref(false)
const selectedTemporal = ref(null)
const registerError = ref(null)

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
  callEnsTemporal.value = null
  creationStep.value = "ens"
  callEnsName.value = ""
  callTitle.value = ""
  callDescription.value = ""
  callClosingTime.value = ""
  requiresGuarantee.value = false
  guaranteeAmountInput.value = ""

  if (!newAccount) {
    temporalCheckDone.value = true
    return
  }

  try {
    const res = await axios.get(`${contract.apiUrl}/calls-temporal/${newAccount}`)
    temporalCalls.value = res.data || []
  } catch {
    temporalCalls.value = []
  }

  const ensTemporal = await ens.fetchCallEnsTemporalByAddress(newAccount)
  if (ensTemporal && ensTemporal.name) {
    callEnsTemporal.value = ensTemporal
    callEnsName.value = ensTemporal.name
    if (ensTemporal.step >= 1) {
      creationStep.value = "call"
    }
  }

  temporalCheckDone.value = true
}, { immediate: true })

watch(callEnsName, async (val) => {
  if (!val || val.length < 2 || callEnsTemporal.value) {
    callNameAvailable.value = !callEnsTemporal.value && !!val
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

async function handleRegisterCallENS() {
  if (!callEnsName.value.trim() || !callNameAvailable.value) return

  registerError.value = null
  creating.value = true

  try {
    ens.txTotal = 1
    ens.txStep = "TX 1/1: Registrando nombre ENS..."
    ens.txCurrent = 1
    await ens.fetchConfig()
    await ens.registerCallENS(callEnsName.value.trim())

    const temp = { name: callEnsName.value.trim(), step: 1 }
    callEnsTemporal.value = temp
    creationStep.value = "call"
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      registerError.value = "Transacción rechazada en MetaMask"
      window.location.reload()
    } else if (err.reason) {
      registerError.value = err.reason
    } else if (err.response) {
      registerError.value = err.response.data.message || "Error en la API"
    } else {
      registerError.value = err.message || "Error inesperado"
    }
  } finally {
    creating.value = false
  }
}

async function handleCreateCall() {
  if (!blockchain.account || !blockchain.signer || !contract.factoryAddress || !contract.factoryABI) return
  if (!callEnsName.value.trim()) return

  creating.value = true
  createError.value = null
  createSuccess.value = false

  const title = callTitle.value.trim()
  const description = callDescription.value.trim()
  const callId = computeCallId(title, description)
  const ensName = callEnsName.value.trim()

  let closingTimestamp
  if (callClosingTime.value) {
    closingTimestamp = Math.floor(new Date(callClosingTime.value).getTime() / 1000)
  } else {
    closingTimestamp = Math.floor(Date.now() / 1000) + 7 * 24 * 3600
  }

  try {
    try {
      await axios.post(`${contract.apiUrl}/call-temporal`, {
        callId,
        creator: blockchain.account,
        title,
        description,
        closingTimestamp,
      })
    } catch { /* empty */ }

    const c = new ethers.Contract(contract.factoryAddress, contract.factoryABI, blockchain.signer)

    ens.txTotal = 3

    ens.txStep = "TX 1/3: Creando llamado en la blockchain..."
    ens.txCurrent = 1
    const tokenAddr = requiresGuarantee.value && contract.tokenAddress ? contract.tokenAddress : ethers.ZeroAddress
    const guaranteeAmt = requiresGuarantee.value && guaranteeAmountInput.value ? ethers.parseEther(String(guaranteeAmountInput.value)) : 0
    const tx = await c.create(callId, closingTimestamp, tokenAddr, guaranteeAmt)
    await tx.wait()

    await ens.saveCallEnsTemporal(callId, ensName, 1)

    const callData = await c.calls(callId)
    const cfpAddress = callData.cfp

    ens.txStep = "TX 2/2: Configurando resolución ENS..."
    ens.txCurrent = 2
    await ens.configureCallENS(ensName, cfpAddress, callId, { startStep: 1, total: 3 })

    await ens.saveCallEnsTemporal(callId, ensName, 4)

    const signature = await signCreateRequest(blockchain.signer, contract.factoryAddress, callId)
    await axios.post(`${contract.apiUrl}/create`, {
      callId,
      title,
      description,
      signature,
    })

    await ens.deleteCallEnsTemporal(callId)

    createSuccess.value = true
    callTitle.value = ""
    callDescription.value = ""
    callClosingTime.value = ""
    callEnsName.value = ""
    callEnsTemporal.value = null
    creationStep.value = "ens"
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      createError.value = "Firma rechazada en MetaMask"
      window.location.reload()
    } else if (err.response) {
      createError.value = err.response.data.message || "Error en la API"
    } else {
      createError.value = err.message || "Error inesperado"
    }
  } finally {
    creating.value = false
  }
}

async function resumeCall(temporal) {
  selectedTemporal.value = temporal

  const ensTemporal = await ens.fetchCallEnsTemporal(temporal.callId)
  if (ensTemporal && ensTemporal.name) {
    callEnsName.value = ensTemporal.name
    callEnsTemporal.value = ensTemporal
    creationStep.value = "call"
  }

  callTitle.value = temporal.title
  callDescription.value = temporal.description
  if (temporal.closingTimestamp) {
    const d = new Date(temporal.closingTimestamp * 1000)
    callClosingTime.value = d.toISOString().slice(0, 16)
  }

  creating.value = true
  createError.value = null
  createSuccess.value = false

  const step = ensTemporal ? ensTemporal.step : 0

  try {
    const c = new ethers.Contract(contract.factoryAddress, contract.factoryABI, blockchain.signer)

    ens.txTotal = 3

    if (step < 1) {
      ens.txStep = "TX 1/3: Creando llamado en la blockchain..."
      ens.txCurrent = 1
      const tx = await c.create(temporal.callId, temporal.closingTimestamp, ethers.ZeroAddress, 0)
      await tx.wait()
      if (ensTemporal?.name) await ens.saveCallEnsTemporal(temporal.callId, ensTemporal.name, 1)
    }

    const callData = await c.calls(temporal.callId)
    const cfpAddress = callData.cfp

    if (ensTemporal?.name && step < 4) {
      ens.txStep = "TX 2-3/3: Configurando resolución ENS..."
      ens.txCurrent = 2
      await ens.fetchConfig()
      await ens.configureCallENS(ensTemporal.name, cfpAddress, temporal.callId, { startStep: step < 1 ? 1 : step, total: 3 })
    }

    const signature = await signCreateRequest(blockchain.signer, contract.factoryAddress, temporal.callId)
    await axios.post(`${contract.apiUrl}/create`, {
      callId: temporal.callId,
      title: temporal.title,
      description: temporal.description,
      signature,
    })

    await ens.deleteCallEnsTemporal(temporal.callId)

    createSuccess.value = true
    selectedTemporal.value = null
    callEnsTemporal.value = null
    callEnsName.value = ""
    callTitle.value = ""
    callDescription.value = ""
    callClosingTime.value = ""
    creationStep.value = "ens"

    const res = await axios.get(`${contract.apiUrl}/calls-temporal/${blockchain.account}`)
    temporalCalls.value = res.data || []
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      createError.value = "Firma rechazada en MetaMask"
      window.location.reload()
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
