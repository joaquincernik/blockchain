<template>
  <div>
    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Verificar Recibo</h1>

    <div v-if="!receipt" class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">Subir recibo (JSON)</label>
        <input type="file" accept=".json" @change="handleFileUpload"
          class="w-full text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-red-50 file:text-red-700 hover:file:bg-red-100" />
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
        <p class="text-xs text-gray-500">Carga los archivos originales y los datos para verificar que
          coinciden con el recibo.</p>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Título</label>
          <input v-model="verifyTitle" type="text"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
          <textarea v-model="verifyDescription" rows="2"
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Archivos originales</label>
          <input ref="verifyFileInput" type="file" multiple
            class="w-full text-sm text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-red-50 file:text-red-700 hover:file:bg-red-100" />
        </div>

        <button @click="verifyIntegrity" :disabled="verifyingData"
          class="px-6 py-2 bg-gray-800 text-white text-sm rounded-lg hover:bg-gray-900 disabled:opacity-50 transition-colors">
          {{ verifyingData ? 'Verificando…' : 'Verificar datos' }}
        </button>

        <div v-if="dataResults.length > 0" class="space-y-1">
          <div v-for="r in dataResults" :key="r.label" class="flex items-center gap-2 text-sm"
            :class="r.valid ? 'text-green-700' : 'text-red-700'">
            <span>{{ r.valid ? '✓' : '✗' }}</span>
            <span class="font-mono text-xs">{{ r.label }}</span>
            <span class="text-xs" :class="r.valid ? 'text-green-600' : 'text-red-600'">{{ r.message }}</span>
          </div>
        </div>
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
import { ethers } from "ethers"
import { useContractStore } from "../stores/contract"
import { useEnsDisplay } from "../composables/useEnsDisplay"
import { computeFileHash } from "../utils/proposal.js"

const { apiUrl } = useContractStore()
const { ensNameFor } = useEnsDisplay()

const receipt = ref(null)
const parseError = ref(null)

const verifying = ref(false)
const chainResult = ref(null)
const chainEnsName = ref(null)

const verifyTitle = ref("")
const verifyDescription = ref("")
const verifyFileInput = ref(null)
const verifyingData = ref(false)
const dataResults = ref([])

function handleFileUpload(e) {
  const file = e.target.files[0]
  if (!file) return
  parseError.value = null
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result)
      if (!parsed.proposalId || !parsed.callId) {
        parseError.value = "El recibo debe contener proposalId y callId"
        return
      }
      receipt.value = parsed
    } catch {
      parseError.value = "JSON inválido"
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
    chainEnsName.value = await ensNameFor(res.data.sender)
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

async function verifyIntegrity() {
  verifyingData.value = true
  dataResults.value = []

  const proof = receipt.value.proof
  if (!proof) {
    dataResults.value.push({ label: "proof", valid: false, message: "No hay pruebas en el recibo" })
    verifyingData.value = false
    return
  }

  const results = []

  if (verifyTitle.value.trim()) {
    const titleHash = ethers.keccak256(ethers.toUtf8Bytes(verifyTitle.value.trim()))
    const path = proof[titleHash.toLowerCase()]
   
    if (path) {
      try {
        const res = await axios.post(`${apiUrl}/verify-proof`, {
          proposalId: receipt.value.proposalId,
          leaf: titleHash,
          proof: path,
        })
        results.push({ label: "title", valid: res.data.valid, message: res.data.valid ? "coincide" : "no coincide" })
      } catch {
        results.push({ label: "title", valid: false, message: "error al verificar" })
      }
    } else {
       console.log('====================================');
    console.log(path);
    console.log('====================================');
      results.push({ label: "title", valid: false, message: "no coincide" }) //  si directamente no esta como clave en el array de proofs, ni siquiera pido a la api
    }
  }

  if (verifyDescription.value.trim()) {
    const descHash = ethers.keccak256(ethers.toUtf8Bytes(verifyDescription.value.trim()))
    const path = proof[descHash.toLowerCase()]
    if (path) {
      try {
        const res = await axios.post(`${apiUrl}/verify-proof`, {
          proposalId: receipt.value.proposalId,
          leaf: descHash,
          proof: path,
        })
        results.push({ label: "description", valid: res.data.valid, message: res.data.valid ? "coincide" : "no coincide" })
      } catch {
        results.push({ label: "description", valid: false, message: "error al verificar" })
      }
    } else {
      results.push({ label: "description", valid: false, message: "no coincide" })
    }
  }

  const input = verifyFileInput.value
  if (input?.files?.length > 0) {
    for (const file of input.files) {
      let fileHash
      try {
        fileHash = await computeFileHash(file)
      } catch {
        results.push({ label: file.name, valid: false, message: "error al hashear" })
        continue
      }
      const path = proof[fileHash.toLowerCase()]
      if (path) {
        try {
          const res = await axios.post(`${apiUrl}/verify-proof`, {
            proposalId: receipt.value.proposalId,
            leaf: fileHash,
            proof: path,
          })
          results.push({ label: file.name, valid: res.data.valid, message: res.data.valid ? "coincide" : "no coincide" })
        } catch {
          results.push({ label: file.name, valid: false, message: "error al verificar" })
        }
      } else {
        results.push({ label: file.name, valid: false, message: "no coincide" })
      }
    }
  }

  dataResults.value = results
  verifyingData.value = false
}

function reset() {
  receipt.value = null
  parseError.value = null
  chainResult.value = null
  dataResults.value = []
  verifyTitle.value = ""
  verifyDescription.value = ""
}
</script>
