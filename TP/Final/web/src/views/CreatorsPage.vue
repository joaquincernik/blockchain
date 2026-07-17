<template>
  <div>
    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Creadores</h1>

    <div v-if="loading" class="text-gray-500">Cargando creadores...</div>

    <div v-else-if="error" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      {{ error }}
    </div>

    <div v-else-if="!contract.factoryABI || !contract.factoryAddress" class="text-gray-500">
      Esperando datos del contrato...
    </div>

    <div v-else-if="creators.length === 0" class="text-gray-500">
      No hay creadores registrados en el contrato.
    </div>

    <div v-else class="overflow-x-auto">
      <table class="w-full text-sm text-left">
        <thead class="text-gray-500 uppercase text-xs border-b border-gray-200">
          <tr>
            <th class="px-4 py-3 font-medium">#</th>
            <th class="px-4 py-3 font-medium">Nombre ENS</th>
            <th class="px-4 py-3 font-medium">Dirección</th>
            <th class="px-4 py-3 font-medium">Nombre</th>
            <th class="px-4 py-3 font-medium">Nonce</th>
            <th class="px-4 py-3 font-medium">Estado</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="(c, i) in creators" :key="c.address" class="hover:bg-gray-50">
            <td class="px-4 py-3 text-gray-400">{{ i + 1 }}</td>
            <td class="px-4 py-3 text-gray-700 text-sm">{{ c.ensName || '—' }}</td>
            <td class="px-4 py-3 font-mono text-gray-700 text-xs">{{ c.address }}</td>
            <td class="px-4 py-3 text-gray-700">{{ c.name || '—' }}</td>
            <td class="px-4 py-3 text-gray-700">{{ c.nonce ?? '—' }}</td>
            <td class="px-4 py-3">
              <span v-if="c.status === 'authorized'"
                class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-green-100 text-green-700">
                Autorizado
              </span>
              <span v-else
                class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-yellow-100 text-yellow-700">
                Registrado
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { ref, watch } from "vue"
import axios from "axios"
import { useContractStore } from "../stores/contract"

const contract = useContractStore()

const creators = ref([])
const loading = ref(false)
const error = ref(null)

watch([() => contract.factoryABI, () => contract.factoryAddress], () => {
  loadData()
}, { immediate: true })

async function loadData() {
  if (!contract.factoryABI || !contract.factoryAddress) return

  loading.value = true
  error.value = null

  try {
    const res = await axios.get(`${contract.apiUrl}/creators`)
    creators.value = res.data
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}
</script>
