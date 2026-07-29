<template>
  <div>
    <div class="mb-4">
      <RouterLink to="/calls" class="text-sm text-red-600 hover:text-red-700 underline">
        &larr; Volver a Llamados
      </RouterLink>
    </div>

    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Presentar Propuesta</h1>

    <div v-if="loadingCall" class="text-gray-500">Cargando información del llamado…</div>

    <template v-else-if="!submitted">
      <div v-if="hasGuarantee"
        class="px-4 py-3 bg-amber-50 border border-amber-300 text-amber-900 text-sm rounded-lg mb-4">
        <strong>Llamado con garantía</strong> — La presentación no es anónima. Se depositarán
        {{ formatTokens(guaranteeAmount) }} tokens CFPT como garantía de oferta en el contrato del llamado.
      </div>
      <div v-else
        class="px-4 py-3 bg-blue-50 border border-blue-200 text-blue-800 text-sm rounded-lg mb-4">
        <strong>Llamado sin garantía</strong> — La presentación es anónima. Tu identidad no será revelada al creador del llamado.
      </div>

      <div v-if="hasGuarantee && !blockchain.account"
        class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg mb-4">
        Conectá tu wallet de Metamask para presentar propuesta en este llamado.
      </div>

      <div v-if="hasGuarantee && userEnsChecked && !userHasEns"
        class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg mb-4">
        Necesitás tener registrado un nombre ENS para presentar propuestas.
        <RouterLink to="/register-ens" class="underline font-medium ml-1">Registrar ENS →</RouterLink>
      </div>

      <div v-if="alreadySubmitted"
        class="px-4 py-3 bg-purple-50 border border-purple-200 text-purple-800 text-sm rounded-lg mb-4">
        Ya presentaste una propuesta en este llamado.
        <RouterLink to="/calls" class="underline font-medium ml-1">Volver a Llamados</RouterLink>
      </div>

      <div v-if="hasGuarantee && blockchain.account && userHasEns" class="px-4 py-3 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-lg mb-4">
        <strong>Garantía:</strong> {{ formatTokens(guaranteeAmount) }} CFPT por propuesta.
        Saldo: {{ formatTokens(tokenBalance) }} tokens.
        <RouterLink v-if="tokenBalance < guaranteeAmount" to="/tokens"
          class="text-amber-700 underline ml-1">Comprar tokens</RouterLink>
      </div>

      <div v-if="hasGuarantee && blockchain.account && !alreadySubmitted && !proposalTemporal && pendingAllowance"
        class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg mb-4">
        <strong>Approve pendiente</strong> — Aprobaste el uso de tokens para este llamado pero no completaste el depósito.
        <button @click="revokeAllowance" :disabled="revoking"
          class="ml-2 font-medium text-yellow-900 hover:text-yellow-950 underline disabled:opacity-50">
          {{ revoking ? 'Revocando…' : 'Revocar approve' }}
        </button>
      </div>

      <div v-if="hasGuarantee && proposalTemporal"
        class="px-4 py-3 bg-blue-50 border border-blue-200 text-blue-800 text-sm rounded-lg mb-4">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <span>Tenés una propuesta con garantía pendiente de registración en el llamado.</span>
          <div class="flex gap-3">
            <!-- <button v-if="!callClosed" @click="resumeProposal" :disabled="submitting"
              class="font-medium text-blue-900 hover:text-blue-950 underline disabled:opacity-50">
              {{ submitting ? txStep : 'Completar registro →' }}
            </button> -->
            <button @click="withdrawGuarantee" :disabled="withdrawing"
              class="font-medium text-red-700 hover:text-red-800 underline disabled:opacity-50">
              {{ withdrawing ? 'Retirando…' : 'Retirar garantía' }}
            </button>
          </div>
        </div>
      </div>
      <div v-if="userEnsChecked && (!hasGuarantee || userHasEns) && !alreadySubmitted" class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
        <div class="text-sm text-gray-500 mb-2">
          Llamado:
          <span v-if="showCallAddress" class="font-mono text-xs text-gray-700">{{ cfpAddress }}</span>
          <span v-else-if="callEnsName" class="font-semibold text-gray-800">{{ callEnsName }}</span>
          <span v-else class="font-mono text-xs text-gray-700">{{ callId }}</span>
          <button v-if="cfpAddress" @click="showCallAddress = !showCallAddress"
            class="ml-2 text-xs text-gray-400 hover:text-gray-600 underline">
            {{ showCallAddress ? 'ENS' : 'Address' }}
          </button>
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

        <div v-if="txStep" class="px-4 py-3 bg-blue-50 border border-blue-200 text-blue-700 text-sm rounded-lg">
          {{ txStep }}
        </div>

        <div v-if="submitError" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {{ submitError }}
        </div>

        <button @click="handleSubmit"
          :disabled="submitting || !canSubmit"
          class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors">
          {{ submitting ? 'Enviando…' : hasGuarantee ? 'Aprobar y enviar propuesta' : 'Enviar propuesta' }}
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
        <div v-if="receipt.txHash"><span class="font-medium text-gray-700">Tx Hash:</span>
          <span class="font-mono text-xs text-gray-600 break-all">{{ receipt.txHash }}</span>
        </div>
        <div v-if="receipt.blockNumber"><span class="font-medium text-gray-700">Bloque:</span>
          <span class="text-gray-600">{{ receipt.blockNumber }}</span>
        </div>
        <div><span class="font-medium text-gray-700">Timestamp:</span>
          <span class="text-gray-600">{{ receipt.timestamp }}</span>
        </div>
        <div><span class="font-medium text-gray-700">Archivos:</span>
          <span class="text-gray-600">{{ receipt.data.files.length }}</span>
        </div>
      </div>

      <button v-if="receipt.txHash" @click="downloadReceipt"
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
import { ref, computed, onMounted } from "vue"
import { useRoute } from "vue-router"
import axios from "axios"
import { ethers } from "ethers"
import { storeToRefs } from "pinia"
import { useContractStore } from "../stores/contract"
import { useBlockchainStore } from "../stores/blockchain"
import { useTokenStore } from "../stores/token"
import { useEnsStore } from "../stores/ens"
import { computeFileHash } from "../utils/proposal.js"
import { useEnsDisplay } from "../composables/useEnsDisplay.js"

const contract = useContractStore()
const { ensNameFor } = useEnsDisplay()
const blockchain = useBlockchainStore()
const { account } = storeToRefs(blockchain)
const tokenStore = useTokenStore()
const ensStore = useEnsStore()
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
const txStep = ref("")

const loadingCall = ref(true)
const hasGuarantee = ref(false)
const guaranteeAmount = ref(0n)
const cfpAddress = ref(null)
const callEnsName = ref(null)
const showCallAddress = ref(false)
const tokenBalance = ref(0n)
const userHasEns = ref(false)
const userEnsChecked = ref(false)
const alreadySubmitted = ref(false)
const proposalTemporal = ref(null)
const pendingAllowance = ref(false)
const revoking = ref(false)
const withdrawing = ref(false)
const callClosed = ref(false)

const canSubmit = computed(() => {
  if (!callId.value || !title.value.trim()) return false
  if (files.value.length === 0) return false
  if (submitting.value) return false
  if (hasGuarantee.value && !userHasEns.value) return false
  if (hasGuarantee.value && !blockchain.account) return false
  return true
})

function formatTokens(wei) {
  try {
    return ethers.formatEther(BigInt(wei))
  } catch {
    return "0"
  }
}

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
  txStep.value = ""

  try {
    if (hasGuarantee.value && account.value) {
      try {
        const checkRes = await axios.get(
          `${contract.apiUrl}/calls/${callId.value}/check-proposal/${account.value}`
        )
        if (checkRes.data.hasProposal) {
          submitError.value = "Ya presentaste una propuesta en este llamado."
          alreadySubmitted.value = true
          return
        }
      } catch { /* continue — on-chain TX will catch it */ }
    }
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

    if (hasGuarantee.value && blockchain.signer) {
      await tokenStore.fetchBalance()
      tokenBalance.value = tokenStore.balance
      if (tokenBalance.value < guaranteeAmount.value) {
        throw new Error("No tenés suficientes tokens para la garantía requerida. Comprá tokens primero.")
      }

      txStep.value = "Construyendo Merkle tree..."
      const merkleRes = await axios.post(`${contract.apiUrl}/build-proposal`, {
        callId: callId.value.toLowerCase(),
        title: title.value.trim(),
        description: description.value.trim() || "",
        files: fileHashes,
      })
      const proposalId = merkleRes.data.proposalId
      const proof = merkleRes.data.proof

      const cfp = new ethers.Contract(cfpAddress.value, contract.cfpABI, blockchain.signer)

      if (proposalTemporal.value) {
        txStep.value = "TX 3/3: Registrando propuesta..."
      } else {
        const currentAllowance = await tokenStore.allowance(cfpAddress.value)
        if (currentAllowance < guaranteeAmount.value) {
          txStep.value = "TX 1/3: Aprobando tokens..."
          await tokenStore.approve(cfpAddress.value, guaranteeAmount.value)
        }

        txStep.value = "TX 2/3: Depositing garantía..."
        const tx2 = await cfp.depositGuarantee(blockchain.account)
        await tx2.wait()

        try {
          await axios.post(`${contract.apiUrl}/proposal-temporal`, {
            proposalId,
            callId: callId.value.toLowerCase(),
            address: blockchain.account,
            step: 1,
          })
        } catch { /* temporal is best-effort */ }

        txStep.value = "TX 3/3: Registrando propuesta..."
      }

      const tx3 = await cfp.submitProposalWithGuarantee(proposalId)
      const receipt3 = await tx3.wait()

      try {
        await axios.delete(`${contract.apiUrl}/proposal-temporal/${proposalId}`)
      } catch { /* temporal cleanup is best-effort */ }

      receipt.value = {
        version: "1",
        timestamp: new Date().toISOString(),
        callId: callId.value.toLowerCase(),
        proposalId,
        txHash: receipt3.hash,
        blockNumber: receipt3.blockNumber,
        data: {
          title: title.value.trim(),
          description: description.value.trim(),
          files: files.value.map(f => ({ name: f.name, hash: f.hash })),
        },
        proof,
      }

      try {
        await axios.post(`${contract.apiUrl}/calls/${callId.value}/store-receipt`, { receipt: receipt.value })
      } catch { /* store-receipt is best-effort */ }

      try {
        await axios.post(`${contract.apiUrl}/proposal-sync`, {
          callId: callId.value.toLowerCase(),
          proposalId,
          title: title.value.trim(),
          description: description.value.trim(),
          files: files.value.map(f => ({ name: f.name, hash: f.hash })),
        })
      } catch { /* sync is best-effort */ }
    } else {
      const res = await axios.post(`${contract.apiUrl}/register-proposal`, {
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
    }

    submitted.value = true
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      window.location.reload()
    } else if (err.response?.data?.message) {
      submitError.value = err.response.data.message
    } else {
      const msg = err.reason || err.data?.message || err.message || ""
      if (msg.includes("insufficient allowance") || msg.includes("transfer amount exceeds balance")) {
        submitError.value = "Saldo de tokens insuficiente para la garantía. Comprá más tokens."
      } else if (msg.includes("El llamado no existe")) {
        submitError.value = "El llamado no existe en la blockchain."
      } else if (msg.includes("Convocatoria cerrada")) {
        submitError.value = "La convocatoria ya está cerrada."
      } else if (msg.includes("Este llamado no requiere garantía")) {
        submitError.value = "Este llamado no requiere garantía de oferta."
      } else {
        submitError.value = msg || "Error al registrar la propuesta"
      }
    }
  } finally {
    submitting.value = false
    txStep.value = ""
  }
}

async function resumeProposal() {
  const temp = proposalTemporal.value
  if (!temp || !blockchain.signer) return

  submitting.value = true
  submitError.value = null

  try {
    txStep.value = "TX 3/3: Registrando propuesta..."
    const cfp = new ethers.Contract(cfpAddress.value, contract.cfpABI, blockchain.signer)
    const tx3 = await cfp.submitProposalWithGuarantee(temp.proposalId)
    const receipt3 = await tx3.wait()

    try {
      await axios.delete(`${contract.apiUrl}/proposal-temporal/${temp.proposalId}`)
    } catch { /* temporal cleanup is best-effort */ }

    receipt.value = {
      version: "1",
      timestamp: new Date().toISOString(),
      callId: callId.value.toLowerCase(),
      proposalId: temp.proposalId,
      txHash: receipt3.hash,
      blockNumber: receipt3.blockNumber,
      data: {
        title: title.value.trim(),
        description: description.value.trim(),
        files: files.value.map(f => ({ name: f.name, hash: f.hash })),
      },
      proof: {},
    }

    try {
      await axios.post(`${contract.apiUrl}/calls/${callId.value}/store-receipt`, { receipt: receipt.value })
    } catch { /* store-receipt is best-effort */ }

    try {
      await axios.post(`${contract.apiUrl}/proposal-sync`, {
        callId: callId.value.toLowerCase(),
        proposalId: temp.proposalId,
        title: title.value.trim(),
        description: description.value.trim(),
        files: files.value.map(f => ({ name: f.name, hash: f.hash })),
      })
    } catch { /* sync is best-effort */ }

    proposalTemporal.value = null
    submitted.value = true
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      window.location.reload()
    } else {
      const msg = err.reason || err.data?.message || err.message || ""
      submitError.value = msg || "Error al completar la propuesta"
    }
  } finally {
    submitting.value = false
    txStep.value = ""
  }
}

async function revokeAllowance() {
  revoking.value = true
  try {
    await tokenStore.approve(cfpAddress.value, 0n)
    pendingAllowance.value = false
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      // user cancelled the revoke tx — do nothing
    } else {
      submitError.value = "Error al revocar el approve"
    }
  } finally {
    revoking.value = false
  }
}

async function withdrawGuarantee() {
  withdrawing.value = true
  try {
    const cfp = new ethers.Contract(cfpAddress.value, contract.cfpABI, blockchain.signer)
    const tx = await cfp.withdrawGuarantee()
    await tx.wait()
    const pid = proposalTemporal.value?.proposalId
    proposalTemporal.value = null
    if (pid) {
      try {
        await axios.delete(`${contract.apiUrl}/proposal-temporal/${pid}`)
      } catch { /* best-effort */ }
    }
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      // user cancelled — do nothing
    } else {
      submitError.value = err.reason || err.data?.message || err.message || "Error al retirar garantía"
    }
  } finally {
    withdrawing.value = false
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

onMounted(async () => {
  try {
    const res = await axios.get(`${contract.apiUrl}/calls/${callId.value}`)
    const data = res.data
    hasGuarantee.value = data.guaranteeAmount && data.guaranteeAmount !== "0"
    if (hasGuarantee.value) {
      guaranteeAmount.value = BigInt(data.guaranteeAmount)
      cfpAddress.value = data.cfp
      if (account.value) {
        await tokenStore.fetchBalance()
        tokenBalance.value = tokenStore.balance
      }
    } else {
      cfpAddress.value = data.cfp
    }
    if (cfpAddress.value) {
      callEnsName.value = await ensNameFor(cfpAddress.value)
      try {
        const ctRes = await axios.get(`${contract.apiUrl}/closing-time/${callId.value}`)
        const ct = new Date(ctRes.data.closingTime)
        callClosed.value = ct < new Date()
      } catch { /* empty */ }
    }
    if (account.value) {
      await ensStore.fetchUserEnsName(account.value)
      userHasEns.value = !!ensStore.userEnsName
      try {
        const checkRes = await axios.get(`${contract.apiUrl}/calls/${callId.value}/check-proposal/${account.value}`)
        alreadySubmitted.value = checkRes.data.hasProposal
      } catch { /* empty */ }

      if (!alreadySubmitted.value && hasGuarantee.value) {
        try {
          const tempRes = await axios.get(`${contract.apiUrl}/proposal-temporal/${callId.value}/${account.value}`)
          if (tempRes.data && tempRes.data.proposalId) {
            proposalTemporal.value = tempRes.data
          }
        } catch { /* empty */ }
        if (!proposalTemporal.value) {
          try {
            const allowed = await tokenStore.allowance(cfpAddress.value)
            if (allowed > 0n) pendingAllowance.value = true
          } catch { /* empty */ }
        }
      }
    }
    userEnsChecked.value = true
  } catch {
    hasGuarantee.value = false
    userEnsChecked.value = true
  } finally {
    loadingCall.value = false
  }
})
</script>
