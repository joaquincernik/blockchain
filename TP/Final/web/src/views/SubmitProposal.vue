<template>
  <div>
    <div class="mb-4">
      <RouterLink to="/calls" class="text-sm text-red-600 hover:text-red-700 underline">
        &larr; Volver a Llamados
      </RouterLink>
    </div>

    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Presentar Propuesta</h1>

    <template v-if="!submitted">
      <div class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
        <div class="text-sm text-gray-500 mb-2">
          Llamado: <span class="font-mono text-xs text-gray-700">{{ callId }}</span>
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Título de la propuesta</label>
          <input v-model="title" type="text" placeholder="Título"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
          <textarea v-model="description" rows="3" placeholder="Descripción"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">
            Archivos
            <span class="text-gray-400 font-normal">(máx 125)</span>
          </label>
          <input ref="fileInput" type="file" multiple @change="onFilesChange"
            class="w-full text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-red-50 file:text-red-700 hover:file:bg-red-100" />
          <div v-if="files.length > 0" class="mt-2 space-y-1">
            <div v-for="(f, i) in files" :key="i" class="flex items-center gap-2 text-xs text-gray-600">
              <span class="truncate max-w-[200px]">{{ f.name }}</span>
              <span class="text-gray-400">({{ (f.size / 1024).toFixed(1) }} KB)</span>
              <span v-if="f.hashing" class="text-blue-500">hasheando…</span>
              <span v-else-if="f.hash" class="text-green-600 font-mono truncate max-w-[120px]" :title="f.hash">hash listo</span>
            </div>
          </div>
        </div>

        <div v-if="submitError" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {{ submitError }}
        </div>

        <button @click="handleSubmit"
          :disabled="submitting || !canSubmit"
          class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors">
          {{ submitting ? 'Enviando…' : 'Enviar propuesta' }}
        </button>
      </div>
    </template>

    <div v-else class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
      <div class="px-4 py-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">
        Propuesta registrada exitosamente.
      </div>

      <div class="space-y-2 text-sm">
        <div><span class="font-medium text-gray-700">Proposal ID:</span>
          <span class="font-mono text-xs text-gray-600 break-all">{{ receipt.proposalId }}</span>
        </div>
        <div><span class="font-medium text-gray-700">Call ID:</span>
          <span class="font-mono text-xs text-gray-600 break-all">{{ receipt.callId }}</span>
        </div>
        <div><span class="font-medium text-gray-700">Tx Hash:</span>
          <span class="font-mono text-xs text-gray-600 break-all">{{ receipt.txHash }}</span>
        </div>
        <div><span class="font-medium text-gray-700">Bloque:</span>
          <span class="text-gray-600">{{ receipt.blockNumber ?? '—' }}</span>
        </div>
        <div><span class="font-medium text-gray-700">Timestamp:</span>
          <span class="text-gray-600">{{ receipt.timestamp }}</span>
        </div>
        <div><span class="font-medium text-gray-700">Archivos:</span>
          <span class="text-gray-600">{{ receipt.data.files.length }}</span>
        </div>
      </div>

      <button @click="downloadReceipt"
        class="px-6 py-2 bg-gray-800 text-white text-sm rounded-lg hover:bg-gray-900 transition-colors">
        Descargar recibo
      </button>

      <RouterLink to="/verify"
        class="block text-center text-sm text-red-600 hover:text-red-700 underline">
        Verificar recibo
      </RouterLink>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from "vue"
import { useRoute } from "vue-router"
import axios from "axios"
import { useContractStore } from "../stores/contract"
import { computeFileHash } from "../utils/proposal.js"

const { apiUrl } = useContractStore()
const route = useRoute()

const callId = computed(() => route.params.callId)

const title = ref("")
const description = ref("")
const files = ref([])
const fileInput = ref(null)
const submitting = ref(false)
const submitError = ref(null)
const submitted = ref(false)
const receipt = ref(null)

const canSubmit = computed(() => {
  if (!callId.value || !title.value.trim()) return false
  if (submitting.value) return false
  return true
})

function onFilesChange() {
  const input = fileInput.value
  if (!input) return
  files.value = Array.from(input.files).map(f => ({
    name: f.name,
    size: f.size,
    file: f,
    hash: null,
    hashing: false,
  }))
}

async function handleSubmit() {
  if (!callId.value || !title.value.trim()) return

  submitting.value = true
  submitError.value = null

  try {
    const fileHashes = []
    for (const f of files.value) {
      f.hashing = true
      try {
        const hash = await computeFileHash(f.file)
        f.hash = hash
        fileHashes.push(hash)
      } catch {
        f.hashing = false
        throw new Error(`Error al hashear archivo: ${f.name}`)
      }
      f.hashing = false
    }

    const res = await axios.post(`${apiUrl}/register-proposal`, {
      callId: callId.value.toLowerCase(),
      title: title.value.trim(),
      description: description.value.trim() || "",
      files: fileHashes,
    })

    const data = res.data

    receipt.value = {
      version: "1",
      timestamp: new Date().toISOString(),
      callId: callId.value.toLowerCase(),
      proposalId: data.proposalId,
      txHash: data.txHash,
      blockNumber: data.blockNumber,
      data: {
        title: title.value.trim(),
        description: description.value.trim(),
        files: files.value.map(f => ({ name: f.name, hash: f.hash })),
      },
      proof: data.proof,
    }

    submitted.value = true
  } catch (err) {
    if (err.response?.data?.message) {
      submitError.value = err.response.data.message
    } else if (err.message) {
      submitError.value = err.message
    } else {
      submitError.value = "Error al registrar la propuesta"
    }
  } finally {
    submitting.value = false
  }
}

function downloadReceipt() {
  const blob = new Blob([JSON.stringify(receipt.value, null, 2)], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `recibo-${receipt.value.proposalId.slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}
</script>
