<template>
  <div>
    <h1 class="text-2xl font-bold text-gray-900 mb-6">Panel de Administración</h1>

    <div v-if="!account" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Conectá tu wallet para acceder al panel de administración. 
    </div>

    <div v-else-if="role !== 'admin'" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Solo la cuenta administradora puede acceder a este panel.
    </div>

    <template v-else>
      <div class="bg-white border border-gray-200 rounded-lg p-4 mb-6 flex items-center justify-between">
        <div class="space-y-1">
          <p class="text-sm text-gray-500">
            Admin: <span class="font-mono text-gray-700">{{ adminAddress }}</span>
          </p>
          <p class="text-sm text-gray-500">
            Nonce: <span class="font-mono text-gray-700">{{ adminNonce }}</span>
          </p>
        </div>
        <button
          @click="loadRegistrations"
          :disabled="loading"
          class="px-4 py-2 bg-gray-100 text-gray-700 text-sm rounded-lg hover:bg-gray-200 disabled:opacity-50 transition-colors"
        >
          {{ loading ? 'Cargando…' : 'Refrescar' }}
        </button>
      </div>

      <div v-if="actionMsg" class="mb-4 px-4 py-3 rounded-lg text-sm"
        :class="actionMsgType === 'error' ? 'bg-red-50 border border-red-200 text-red-700' : 'bg-green-50 border border-green-200 text-green-700'">
        {{ actionMsg }}
      </div>

      <div v-if="loading && registrations.length === 0" class="text-gray-500 py-8 text-center">
        Cargando solicitudes…
      </div>

      <div v-else-if="registrations.length === 0" class="text-gray-500 py-8 text-center">
        No hay solicitudes de registro.
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm text-left">
          <thead class="text-gray-500 uppercase text-xs border-b border-gray-200">
            <tr>
              <th class="px-4 py-3 font-medium">Dirección</th>
              <th class="px-4 py-3 font-medium">Nombre</th>
              <th class="px-4 py-3 font-medium">Nonce</th>
              <th class="px-4 py-3 font-medium">Estado</th>
              <th class="px-4 py-3 font-medium">Acción</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="r in registrations" :key="r.address" class="hover:bg-gray-50">
              <td class="px-4 py-3 font-mono text-gray-700 text-xs">{{ r.address }}</td>
              <td class="px-4 py-3 text-gray-700">{{ r.name || '—' }}</td>
              <td class="px-4 py-3 text-gray-500">{{ r.nonce }}</td>
              <td class="px-4 py-3">
                <RegistrationStatus :status="r.status" />
              </td>
              <td class="px-4 py-3">
                <button
                  v-if="r.status === 'registered'"
                  @click="confirmAuthorize(r)"
                  :disabled="actingAddress === r.address"
                  class="px-3 py-1 bg-green-600 text-white text-xs rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
                >
                  {{ actingAddress === r.address ? '…' : 'Autorizar' }}
                </button>
                <button
                  v-if="r.status === 'authorized'"
                  @click="confirmUnauthorize(r)"
                  :disabled="actingAddress === r.address"
                  class="px-3 py-1 bg-red-600 text-white text-xs rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
                >
                  {{ actingAddress === r.address ? '…' : 'Desautorizar' }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="confirmTarget" class="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
        <div class="bg-white rounded-lg p-6 max-w-sm mx-4 shadow-xl">
          <p class="text-sm text-gray-700 mb-4">
            {{ confirmAction === 'authorize' ? '¿Autorizar' : '¿Desautorizar' }} a
            <span class="font-mono text-xs">{{ confirmTarget.address }}</span>?
          </p>
          <p class="text-xs text-gray-500 mb-4">
            {{ confirmAction === 'authorize'
              ? 'Se firmará una acción EIP-712 y se enviará al contrato.'
              : 'Se eliminará su autorización en el contrato.' }}
          </p>
          <div class="flex justify-end gap-3">
            <button
              @click="confirmTarget = null"
              class="px-4 py-2 bg-gray-100 text-gray-700 text-sm rounded-lg hover:bg-gray-200 transition-colors"
            >
              Cancelar
            </button>
            <button
              @click="executeAction"
              :disabled="acting"
              class="px-4 py-2 text-white text-sm rounded-lg disabled:opacity-50 transition-colors"
              :class="confirmAction === 'authorize' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'"
            >
              {{ acting ? 'Procesando…' : 'Confirmar' }}
            </button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, onMounted } from "vue"
import axios from "axios"
import RegistrationStatus from "../components/RegistrationStatus.vue"
import { signAdminAction } from "../utils/signatures.js"

const props = defineProps(["account", "signer", "role", "apiUrl", "factoryAddress"])

const adminAddress = ref("")
const adminNonce = ref(null)
const registrations = ref([])
const loading = ref(false)
const acting = ref(false)
const actingAddress = ref(null)
const actionMsg = ref(null)
const actionMsgType = ref("error")
const confirmTarget = ref(null)
const confirmAction = ref(null)

onMounted(async () => {
  await loadAdminInfo()
  await loadRegistrations()
})

async function loadAdminInfo() {
  
  try {
    const [addrRes, nonceRes] = await Promise.all([
      axios.get(`${props.apiUrl}/admin/address`),
      axios.get(`${props.apiUrl}/admin/nonce`),
    ])
    adminAddress.value = addrRes.data.address
    adminNonce.value = nonceRes.data.nonce
  } catch {
    actionMsg.value = "Error al cargar información del administrador"
    actionMsgType.value = "error"
  }
}

async function loadRegistrations() {
  loading.value = true
  actionMsg.value = null
  try {
    const res = await axios.get(`${props.apiUrl}/registrations`)
    registrations.value = res.data
    registrations.value = registrations.value.filter(r => r.address !== adminAddress.value) 
  } catch {
    registrations.value = []
    actionMsg.value = "No se pudieron cargar las solicitudes"
    actionMsgType.value = "error"
  } finally {
    loading.value = false
  }
}

function confirmAuthorize(reg) {
  confirmTarget.value = reg
  confirmAction.value = "authorize"
}

function confirmUnauthorize(reg) {
  confirmTarget.value = reg
  confirmAction.value = "unauthorize"
}

async function executeAction() {
  if (!confirmTarget.value || !confirmAction.value) return
  if (!props.signer || !props.factoryAddress) return

  acting.value = true
  actingAddress.value = confirmTarget.value.address
  actionMsg.value = null

  try {
    const nonceRes = await axios.get(`${props.apiUrl}/admin/nonce`)
    const nonce = nonceRes.data.nonce

    const signature = await signAdminAction(
      props.signer,
      props.factoryAddress,
      nonce,
      confirmTarget.value.address,
      confirmAction.value
    )

    if (confirmAction.value === "authorize") {
      await axios.post(`${props.apiUrl}/authorize/${confirmTarget.value.address}`, { signature })
      actionMsg.value = "Creador autorizado correctamente"
    } else {
      await axios.post(`${props.apiUrl}/unauthorize/${confirmTarget.value.address}`, { signature })
      actionMsg.value = "Creador desautorizado correctamente"
    }
    actionMsgType.value = "success"
    confirmTarget.value = null
    await loadAdminInfo()
    await loadRegistrations()
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      actionMsg.value = "Firma rechazada en MetaMask"
    } else if (err.response) {
      actionMsg.value = err.response.data.message || "Error en la API"
    } else {
      actionMsg.value = err.message || "Error inesperado"
    }
    actionMsgType.value = "error"
  } finally {
    acting.value = false
    actingAddress.value = null
  }
}
</script>
