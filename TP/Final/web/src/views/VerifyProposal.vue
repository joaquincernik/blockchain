<template>
  <div>
    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Verificar Recibo</h1>

    <div v-if="!receipt" class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">Subir recibo (JSON)</label>
        <input type="file" accept=".json" @change="handleFileUpload"
          class="w-full text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-red-50 file:text-red-700 hover:file:bg-red-100" />
      </div>
      <div v-if="comparingReceipt" class="px-4 py-3 bg-blue-50 border border-blue-200 text-blue-700 text-sm rounded-lg">
        Comparando con el recibo almacenado en el servidor…
      </div>
      <div v-if="parseError" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
        {{ parseError }}
      </div>
    </div>

    <div v-else class="space-y-6 max-w-2xl">
      <div class="bg-white border border-gray-200 rounded-lg p-6 space-y-3">
        <h2 class="text-lg font-title font-semibold text-gray-900">Datos del recibo</h2>

        <div class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <span class="font-medium text-gray-700">Proposal ID:</span>
          <span class="font-mono text-xs text-gray-600 break-all">{{ receipt.proposalId }}</span>
          <span class="font-medium text-gray-700">Call ID:</span>
          <span class="font-mono text-xs text-gray-600 break-all">{{ receipt.callId }}</span>
          <span class="font-medium text-gray-700">Tx Hash:</span>
          <span class="font-mono text-xs text-gray-600 break-all">{{ receipt.txHash }}</span>
          <span class="font-medium text-gray-700">Bloque:</span>
          <span class="text-gray-600">{{ receipt.blockNumber ?? '—' }}</span>
          <span class="font-medium text-gray-700">Timestamp:</span>
          <span class="text-gray-600">{{ receipt.timestamp }}</span>
          <span class="font-medium text-gray-700">Versión:</span>
          <span class="text-gray-600">{{ receipt.version }}</span>
          <!-- <span class="text-gray-600">{{ receipt.proof }}</span>  lo oculto porque queda super feo-->

        </div>

        <div v-if="receipt.data">
          <h3 class="text-sm font-medium text-gray-700 mb-2">Datos de la propuesta</h3>
          <div class="text-sm text-gray-600 space-y-1">
            <div><span class="font-medium">Título:</span> {{ receipt.data.title }}</div>
            <div><span class="font-medium">Descripción:</span> {{ receipt.data.description || '—' }}</div>
            <div v-if="receipt.data.files?.length">
              <span class="font-medium">Archivos ({{ receipt.data.files.length }}):</span>
              <ul class="list-disc list-inside mt-1 space-y-0.5">
                <li v-for="f in receipt.data.files" :key="f.hash" class="font-mono text-xs">
                  {{ f.name }}
                  <span class="text-gray-400">— {{ f.hash.slice(0, 10) }}…</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div class="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
        <h2 class="text-lg font-title font-semibold text-gray-900">Verificación en cadena</h2>
        <button @click="verifyOnChain" :disabled="verifying"
          class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors">
          {{ verifying ? 'Verificando…' : 'Verificar en cadena' }}
        </button>
        <div v-if="chainResult !== null" class="text-sm space-y-1">
          <div :class="chainResult.exists ? 'text-green-700' : 'text-red-700'">
            <span v-if="chainResult.exists">Compromiso registrado en la cadena</span>
            <span v-else>Compromiso NO encontrado en la cadena</span>
          </div>
          <div v-if="chainResult.exists" class="text-gray-600 space-y-0.5">
            <div>Sender: <span class="font-mono text-xs">{{ chainEnsName || chainResult.sender }}</span></div>
            <div>Bloque: <span class="font-mono text-xs">{{ chainResult.blockNumber }}</span></div>
            <div>Timestamp: <span class="text-xs">{{ chainResult.timestamp }}</span></div>
            <div>Estado: <span class="text-xs">{{ chainResult.estado }}</span></div>
          </div>
        </div>
      </div>

      <div class="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
        <h2 class="text-lg font-title font-semibold text-gray-900">Verificación de integridad</h2>
        <p class="text-xs text-gray-500">Subí un archivo para verificar si pertenece a la propuesta comprometida.</p>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Archivo a verificar</label>
          <input type="file" @change="onVerifyFileChange"
            class="w-full text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-red-50 file:text-red-700 hover:file:bg-red-100" />
        </div>

        <div v-if="verifyingFile" class="px-4 py-3 bg-blue-50 border border-blue-200 text-blue-700 text-sm rounded-lg">
          Verificando archivo…
        </div>

        <div v-if="fileVerifyResult" class="px-4 py-3 text-sm rounded-lg"
          :class="fileVerifyResult.valid ? 'bg-green-50 border border-green-200 text-green-700' : 'bg-red-50 border border-red-200 text-red-700'">
          <div class="font-medium">{{ fileVerifyResult.name }}</div>
          <div class="font-mono text-xs mt-1 break-all">Hash: {{ fileVerifyResult.hash }}</div>
          <div class="mt-1">
            <span v-if="fileVerifyResult.valid">✓ Este archivo pertenece a la propuesta comprometida.</span>
            <span v-else>✗ Este archivo NO pertenece a la propuesta.</span>
          </div>
        </div>

        <button @click="verifyFile" :disabled="!verifyFileObj || verifyingFile"
          class="px-6 py-2 bg-gray-800 text-white text-sm rounded-lg hover:bg-gray-900 disabled:opacity-50 transition-colors">
          {{ verifyingFile ? 'Verificando…' : 'Verificar archivo' }}
        </button>
      </div>

      <button @click="reset" class="text-sm text-gray-500 hover:text-gray-700 underline">
        Cargar otro recibo
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref } from "vue"
import axios from "axios"
import { useContractStore } from "../stores/contract"
import { useEnsDisplay } from "../composables/useEnsDisplay"
import { computeFileHash } from "../utils/proposal.js"

const { apiUrl } = useContractStore()
const { ensNameFor } = useEnsDisplay()

const receipt = ref(null)
const parseError = ref(null)
const comparingReceipt = ref(false)

const verifying = ref(false)
const chainResult = ref(null)
const chainEnsName = ref(null)

const verifyFileObj = ref(null)
const verifyingFile = ref(false)
const fileVerifyResult = ref(null)

function handleFileUpload(e) {
  const file = e.target.files[0]
  if (!file) return
  parseError.value = null
  comparingReceipt.value = true
  const reader = new FileReader()
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(reader.result)
      if (!parsed.proposalId || !parsed.callId) {
        parseError.value = "El recibo debe contener proposalId y callId"
        comparingReceipt.value = false
        return
      }

      let hasGuarantee = false
      try {
        const callRes = await axios.get(`${apiUrl}/calls/${parsed.callId}`)
        hasGuarantee = callRes.data.guaranteeAmount && callRes.data.guaranteeAmount !== "0"
      } catch {
        // Can't determine — skip server comparison
      }

      if (hasGuarantee) {
        try {
          const senderRes = await axios.get(`${apiUrl}/proposal-data/${parsed.callId}/${parsed.proposalId}`)
          const storedRes = await axios.get(`${apiUrl}/calls/${parsed.callId}/receipt/${senderRes.data.sender}`)
          const stored = storedRes.data

          const diffs = []
          if (parsed.proposalId !== stored.proposalId) diffs.push("proposalId")
          if (parsed.callId !== stored.callId) diffs.push("callId")
          if (JSON.stringify(parsed.data?.title) !== JSON.stringify(stored.data?.title)) diffs.push("título")
          if (JSON.stringify(parsed.data?.description) !== JSON.stringify(stored.data?.description)) diffs.push("descripción")
          if (JSON.stringify(parsed.data?.files) !== JSON.stringify(stored.data?.files)) diffs.push("archivos")
          if (JSON.stringify(parsed.proof) !== JSON.stringify(stored.proof)) diffs.push("proof")

          if (diffs.length > 0) {
            parseError.value = `El recibo ha sido modificado respecto al almacenado en el servidor. Campos alterados: ${diffs.join(", ")}`
            comparingReceipt.value = false
            return
          }
        } catch {
          // No stored receipt found — allow without comparing
        }
      }

      receipt.value = parsed
    } catch {
      parseError.value = "JSON inválido"
    } finally {
      comparingReceipt.value = false
    }
  }
  reader.readAsText(file)
}

async function verifyOnChain() {
  verifying.value = true
  chainResult.value = null
  chainEnsName.value = null
  try {
    const res = await axios.get(`${apiUrl}/proposal-data/${receipt.value.callId}/${receipt.value.proposalId}`)
    chainResult.value = {
      exists: true,
      sender: res.data.sender,
      blockNumber: res.data.blockNumber,
      timestamp: res.data.timestamp,
      estado: res.data.estado,
    }
    ensNameFor(res.data.sender).then(name => {
      chainEnsName.value = name
    })
  } catch (err) {
    if (err.response?.status === 404) {
      chainResult.value = { exists: false }
    } else {
      chainResult.value = { exists: false, error: err.message }
    }
  } finally {
    verifying.value = false
  }
}

function onVerifyFileChange(e) {
  const file = e.target.files[0]
  verifyFileObj.value = file || null
  fileVerifyResult.value = null
}

async function verifyFile() {
  if (!verifyFileObj.value || !receipt.value) return
  verifyingFile.value = true
  fileVerifyResult.value = null

  try {
    const hash = await computeFileHash(verifyFileObj.value)
    const proof = receipt.value.proof
    const entry = (receipt.value.data?.files || []).find(f => f.hash?.toLowerCase() === hash.toLowerCase())

    if (!entry || !proof || !proof[hash.toLowerCase()]) {
      fileVerifyResult.value = { name: verifyFileObj.value.name, hash, found: false, valid: false }
      verifyingFile.value = false
      return
    }

    const res = await axios.post(`${apiUrl}/verify-proof`, {
      proposalId: receipt.value.proposalId,
      leaf: hash,
      proof: proof[hash.toLowerCase()],
    })
    fileVerifyResult.value = { name: verifyFileObj.value.name, hash, found: true, valid: res.data.valid }
  } catch {
    fileVerifyResult.value = { name: verifyFileObj.value.name, hash: "—", found: false, valid: false }
  } finally {
    verifyingFile.value = false
  }
}

function reset() {
  receipt.value = null
  parseError.value = null
  comparingReceipt.value = false
  chainResult.value = null
  verifyFileObj.value = null
  verifyingFile.value = false
  fileVerifyResult.value = null
}
</script>
