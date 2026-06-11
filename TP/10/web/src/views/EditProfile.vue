<template>
  <div>
    <div class="mb-4">
      <RouterLink to="/dashboard" class="text-sm text-red-600 hover:text-red-700 underline">
        &larr; Volver al Dashboard
      </RouterLink>
    </div>

    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Editar Perfil</h1>

    <div v-if="!account" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Conectá tu wallet para editar tu perfil.
    </div>

    <div v-else-if="registration.loading" class="text-gray-500">Cargando información…</div>

    <div v-else-if="!registration.isRegistered" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Necesitás registrarte como creador primero.
      <RouterLink to="/register" class="text-red-600 hover:text-red-700 underline ml-1">Registrarse</RouterLink>
    </div>

    <div v-else class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
      <div class="space-y-2">
        <label class="block text-sm font-medium text-gray-700">Nombre actual</label>
        <p class="text-sm text-gray-500">{{ registration.name || '—' }}</p>
      </div>

      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">Nuevo nombre</label>
        <input
          v-model="newName"
          type="text"
          placeholder="Nuevo nombre"
          class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
        />
      </div>

      <div v-if="updateError" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
        {{ updateError }}
      </div>
      <div v-if="updateSuccess" class="px-4 py-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">
        Nombre actualizado correctamente.
      </div>

      <button
        @click="handleUpdate"
        :disabled="!newName.trim() || updating"
        class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {{ updating ? 'Actualizando…' : 'Actualizar Perfil' }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref } from "vue"
import { storeToRefs } from "pinia"
import axios from "axios"
import { signRegisterRequest } from "../utils/signatures.js"
import { useBlockchainStore } from "../stores/blockchain"
import { useContractStore } from "../stores/contract"
import { useRegistrationStore } from "../stores/registration"

const blockchain = useBlockchainStore()
const contract = useContractStore()
const { account } = storeToRefs(blockchain)
const registration = useRegistrationStore()

const newName = ref("")
const updating = ref(false)
const updateError = ref(null)
const updateSuccess = ref(false)

async function handleUpdate() {
  if (!blockchain.account || !blockchain.signer || !contract.factoryAddress) return
  if (registration.nonce === null || registration.nonce === undefined) return

  updating.value = true
  updateError.value = null
  updateSuccess.value = false

  try {
    const signature = await signRegisterRequest(
      blockchain.signer,
      contract.factoryAddress,
      registration.nonce,
      newName.value.trim()
    )

    await axios.patch(`${contract.apiUrl}/registrations/${blockchain.account}`, {
      name: newName.value.trim(),
      signature,
    })

    updateSuccess.value = true
    await registration.fetch()
    newName.value = ""
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      updateError.value = "Firma rechazada en MetaMask"
    } else if (err.response) {
      updateError.value = err.response.data.message || "Error en la API"
    } else {
      updateError.value = err.message || "Error inesperado"
    }
  } finally {
    updating.value = false
  }
}
</script>
