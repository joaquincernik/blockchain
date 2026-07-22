<template>
  <div>
    <h1 class="text-2xl font-title font-bold text-gray-900 mb-4">Panel de Administración</h1>

    <div v-if="!account" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Conectá tu wallet para acceder.
    </div>

    <div v-else-if="role !== 'admin'" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      Solo accesible para la cuenta administradora.
    </div>

    <template v-else>
      <div v-if="adminAddress" class="text-xs text-gray-500 mb-4">
        Admin del contrato:
        <span v-if="adminEnsName" class="font-medium text-gray-700">{{ adminEnsName }}</span>
        <button @click="showAdminAddress = !showAdminAddress" class="ml-1 text-red-600 hover:text-red-700 underline">
          {{ showAdminAddress ? 'ocultar' : 'mostrar dirección' }}
        </button>
        <span v-if="showAdminAddress" class="font-mono text-gray-700 ml-1">{{ adminAddress }}</span>
      </div>

      <div v-if="error" class="mb-4 px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
        {{ error }}
      </div>
      <div v-if="success" class="mb-4 px-4 py-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">
        {{ success }}
      </div>

      <div v-if="!contract.factoryAddress || !contract.factoryABI" class="text-gray-500 text-sm">
        Esperando datos del contrato…
      </div>

      <div v-else>
        <h2 class="text-lg font-title font-semibold text-gray-900 mb-3">Creadores Pendientes</h2>

        <div v-if="pendingCreators.length === 0" class="text-gray-500 text-sm mb-8">
          No hay creadores pendientes de autorización.
        </div>

        <div v-else class="overflow-x-auto mb-8">
          <table class="w-full text-sm text-left">
            <thead class="text-gray-500 uppercase text-xs border-b border-gray-200">
              <tr>
                <th class="px-4 py-3 font-medium">Nombre ENS</th>
                <th class="px-4 py-3 font-medium">Nombre</th>
                <th class="px-4 py-3 font-medium">Nonce</th>
                <th class="px-4 py-3 font-medium">Acción</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="c in pendingCreators" :key="c.address" class="hover:bg-gray-50">
                <td class="px-4 py-3 text-sm">
                  <span class="text-gray-700 font-medium">{{ c.ensName || '—' }}</span>
                  <button v-if="c.ensName" @click="toggleAddress(c.address)"
                    class="ml-2 text-xs text-red-600 hover:text-red-700 underline">
                    {{ revealedAddresses.has(c.address) ? 'ocultar' : 'dirección' }}
                  </button>
                  <div v-if="revealedAddresses.has(c.address)" class="font-mono text-gray-500 text-xs mt-1">{{ c.address }}</div>
                </td>
                <td class="px-4 py-3 text-gray-700">{{ c.name || '—' }}</td>
                <td class="px-4 py-3 text-gray-700">{{ c.nonce ?? '—' }}</td>
                <td class="px-4 py-3">
                  <template v-if="!c.name">
                    <span class="text-xs text-gray-400 italic">Pendiente — falta firma EIP-712 del creador</span>
                  </template>
                  <div v-else class="flex gap-2">
                    <button
                      @click="handleAction(c.address, 'authorize')"
                      :disabled="loading"
                      class="px-3 py-1 bg-green-600 text-white text-xs rounded hover:bg-green-700 disabled:opacity-50 transition-colors"
                    >
                      {{ loading ? '…' : 'Autorizar' }}
                    </button>
                    <button
                      @click="handleAction(c.address, 'unauthorize')"
                      :disabled="loading"
                      class="px-3 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700 disabled:opacity-50 transition-colors"
                    >
                      {{ loading ? '…' : 'Desautorizar' }}
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <h2 class="text-lg font-title font-semibold text-gray-900 mb-3">Creadores Autorizados</h2>

        <div v-if="authorizedCreators.length === 0" class="text-gray-500 text-sm">
          No hay creadores autorizados en el contrato.
        </div>

        <div v-else class="overflow-x-auto">
          <table class="w-full text-sm text-left">
            <thead class="text-gray-500 uppercase text-xs border-b border-gray-200">
              <tr>
                <th class="px-4 py-3 font-medium">Nombre ENS</th>
                <th class="px-4 py-3 font-medium">Nombre</th>
                <th class="px-4 py-3 font-medium">Nonce</th>
                <th class="px-4 py-3 font-medium">Acción</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="c in authorizedCreators" :key="c.address" class="hover:bg-gray-50">
                <td class="px-4 py-3 text-sm">
                  <span class="text-gray-700 font-medium">{{ c.ensName || '—' }}</span>
                  <button v-if="c.ensName" @click="toggleAddress(c.address)"
                    class="ml-2 text-xs text-red-600 hover:text-red-700 underline">
                    {{ revealedAddresses.has(c.address) ? 'ocultar' : 'dirección' }}
                  </button>
                  <div v-if="revealedAddresses.has(c.address)" class="font-mono text-gray-500 text-xs mt-1">{{ c.address }}</div>
                </td>
                <td class="px-4 py-3 text-gray-700">{{ c.name || '—' }}</td>
                <td class="px-4 py-3 text-gray-700">{{ c.nonce ?? '—' }}</td>
                <td class="px-4 py-3">
                  <button
                    @click="handleAction(c.address, 'unauthorize')"
                    :disabled="loading"
                    class="px-3 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700 disabled:opacity-50 transition-colors"
                  >
                    {{ loading ? '…' : 'Desautorizar' }}
                  </button>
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
import { signAdminAction } from "../utils/signatures.js"
import { storeToRefs } from "pinia"
import { useBlockchainStore } from "../stores/blockchain"
import { useContractStore } from "../stores/contract"
import { useRoleStore } from "../stores/role"
import { useEnsDisplay } from "../composables/useEnsDisplay"

const blockchain = useBlockchainStore()
const contract = useContractStore()
const { account } = storeToRefs(blockchain)
const { role } = storeToRefs(useRoleStore())
const { ensNameFor } = useEnsDisplay()

const adminAddress = ref("")
const adminEnsName = ref(null)
const showAdminAddress = ref(false)
const revealedAddresses = ref(new Set())
const loading = ref(false)
const error = ref(null)
const success = ref(null)
const authorizedCreators = ref([])
const pendingCreators = ref([])

function toggleAddress(address) {
  const s = new Set(revealedAddresses.value)
  if (s.has(address)) {
    s.delete(address)
  } else {
    s.add(address)
  }
  revealedAddresses.value = s
}

async function resolveAdminEns(address) {
  try {
    const res = await axios.get(`${contract.apiUrl}/ens/reverse/${address}`)
    adminEnsName.value = res.data?.name || null
  } catch {
    adminEnsName.value = null
  }
}

watch([() => contract.factoryAddress, () => contract.factoryABI], async () => {
  if (!contract.factoryAddress || !contract.factoryABI) return
  try {
    const addrRes = await axios.get(`${contract.apiUrl}/admin/address`)
    adminAddress.value = addrRes.data.address
    await resolveAdminEns(addrRes.data.address)
  } catch {
    error.value = "Error al cargar información del administrador"
  }
  await loadData()
}, { immediate: true })

async function loadData() {
  if (!contract.factoryABI || !contract.factoryAddress) return
  loading.value = true
  error.value = null
  try {
    const res = await axios.get(`${contract.apiUrl}/admin/creators`)
    authorizedCreators.value = res.data.authorized || []
    pendingCreators.value = res.data.pending || []
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

async function handleAction(address, operation) {
  if (!blockchain.account || !blockchain.signer || !contract.factoryAddress) return
  loading.value = true
  error.value = null
  success.value = null

  try {
    const nonceRes = await axios.get(`${contract.apiUrl}/admin/nonce`)
    const nonce = nonceRes.data.nonce
    const signature = await signAdminAction(blockchain.signer, contract.factoryAddress, nonce, address, operation)

    await axios.post(`${contract.apiUrl}/${operation}/${address}`, {
      adminAddress: blockchain.account,
      nonce,
      signature,
    })

    const ensName = await ensNameFor(address)
    success.value = `Operación "${operation}" completada para ${ensName || address.slice(0, 6) + "…" + address.slice(-4)}`
    await loadData()
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      error.value = "Firma rechazada en MetaMask"
    } else if (err.response) {
      error.value = err.response.data.message || "Error en el servidor"
    } else {
      error.value = err.message || "Error inesperado"
    }
  } finally {
    loading.value = false
  }
}
</script>
