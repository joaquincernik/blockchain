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
            <th class="px-4 py-3 font-medium">Nombre</th>
            <th class="px-4 py-3 font-medium">Nonce</th>
            <th class="px-4 py-3 font-medium">Estado</th>
            <th v-if="hasAnyText" class="px-4 py-3 font-medium">Text</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="(c, i) in creators" :key="c.address" class="hover:bg-gray-50">
            <td class="px-4 py-3 text-gray-400">{{ i + 1 }}</td>
            <td class="px-4 py-3 text-sm">
              <span class="text-gray-700 font-medium">{{ ensMap.get(c.address.toLowerCase()) || c.ensName || '—' }}</span>
              <button @click="toggleAddress(c.address)"
                class="ml-2 text-xs text-red-600 hover:text-red-700 underline">
                {{ revealedAddresses.has(c.address) ? 'ocultar' : 'dirección' }}
              </button>
              <div v-if="revealedAddresses.has(c.address)" class="font-mono text-gray-500 text-xs mt-1">{{ c.address }}</div>
            </td>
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
            <td v-if="hasAnyText" class="px-4 py-3 text-gray-700 text-xs">
              <template v-if="textRecordsMap.get(c.address.toLowerCase())">
                <div v-for="entry in formatTextRecords(c.address)" :key="entry.key" class="mb-0.5">
                  <template v-if="entry.key === 'Avatar'">
                    <img :src="entry.value" alt="Avatar" class="w-8 h-8 rounded-full object-cover border border-gray-200 inline-block align-middle" />
                    <span class="text-gray-400 ml-1">avatar</span>
                  </template>
                  <template v-else>
                    <span class="font-medium">{{ entry.key }}:</span> {{ entry.value }}
                  </template>
                </div>
              </template>
              <span v-else class="text-gray-400">—</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, watch } from "vue"
import axios from "axios"
import { useContractStore } from "../stores/contract"
import { useEnsDisplay } from "../composables/useEnsDisplay"
import { useEnsStore } from "../stores/ens"

const contract = useContractStore()
const { ensNameFor } = useEnsDisplay()
const ens = useEnsStore()

const creators = ref([])
const loading = ref(false)
const error = ref(null)
const ensMap = reactive(new Map())
const revealedAddresses = ref(new Set())
const textRecordsMap = reactive(new Map())
const hasAnyText = ref(false)

function toggleAddress(address) {
  const s = new Set(revealedAddresses.value)
  if (s.has(address)) {
    s.delete(address)
  } else {
    s.add(address)
  }
  revealedAddresses.value = s
}

const TEXT_KEYS = ["email", "url", "avatar"]
const TEXT_LABELS = { email: "Email", url: "URL", avatar: "Avatar" }

function formatTextRecords(address) {
  const rec = textRecordsMap.get(address.toLowerCase())
  if (!rec) return []
  return TEXT_KEYS
    .filter(k => rec[k])
    .map(k => ({ key: TEXT_LABELS[k], value: rec[k] }))
}

watch([() => contract.factoryABI, () => contract.factoryAddress], () => {
  loadData()
}, { immediate: true })

async function loadTextRecords() {
  const entries = await Promise.all(
    creators.value
      .filter(c => c.status === "authorized")
      .map(async (c) => {
        const name = ensMap.get(c.address.toLowerCase()) || c.ensName
        if (!name) return [c.address.toLowerCase(), null]
        try {
          const [email, url, avatar] = await Promise.all([
            ens.getTextRecord(name, "email"),
            ens.getTextRecord(name, "url"),
            ens.getTextRecord(name, "avatar")
          ])
          const rec = { email, url, avatar }
          const hasAny = TEXT_KEYS.some(k => rec[k])
          return [c.address.toLowerCase(), hasAny ? rec : null]
        } catch {
          return [c.address.toLowerCase(), null]
        }
      })
  )
  for (const [addr, rec] of entries) {
    if (rec) {
      textRecordsMap.set(addr, rec)
      hasAnyText.value = true
    }
  }
}

async function loadData() {
  if (!contract.factoryABI || !contract.factoryAddress) return

  loading.value = true
  error.value = null
  hasAnyText.value = false
  textRecordsMap.clear()

  try {
    const res = await axios.get(`${contract.apiUrl}/creators`)
    creators.value = res.data

    const namePromises = res.data.map(c =>
      ensNameFor(c.address).then(name => {
        ensMap.set(c.address.toLowerCase(), name)
      })
    )
    await Promise.all(namePromises)

    await ens.fetchConfig()
    await loadTextRecords()
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}
</script>
