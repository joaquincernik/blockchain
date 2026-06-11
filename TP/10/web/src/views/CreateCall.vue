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

    <div v-else class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
      <div v-if="createError" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
        {{ createError }}
      </div>
      <div v-if="createSuccess" class="px-4 py-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">
        Llamado creado correctamente.
      </div>

      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">Título</label>
        <input
          v-model="callTitle"
          type="text"
          placeholder="Título del llamado"
          class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
        />
      </div>

      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
        <textarea
          v-model="callDescription"
          rows="3"
          placeholder="Descripción del llamado"
          class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
        />
      </div>

      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">
          Fecha de cierre
          <span class="text-gray-400 font-normal">(opcional — default 7 días)</span>
        </label>
        <input
          v-model="callClosingTime"
          type="datetime-local"
          class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
        />
      </div>

      <button
        @click="handleCreateCall"
        :disabled="!callTitle.trim() || !callDescription.trim() || creating"
        class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {{ creating ? 'Creando…' : 'Crear Llamado' }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref } from "vue"
import axios from "axios"
import { ethers } from "ethers"
import { signCreateRequest } from "../utils/signatures.js"
import { storeToRefs } from "pinia"
import { useBlockchainStore } from "../stores/blockchain"
import { useContractStore } from "../stores/contract"
import { useRoleStore } from "../stores/role"
import { useRegistrationStore } from "../stores/registration"

const blockchain = useBlockchainStore()
const contract = useContractStore()
const { account } = storeToRefs(blockchain)
const { role } = storeToRefs(useRoleStore())
const registration = useRegistrationStore()

const callTitle = ref("")
const callDescription = ref("")
const callClosingTime = ref("")
const creating = ref(false)
const createError = ref(null)
const createSuccess = ref(false)

function computeCallId(title, description) {
  const encoded = ethers.encodeRlp([
    ethers.toUtf8Bytes(title.trim()),
    ethers.toUtf8Bytes((description ?? "").trim()),
  ])
  return ethers.keccak256(encoded)
}

async function handleCreateCall() {
  if (!blockchain.account || !blockchain.signer || !contract.factoryAddress || !contract.factoryABI) return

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
    const c = new ethers.Contract(contract.factoryAddress, contract.factoryABI, blockchain.signer)
    const tx = await c.create(callId, closingTimestamp)
    await tx.wait()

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
