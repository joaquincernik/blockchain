<template>
  <div>
    <div class="mb-4">
      <RouterLink to="/calls" class="text-sm text-red-600 hover:text-red-700 underline">
        &larr; Volver a Llamados
      </RouterLink>
    </div>

    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Entrega Post-Cierre</h1>

    <div v-if="loading" class="text-gray-500 text-sm">Cargando información del llamado…</div>

    <div v-else-if="error" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      {{ error }}
    </div>

    <template v-if="!submitted">
      <div class="bg-white border border-gray-200 rounded-lg p-6 max-w-xl space-y-4">
        <div class="text-sm text-gray-500 mb-2">
          Llamado:
          <span v-if="callEnsName" class="font-semibold text-gray-800">{{ callEnsName }}</span>
          <!-- <span class="font-mono text-xs text-gray-700">{{ callEnsName ? '(' + callId + ')' : callId }}</span> -->
        </div>

        <div v-if="!callClosed" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
          Este llamado aún no cerró. Las entregas post-cierre solo están disponibles después del cierre.
        </div>

        <div v-else-if="callFinalized" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          Este llamado ya fue finalizado por el creador. No es posible entregar archivos.
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Recibo de presentación (JSON)</label>
          <input ref="receiptInput" type="file" accept=".json"
            class="w-full text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-red-50 file:text-red-700 hover:file:bg-red-100" />
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Archivos comprometidos</label>
          <input ref="filesInput" type="file" multiple
            class="w-full text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-red-50 file:text-red-700 hover:file:bg-red-100" />
        </div>

        <div v-if="submitError" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {{ submitError }}
        </div>

        <button @click="handleSubmit"
          :disabled="submitting || !canSubmit"
          class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors">
          {{ submitting ? 'Enviando…' : 'Entregar archivos' }}
        </button>
      </div>
    </template>

    <div v-else class="bg-white border border-gray-200 rounded-lg p-6 max-w-xl space-y-4">
      <div class="px-4 py-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">
        Archivos entregados exitosamente.
      </div>

      <div class="space-y-2 text-sm">
        <div><span class="font-medium text-gray-700">Proposal ID:</span>
          <span class="font-mono text-xs text-gray-600 break-all">{{ reception.proposalId }}</span>
        </div>
        <div><span class="font-medium text-gray-700">Tx Hash:</span>
          <span class="font-mono text-xs text-gray-600 break-all">{{ reception.txHash }}</span>
        </div>
        <div><span class="font-medium text-gray-700">Bloque:</span>
          <span class="text-gray-600">{{ reception.blockNumber ?? '—' }}</span>
        </div>
        <div><span class="font-medium text-gray-700">Timestamp:</span>
          <span class="text-gray-600">{{ reception.timestamp }}</span>
        </div>
        <div><span class="font-medium text-gray-700">Archivos entregados:</span>
          <ul class="list-disc list-inside mt-1 space-y-0.5">
            <li v-for="f in reception.files" :key="f.name" class="font-mono text-xs text-gray-600">
              {{ f.name }} <span class="text-gray-400">({{ (f.size / 1024).toFixed(1) }} KB)</span>
            </li>
          </ul>
        </div>
      </div>

      <button @click="downloadReceptionReceipt"
        class="px-6 py-2 bg-gray-800 text-white text-sm rounded-lg hover:bg-gray-900 transition-colors">
        Descargar recibo de recepción
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from "vue"
import { useRoute } from "vue-router"
import axios from "axios"
import { useContractStore } from "../stores/contract"
import { useEnsDisplay } from "../composables/useEnsDisplay"

const { apiUrl } = useContractStore()
const { ensNameFor } = useEnsDisplay()
const route = useRoute()
const callId = computed(() => route.params.callId)

const loading = ref(true)
const error = ref(null)
const callClosed = ref(false)
const callFinalized = ref(false)
const receiptInput = ref(null)
const filesInput = ref(null)
const submitting = ref(false)
const submitError = ref(null)
const submitted = ref(false)
const reception = ref(null)
const callEnsName = ref(null)

let receiptFile = null

const canSubmit = computed(() => {
  if (submitting.value) return false
  if (!callClosed.value) return false
  if (callFinalized.value) return false
  return true
})

onMounted(async () => {
  try {
    const res = await axios.get(`${apiUrl}/closing-time/${callId.value}`)
    const closingTime = new Date(res.data.closingTime)
    callClosed.value = closingTime < new Date()
    try {
      const statusRes = await axios.get(`${apiUrl}/calls/${callId.value}/status`)
      callFinalized.value = statusRes.data.finalized
    } catch { /* empty */ }
    try {
      const callRes = await axios.get(`${apiUrl}/calls/${callId.value}`)
      if (callRes.data.cfp) {
        const name = await ensNameFor(callRes.data.cfp)
        if (name) callEnsName.value = name
      }
    } catch { /* empty */ }
  } catch {
    error.value = "Error al cargar información del llamado"
  } finally {
    loading.value = false
  }
})

async function handleSubmit() {
  const receiptFileEl = receiptInput.value
  const filesEl = filesInput.value

  if (!receiptFileEl?.files?.length) {
    submitError.value = "Seleccioná el recibo de presentación"
    return
  }
  if (!filesEl?.files?.length) {
    submitError.value = "Seleccioná los archivos a entregar"
    return
  }

  submitting.value = true
  submitError.value = null

  const formData = new FormData()
  formData.append("receipt", receiptFileEl.files[0])
  for (const file of filesEl.files) {
    formData.append("files", file)
  }

  try {
    const res = await axios.post(`${apiUrl}/deliver/${callId.value}`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    reception.value = res.data.receptionReceipt
    submitted.value = true
  } catch (err) {
    if (err.response?.data?.message) {
      submitError.value = err.response.data.message
    } else if (err.message) {
      submitError.value = err.message
    } else {
      submitError.value = "Error al realizar la entrega"
    }
  } finally {
    submitting.value = false
  }
}

function downloadReceptionReceipt() {
  const blob = new Blob([JSON.stringify(reception.value, null, 2)], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `recepcion-${reception.value.proposalId.slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}
</script>
