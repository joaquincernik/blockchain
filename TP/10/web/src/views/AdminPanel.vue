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
        <p class="text-sm text-gray-500">
          Admin: <span class="font-mono text-gray-700">{{ adminAddress }}</span>
        </p>
        <button @click="loadOnchainCreators" :disabled="loading"
          class="px-4 py-2 bg-gray-100 text-gray-700 text-sm rounded-lg hover:bg-gray-200 disabled:opacity-50">
          {{ loading ? 'Cargando…' : 'Refrescar' }}
        </button>
      </div>

      <div v-if="error" class="mb-4 px-4 py-3 rounded-lg text-sm bg-red-50 border border-red-200 text-red-700">
        {{ error }}
      </div>
      <div v-if="success" class="mb-4 px-4 py-3 rounded-lg text-sm bg-green-50 border border-green-200 text-green-700">
        {{ success }}
      </div>

      <div class="border border-gray-200 rounded-lg p-6 mb-6">
        <h2 class="text-lg font-semibold text-gray-900 mb-4">Creadores en Blockchain</h2>

        <div v-if="loading" class="text-gray-500 text-sm">Cargando creadores…</div>

        <div v-else-if="pendingCreators.length === 0 && onchainCreators.length === 0" class="text-gray-500 text-sm">
          No hay creadores activos en este momento.
        </div>

        <div v-else class="space-y-6">
          <div v-if="pendingCreators.length > 0">
            <h3 class="text-sm font-semibold text-gray-700 mb-2">Pendientes de autorizar</h3>
            <div class="overflow-x-auto">
              <table class="w-full text-sm text-left">
                <thead class="text-gray-500 uppercase text-xs border-b border-gray-200">
                  <tr><th class="px-4 py-3 font-medium">#</th><th class="px-4 py-3 font-medium">Dirección</th><th class="px-4 py-3 font-medium">Acción</th></tr>
                </thead>
                <tbody class="divide-y divide-gray-100">
                  <tr v-for="(c, i) in pendingCreators" :key="c.address" class="hover:bg-gray-50">
                    <td class="px-4 py-3 text-gray-400">{{ i + 1 }}</td>
                    <td class="px-4 py-3 font-mono text-gray-700 text-xs">{{ c.address }}</td>
                    <td class="px-4 py-3">
                      <div class="flex gap-2">
                        <button @click="authorizeCreator(c)" :disabled="loading"
                          class="px-3 py-1 bg-green-600 text-white text-xs rounded-lg hover:bg-green-700 disabled:opacity-50">
                          Autorizar
                        </button>
                        <button @click="unauthorizeCreator(c)" :disabled="loading"
                          class="px-3 py-1 bg-red-600 text-white text-xs rounded-lg hover:bg-red-700 disabled:opacity-50">
                          Desautorizar
                        </button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div v-if="onchainCreators.length > 0">
            <h3 class="text-sm font-semibold text-gray-700 mb-2">Autorizados</h3>
            <div class="overflow-x-auto">
              <table class="w-full text-sm text-left">
                <thead class="text-gray-500 uppercase text-xs border-b border-gray-200">
                  <tr><th class="px-4 py-3 font-medium">#</th><th class="px-4 py-3 font-medium">Dirección</th><th class="px-4 py-3 font-medium">Acción</th></tr>
                </thead>
                <tbody class="divide-y divide-gray-100">
                  <tr v-for="(c, i) in onchainCreators" :key="c.address" class="hover:bg-gray-50">
                    <td class="px-4 py-3 text-gray-400">{{ i + 1 }}</td>
                    <td class="px-4 py-3 font-mono text-gray-700 text-xs">{{ c.address }}</td>
                    <td class="px-4 py-3">
                      <button @click="unauthorizeCreator(c)" :disabled="loading"
                        class="px-3 py-1 bg-red-600 text-white text-xs rounded-lg hover:bg-red-700 disabled:opacity-50">
                        Desautorizar
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div class="border border-gray-200 rounded-lg p-6">
        <h2 class="text-lg font-semibold text-gray-900 mb-4">Información de Base de Datos</h2>
        <button @click="loadDbInfo" :disabled="dbLoading"
          class="mb-4 px-4 py-2 bg-gray-100 text-gray-700 text-sm rounded-lg hover:bg-gray-200 disabled:opacity-50">
          {{ dbLoading ? 'Cargando…' : 'Mostrar más información de la base de datos' }}
        </button>
        <div v-if="dbInfo.length > 0" class="overflow-x-auto">
          <table class="w-full text-sm text-left">
            <thead class="text-gray-500 uppercase text-xs border-b border-gray-200">
              <tr><th class="px-4 py-3 font-medium">Dirección</th><th class="px-4 py-3 font-medium">Nombre</th><th class="px-4 py-3 font-medium">Nonce</th><th class="px-4 py-3 font-medium">Estado</th></tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="r in dbInfo" :key="r.address" class="hover:bg-gray-50">
                <td class="px-4 py-3 font-mono text-gray-700 text-xs">{{ r.address }}</td>
                <td class="px-4 py-3 text-gray-700">{{ r.name || '—' }}</td>
                <td class="px-4 py-3 text-gray-500">{{ r.nonce }}</td>
                <td class="px-4 py-3">
                  <span v-if="r.status === 'authorized'"
                    class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-green-100 text-green-700">
                    Autorizado
                  </span>
                  <span v-else-if="r.status === 'registered'"
                    class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-yellow-100 text-yellow-700">
                    Registrado
                  </span>
                  <span v-else
                    class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-600">
                    Pendiente
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else-if="dbLoaded" class="text-gray-500 text-sm">
          No hay información adicional en la base de datos.
        </div>
      </div>


    </template>
  </div>
</template>

<script setup>
import { ref, watch } from "vue"
import axios from "axios"
import { ethers } from "ethers"
import { signAdminAction } from "../utils/signatures.js"

const props = defineProps(["account", "signer", "role", "apiUrl", "factoryAddress", "factoryABI", "hardhatUrl"])

const adminAddress = ref("")
const loading = ref(false)
const error = ref(null)
const success = ref(null)
const onchainCreators = ref([])
const pendingCreators = ref([])
const dbInfo = ref([])
const dbLoading = ref(false)
const dbLoaded = ref(false)

watch([() => props.factoryAddress, () => props.factoryABI], async () => {
  if (!props.factoryAddress || !props.factoryABI) return
  try {
    const addrRes = await axios.get(`${props.apiUrl}/admin/address`)
    adminAddress.value = addrRes.data.address
  } catch {
    error.value = "Error al cargar información del administrador"
  }
  await loadOnchainCreators()
}, { immediate: true })

async function loadOnchainCreators() {
  if (!props.factoryABI || !props.factoryAddress) return
  loading.value = true
  error.value = null
  try {
    const provider = new ethers.JsonRpcProvider(props.hardhatUrl)
    const contract = new ethers.Contract(props.factoryAddress, props.factoryABI, provider)

    const count = Number(await contract.creatorsCount())
    const authorized = []
    for (let i = 0; i < count; i++) {
      const addr = await contract.creatorsList(i)
      authorized.push({ index: i, address: addr.toLowerCase() })
    }
    onchainCreators.value = authorized

    try {
      const res = await axios.get(`${props.apiUrl}/admin/pending-creators`)
      pendingCreators.value = (res.data.creators || [])
        .filter(addr => !authorized.some(a => a.address === addr))
        .map(addr => ({ address: addr }))
    } catch {
      pendingCreators.value = []
    }
  } catch (err) {
    error.value = "Error al cargar creadores on-chain: " + err.message
  } finally {
    loading.value = false
  }
}

async function loadDbInfo() {
  dbLoading.value = true
  dbInfo.value = []
  dbLoaded.value = false
  try {
    const res = await axios.get(`${props.apiUrl}/registrations`)
    console.log(res.data);
    
    const all = res.data.filter(r => r.address !== adminAddress.value)
    dbInfo.value = all
  } catch {
    dbInfo.value = []
  } finally {
    dbLoaded.value = true
    dbLoading.value = false
  }
}

async function adminAction(reg, action) {
  error.value = null
  success.value = null

  try {
    const nonceRes = await axios.get(`${props.apiUrl}/admin/nonce`)
    const signature = await signAdminAction(
      props.signer, props.factoryAddress, nonceRes.data.nonce,
      reg.address, action,
    )

    if (action === "authorize") {
      await axios.post(`${props.apiUrl}/authorize/${reg.address}`, { signature })
      success.value = "Creador autorizado correctamente"
    } else {
      await axios.post(`${props.apiUrl}/unauthorize/${reg.address}`, { signature })
      success.value = "Creador desautorizado correctamente"
    }

    await loadOnchainCreators()
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      error.value = "Firma rechazada en MetaMask"
    } else if (err.response) {
      error.value = err.response.data.message || "Error en la API"
    } else {
      error.value = err.message || "Error inesperado"
    }
  }
}

function authorizeCreator(reg) { return adminAction(reg, "authorize") }
function unauthorizeCreator(reg) { return adminAction(reg, "unauthorize") }
</script>
