<template>
  <div>
    <h1 class="text-2xl font-bold text-gray-900 mb-6">Dashboard de Creador</h1>

    <div v-if="!account" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Conectá tu wallet para ver tu dashboard.
    </div>

    <div v-else-if="role === 'admin'" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      El panel de creador no está disponible para la cuenta administradora.
    </div>

    <div v-else-if="loading" class="text-gray-500">Cargando información…</div>

    <div v-else-if="error" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      {{ error }}
    </div>

    <template v-else>
      <div class="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
        <h2 class="text-lg font-semibold text-gray-900">Estado de Registración</h2>

        <div class="flex items-center gap-2">
          <span class="text-sm text-gray-500">Estado:</span>
          <RegistrationStatus :status="status" />
        </div>

        <div v-if="nonce !== null" class="text-sm text-gray-500">
          Nonce: <span class="font-mono text-gray-700">{{ nonce }}</span>
        </div>

        <div v-if="!isRegistered" class="text-sm">
          <RouterLink to="/register" class="text-red-600 hover:text-red-700 underline">
            Registrarse como creador
          </RouterLink>
        </div>
      </div>

      <div v-if="isRegistered" class="bg-white border border-gray-200 rounded-lg p-6 mt-6 space-y-4">
        <h2 class="text-lg font-semibold text-gray-900">Actualizar Perfil</h2>

        <div class="space-y-2">
          <label class="block text-sm font-medium text-gray-700">Nombre actual</label>
          <p class="text-sm text-gray-500">{{ currentName }}</p>
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Nuevo nombre</label>
          <input
            v-model="newName"
            type="text"
            placeholder="Nuevo nombre"
            class="w-full max-w-md px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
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
    </template>
  </div>
</template>

<script setup>
import { ref, watch } from "vue"
import axios from "axios"
import RegistrationStatus from "../components/RegistrationStatus.vue"
import { signRegisterRequest } from "../utils/signatures.js"

const props = defineProps(["account", "signer", "role", "apiUrl", "hardhatUrl", "factoryAddress"])

const loading = ref(true)
const error = ref(null)
const status = ref("pending")
const nonce = ref(null)
const currentName = ref("")
const newName = ref("")
const updating = ref(false)
const updateError = ref(null)
const updateSuccess = ref(false)

const isRegistered = ref(false)

async function loadRegistration() {
  if (!props.account) return
  loading.value = true
  error.value = null
  try {
    const res = await axios.get(`${props.apiUrl}/registrations/${props.account}`)
    status.value = res.data.status || "pending"
    nonce.value = res.data.nonce ?? null
    currentName.value = res.data.name || ""
    isRegistered.value = res.data.status === "registered" || res.data.status === "authorized"
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

watch(() => props.account, async () => { //es como un computed pero con funciones
  await loadRegistration()
}, { immediate: true })

async function handleUpdate() {
  if (!props.account || !props.signer || !props.factoryAddress) return
  if (nonce.value === null || nonce.value === undefined) return

  updating.value = true
  updateError.value = null
  updateSuccess.value = false

  try {
    const signature = await signRegisterRequest(
      props.signer,
      props.factoryAddress,
      nonce.value,
      newName.value.trim()
    )

    await axios.patch(`${props.apiUrl}/registrations/${props.account}`, {
      name: newName.value.trim(),
      signature,
    })

    updateSuccess.value = true
    await loadRegistration()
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
