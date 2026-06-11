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
            <th class="px-4 py-3 font-medium">Estado</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="(c, i) in creators" :key="c.address" class="hover:bg-gray-50">
            <td class="px-4 py-3 text-gray-400">{{ i + 1 }}</td>
            <td class="px-4 py-3 font-mono text-gray-700 text-xs">{{ c.address }}</td>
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

      <button
        @click="loadExtraData"
        :disabled="extraLoading"
        class="mt-6 px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
      >
        {{ extraLoading ? 'Cargando...' : 'Mostrar datos adicionales' }}
      </button>

      <div v-if="extraData.length > 0" class="mt-6">
        <h2 class="text-lg font-semibold text-gray-900 mb-3">Creadores autorizados</h2>
        <table class="w-full text-sm text-left">
          <thead class="text-gray-500 uppercase text-xs border-b border-gray-200">
            <tr>
              <th class="px-4 py-3 font-medium">Dirección</th>
              <th class="px-4 py-3 font-medium">Nombre</th>
              <th class="px-4 py-3 font-medium">Nonce</th>
              <th class="px-4 py-3 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="r in extraData" :key="r.address" class="hover:bg-gray-50">
              <td class="px-4 py-3 font-mono text-gray-700 text-xs">{{ r.address }}</td>
              <td class="px-4 py-3 text-gray-700">{{ r.name || '—' }}</td>
              <td class="px-4 py-3 text-gray-700">{{ r.nonce }}</td>
              <td class="px-4 py-3">
                <span class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-green-100 text-green-700">
                  Autorizado
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="extraError" class="mt-4 px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
        {{ extraError }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch } from "vue"
import { ethers } from "ethers"
import axios from "axios"

const props = defineProps(["apiUrl", "hardhatUrl", "factoryABI", "factoryAddress"])

const creators = ref([])
const loading = ref(false)
const error = ref(null)

const extraData = ref([])
const extraLoading = ref(false)
const extraError = ref(null)

async function loadExtraData() {
  extraLoading.value = true
  extraError.value = null
  try {
    const res = await axios.get(`${props.apiUrl}/registrations`)
    extraData.value = res.data.filter(r => r.status === "authorized")
  } catch (err) {
    extraError.value = err.message
  } finally {
    extraLoading.value = false
  }
}

watch(() => [props.factoryABI, props.factoryAddress], () => {
  loadCreators()
}, { immediate: true })

async function loadCreators() {
  if (!props.factoryABI || !props.factoryAddress) return

  loading.value = true
  error.value = null

  try {
    const provider = new ethers.JsonRpcProvider(props.hardhatUrl)
    const contract = new ethers.Contract(props.factoryAddress, props.factoryABI, provider)

    const list = []

    // Cargar creadores autorizados
    const authorizedCount = Number(await contract.creatorsCount())
    for (let i = 0; i < authorizedCount; i++) {
      const addr = await contract.creatorsList(i)
      list.push({ address: addr.toLowerCase(), status: "authorized" })
    }


    creators.value = list
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

</script>
