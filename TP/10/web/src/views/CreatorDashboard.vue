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

      <div v-if="isAuthorized" class="bg-white border border-gray-200 rounded-lg p-6 mt-6 space-y-4">
        <h2 class="text-lg font-semibold text-gray-900">Crear Llamado</h2>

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
            class="w-full max-w-md px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
          />
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
          <textarea
            v-model="callDescription"
            rows="3"
            placeholder="Descripción del llamado"
            class="w-full max-w-md px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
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
            class="w-full max-w-md px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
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

      <div v-if="isAuthorized && createdCalls.length > 0" class="bg-white border border-gray-200 rounded-lg p-6 mt-6 space-y-4">
        <h2 class="text-lg font-semibold text-gray-900">Mis Llamados</h2>
        <div class="overflow-x-auto">
          <table class="w-full text-sm text-left">
            <thead class="text-gray-500 uppercase text-xs border-b border-gray-200">
              <tr>
                <th class="px-4 py-3 font-medium">Título</th>
                <th class="px-4 py-3 font-medium">ID</th>
                <th class="px-4 py-3 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="c in createdCalls" :key="c.callId" class="hover:bg-gray-50">
                <td class="px-4 py-3 text-gray-700 max-w-xs truncate">{{ c.title || '—' }}</td>
                <td class="px-4 py-3 font-mono text-gray-500 text-xs max-w-[200px] truncate">{{ c.callId }}</td>
                <td class="px-4 py-3">
                  <span v-if="c.status === 'created'"
                    class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-green-100 text-green-700">
                    Creado
                  </span>
                  <span v-else
                    class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-yellow-100 text-yellow-700">
                    Pendiente
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, watch } from "vue"
import axios from "axios"
import { ethers } from "ethers"
import RegistrationStatus from "../components/RegistrationStatus.vue"
import { signRegisterRequest, signCreateRequest } from "../utils/signatures.js"

const props = defineProps(["account", "signer", "role", "apiUrl", "hardhatUrl", "factoryAddress", "factoryABI"])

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
const isAuthorized = ref(false)

const callTitle = ref("")
const callDescription = ref("")
const callClosingTime = ref("")
const creating = ref(false)
const createError = ref(null)
const createSuccess = ref(false)
const createdCalls = ref([])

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
    isAuthorized.value = res.data.status === "authorized"
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

watch(() => props.account, async () => {
  await loadRegistration()
  if (props.account) await loadCreatedCalls()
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

function computeCallId(title, description) {
  const encoded = ethers.encodeRlp([
    ethers.toUtf8Bytes(title.trim()),
    ethers.toUtf8Bytes((description ?? "").trim()),
  ])
  return ethers.keccak256(encoded)
}

async function handleCreateCall() {
  if (!props.account || !props.signer || !props.factoryAddress || !props.factoryABI) return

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
    // 1. On-chain: llamar factory.create(callId, timestamp)
    const contract = new ethers.Contract(props.factoryAddress, props.factoryABI, props.signer)
    const tx = await contract.create(callId, closingTimestamp)
    await tx.wait()

    // 2. Off-chain: firmar y POST /create
    const signature = await signCreateRequest(props.signer, props.factoryAddress, callId)

    try {
      await axios.post(`${props.apiUrl}/create`, {
        callId,
        title,
        description,
        signature,
      })
    } catch (apiErr) {
      if (apiErr.response?.data?.id === "ALREADY_CREATED") {
        // El event listener ya insertó el llamado en la DB — es esperable
      } else {
        throw apiErr
      }
    }

    createSuccess.value = true
    callTitle.value = ""
    callDescription.value = ""
    callClosingTime.value = ""
    createdCalls.value.unshift({
      callId,
      title,
      description,
      status: "pending",
    })
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      createError.value = "Transacción rechazada en MetaMask"
    } else if (err.response) {
      createError.value = err.response.data.message || "Error en la API"
    } else {
      createError.value = err.message || "Error inesperado"
    }
  } finally {
    creating.value = false
  }
}

async function loadCreatedCalls() {
  if (!props.account || !props.factoryAddress || !props.factoryABI) return

  try {
    const provider = new ethers.JsonRpcProvider(props.hardhatUrl)
    const contract = new ethers.Contract(props.factoryAddress, props.factoryABI, provider)

    const count = Number(await contract.createdByCount(props.account))
    const calls = []

    for (let i = count - 1; i >= 0; i--) {
      const callId = await contract.createdBy(props.account, i)
      let title = ""
      let dbStatus = ""

      try {
        const res = await axios.get(`${props.apiUrl}/calls/${callId}`)
        title = res.data.title || ""
        dbStatus = res.data.status || ""
      } catch {
        title = ""
        dbStatus = ""
      }

      calls.push({ callId, title, status: dbStatus || "created" })
    }

    createdCalls.value = calls
  } catch {
    // Si falla, no mostrar nada
  }
}
</script>
