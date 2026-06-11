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

      <div v-if="isRegistered" class="flex gap-4 mt-6">
        <RouterLink to="/dashboard/edit-profile"
          class="flex-1 px-6 py-4 bg-white border border-gray-200 rounded-lg text-center hover:border-red-300 hover:shadow-sm transition-all">
          <span class="block text-sm font-semibold text-gray-900">Editar Perfil</span>
          <span class="block text-xs text-gray-500 mt-1">Actualizar nombre de creador</span>
        </RouterLink>
        <RouterLink v-if="isAuthorized" to="/dashboard/create-call"
          class="flex-1 px-6 py-4 bg-white border border-gray-200 rounded-lg text-center hover:border-red-300 hover:shadow-sm transition-all">
          <span class="block text-sm font-semibold text-gray-900">Crear Llamado</span>
          <span class="block text-xs text-gray-500 mt-1">Abrir convocatoria</span>
        </RouterLink>
      </div>

      <div v-if="isAuthorized && createdCalls.length > 0" class="bg-white border border-gray-200 rounded-lg p-6 mt-6 space-y-4">
        <h2 class="text-lg font-semibold text-gray-900">Mis Llamados</h2>
        <div class="overflow-x-auto">
          <table class="w-full text-sm text-left">
            <thead class="text-gray-500 uppercase text-xs border-b border-gray-200">
              <tr>
                <th class="px-4 py-3 font-medium">Título</th>
                <th class="px-4 py-3 font-medium">Descripción</th>
                <th class="px-4 py-3 font-medium">Cierre</th>
                <th class="px-4 py-3 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="c in createdCalls" :key="c.callId" class="hover:bg-gray-50">
                <td class="px-4 py-3 text-gray-700 max-w-[200px] truncate font-medium">{{ c.title || '—' }}</td>
                <td class="px-4 py-3 text-gray-500 max-w-[250px] truncate">{{ c.description || '—' }}</td>
                <td class="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">{{ c.closingTime || '—' }}</td>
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

const props = defineProps(["account", "signer", "role", "apiUrl", "hardhatUrl", "factoryAddress", "factoryABI"])

const loading = ref(true)
const error = ref(null)
const status = ref("pending")
const nonce = ref(null)
const currentName = ref("")
const isRegistered = ref(false)
const isAuthorized = ref(false)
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

watch([() => props.factoryAddress, () => props.factoryABI], () => {
  if (props.factoryAddress && props.factoryABI && props.account) {
    loadCreatedCalls()
  }
})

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
      let description = ""
      let closingTime = ""
      let dbStatus = ""

      try {
        const res = await axios.get(`${props.apiUrl}/calls/${callId}`)
        title = res.data.title || ""
        description = res.data.description || ""
        dbStatus = res.data.status || ""
      } catch {
        title = ""
        description = ""
        dbStatus = ""
      }

      if (dbStatus === "created") {
        try {
          const ctRes = await axios.get(`${props.apiUrl}/closing-time/${callId}`)
          const date = new Date(ctRes.data.closingTime)
          closingTime = date.toLocaleDateString("es-AR", {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })
        } catch {
          closingTime = ""
        }
      }

      calls.push({ callId, title, description, closingTime, status: dbStatus || "created" })
    }

    createdCalls.value = calls
  } catch {
    // Si falla, no mostrar nada
  }
}
</script>
