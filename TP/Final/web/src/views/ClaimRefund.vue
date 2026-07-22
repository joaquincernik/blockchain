<template>
  <div>
    <div class="mb-4">
      <RouterLink to="/calls" class="text-sm text-red-600 hover:text-red-700 underline">
        &larr; Volver a Llamados
      </RouterLink>
    </div>

    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Reclamar Devolución</h1>

    <div v-if="!blockchain.account" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Conectá tu wallet para reclamar la devolución.
    </div>

    <div v-else-if="loading" class="text-gray-500">Cargando información…</div>

    <div v-else-if="error" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      {{ error }}
    </div>

    <div v-else-if="success" class="px-4 py-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">
      Devolución reclamada exitosamente. Los tokens han sido transferidos a tu wallet.
    </div>

    <template v-else>
      <div class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
        <div class="text-sm text-gray-600">
          <strong>Llamado:</strong> <span class="font-mono text-xs">{{ callId }}</span>
        </div>

        <div v-if="!callFinalized" class="px-3 py-2 bg-gray-50 border border-gray-200 text-gray-500 text-xs rounded-lg">
          Este llamado aún no ha sido finalizado por el creador.
        </div>

        <div v-else-if="alreadyClaimed" class="px-3 py-2 bg-blue-50 border border-blue-200 text-blue-700 text-xs rounded-lg">
          Ya reclamaste la devolución de este llamado.
        </div>

        <div v-else-if="isRefundable" class="space-y-3">
          <div class="px-3 py-2 bg-green-50 border border-green-200 text-green-700 text-xs rounded-lg">
            Tenés derecho a la devolución de <strong>{{ formatTokens(guaranteeAmount) }} tokens</strong>.
          </div>

          <div v-if="txStep" class="px-4 py-3 bg-blue-50 border border-blue-200 text-blue-700 text-sm rounded-lg">
            {{ txStep }}
          </div>

          <div v-if="refundError" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
            {{ refundError }}
          </div>

          <button @click="handleClaim"
            :disabled="claiming"
            class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors">
            {{ claiming ? 'Reclamando…' : 'Reclamar devolución' }}
          </button>
        </div>

        <div v-else class="px-3 py-2 bg-gray-50 border border-gray-200 text-gray-500 text-xs rounded-lg">
          No tenés derecho a la devolución en este llamado.
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from "vue"
import { useRoute } from "vue-router"
import { ethers } from "ethers"
import { storeToRefs } from "pinia"
import { useContractStore } from "../stores/contract"
import { useBlockchainStore } from "../stores/blockchain"

const contract = useContractStore()
const blockchain = useBlockchainStore()
const { account } = storeToRefs(blockchain)
const route = useRoute()

const callId = computed(() => route.params.callId)

const loading = ref(true)
const error = ref(null)
const success = ref(false)
const claiming = ref(false)
const refundError = ref(null)
const txStep = ref("")

const callFinalized = ref(false)
const isRefundable = ref(false)
const alreadyClaimed = ref(false)
const guaranteeAmount = ref(0n)

function formatTokens(wei) {
  try {
    return ethers.formatEther(BigInt(wei))
  } catch {
    return "0"
  }
}

async function handleClaim() {
  if (!blockchain.signer || !contract.factoryAddress) return

  claiming.value = true
  refundError.value = null
  txStep.value = "Reclamando devolución..."

  try {
    const c = new ethers.Contract(contract.factoryAddress, contract.factoryABI, blockchain.signer)
    const callInfo = await c.calls(callId.value)

    const cfpAbi = [
      "function claimRefund()",
      "function finalized() view returns (bool)",
      "function refundable(address) view returns (bool)",
      "function hasClaimed(address) view returns (bool)",
      "function guaranteeAmount() view returns (uint256)"
    ]
    const cfp = new ethers.Contract(callInfo.cfp, cfpAbi, blockchain.signer)
    const tx = await cfp.claimRefund()
    await tx.wait()
    success.value = true
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      refundError.value = "Transacción rechazada en MetaMask"
    } else if (err.reason) {
      refundError.value = err.reason
    } else {
      refundError.value = err.message || "Error al reclamar"
    }
  } finally {
    claiming.value = false
    txStep.value = ""
  }
}

onMounted(async () => {
  if (!account.value) {
    loading.value = false
    return
  }

  try {
    const readProvider = new ethers.JsonRpcProvider(contract.hardhatUrl)
    const c = new ethers.Contract(contract.factoryAddress, contract.factoryABI, readProvider)
    const callInfo = await c.calls(callId.value)

    if (callInfo.creator === ethers.ZeroAddress) {
      error.value = "El llamado no existe"
      loading.value = false
      return
    }

    const cfpAbi = [
      "function finalized() view returns (bool)",
      "function refundable(address) view returns (bool)",
      "function hasClaimed(address) view returns (bool)",
      "function guaranteeAmount() view returns (uint256)"
    ]
    const cfp = new ethers.Contract(callInfo.cfp, cfpAbi, readProvider)

    callFinalized.value = await cfp.finalized()
    guaranteeAmount.value = await cfp.guaranteeAmount()

    if (callFinalized.value) {
      isRefundable.value = await cfp.refundable(account.value)
      alreadyClaimed.value = await cfp.hasClaimed(account.value)
    }
  } catch (err) {
    error.value = err.message || "Error al cargar el llamado"
  } finally {
    loading.value = false
  }
})
</script>
