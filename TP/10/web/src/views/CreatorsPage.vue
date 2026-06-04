<template>
  <div>
    <h1 class="text-2xl font-bold text-gray-900 mb-6">Creadores</h1>

    <div v-if="loading" class="text-gray-500">Cargando creadores...</div>

    <div v-else-if="error" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      {{ error }}
    </div>

    <div v-else-if="!props.factoryABI || !props.factoryAddress" class="text-gray-500">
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
            <th class="px-4 py-3 font-medium">Dirección</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="c in creators" :key="c.address" class="hover:bg-gray-50">
            <td class="px-4 py-3 text-gray-400">{{ c.index + 1 }}</td>
            <td class="px-4 py-3 font-mono text-gray-700 text-xs">{{ c.address }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { ref, watch } from "vue"
import { ethers } from "ethers"

const props = defineProps(["apiUrl", "hardhatUrl", "factoryABI", "factoryAddress"])

const creators = ref([])
const loading = ref(false)
const error = ref(null)

async function loadCreators() {
  if (!props.factoryABI || !props.factoryAddress) return

  loading.value = true
  error.value = null

  try {
    const provider = new ethers.JsonRpcProvider(props.hardhatUrl)
    const contract = new ethers.Contract(props.factoryAddress, props.factoryABI, provider)

    const count = await contract.creatorsCount()

    const list = []
    for (let i = 0; i < count; i++) {
      const addr = await contract.creatorsList(i)
      list.push({ index: i, address: addr })
    }
    creators.value = list
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

</script>
