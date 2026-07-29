<template>
  <div>
    <div class="mb-4">
      <RouterLink to="/calls" class="text-sm text-red-600 hover:text-red-700 underline">
        &larr; Volver a Llamados
      </RouterLink>
    </div>

    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Detalle del Llamado</h1>

    <div v-if="loading" class="text-gray-500">Cargando información…</div>

    <div v-else-if="error" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      {{ error }}
    </div>

    <template v-else-if="callInfo">
      <div class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4 mb-6">
        <div class="flex items-center gap-2 flex-wrap">
          <h2 class="text-lg font-title font-semibold text-gray-900">{{ callInfo.title }}</h2>
          <span v-if="callInfo.finalized"
            class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-blue-100 text-blue-700">
            Finalizado
          </span>
          <span v-else-if="!callClosed"
            class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-green-100 text-green-700">
            Abierto
          </span>
          <span v-else-if="callInfo.hasGuarantee"
            class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-amber-100 text-amber-700">
            Pendiente de finalización
          </span>
          <span v-else
            class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-500">
            Cerrado
          </span>
        </div>

        <p v-if="callInfo.description" class="text-sm text-gray-600">{{ callInfo.description }}</p>

        <div class="space-y-2 text-sm text-gray-600">
          <div><span class="font-medium">Creador:</span> {{ callInfo.creatorEns || shortAddress(callInfo.creator) }}</div>
          <div><span class="font-medium">Llamado:</span> <span class="font-mono text-xs">{{ callInfo.callEns || shortAddress(callInfo.cfp) }}</span></div>
          <div><span class="font-medium">Call ID:</span> <span class="font-mono text-xs text-gray-400">{{ callInfo.callId }}</span></div>
          <div v-if="callInfo.hasGuarantee">
            <span class="font-medium">Garantía:</span> {{ formatTokens(callInfo.guaranteeAmount) }} tokens CFPT
          </div>
          <div><span class="font-medium">Propuestas:</span> {{ callInfo.proposalCount }}</div>
          <div v-if="deliveryTotal > 0">
            <span class="font-medium">Archivos entregados:</span> {{ deliveredCount }} de {{ deliveryTotal }} ({{ deliveryPercent }}%)
            <div class="mt-1 w-full bg-gray-200 rounded-full h-2">
              <div class="h-2 rounded-full transition-all"
                :class="deliveryPercent === 100 ? 'bg-green-500' : deliveryPercent > 0 ? 'bg-amber-400' : 'bg-gray-300'"
                :style="{ width: deliveryPercent + '%' }"></div>
            </div>
          </div>
          <div><span class="font-medium">Cerró:</span> {{ callInfo.closingTimeFormatted }}</div>
        </div>
      </div>

      <div v-if="!blockchain.account && callInfo?.hasGuarantee"
        class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg mb-4">
        Conectá tu wallet para ver opciones de entrega y devolución.
      </div>

      <div v-if="blockchain.account" class="space-y-3">
        <div v-if="isCreator && callInfo.hasGuarantee && callClosed && !callInfo.finalized"
          class="px-4 py-3 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-lg">
          Este llamado requiere finalización del creador.
          <RouterLink :to="`/finalize/${callId}`"
            class="ml-2 text-amber-700 underline font-medium">
            Finalizar llamado →
          </RouterLink>
        </div>

        <div v-if="isCreator && callInfo.hasGuarantee && callInfo.finalized"
          class="px-4 py-3 bg-blue-50 border border-blue-200 text-blue-800 text-sm rounded-lg">
          Llamado finalizado. Los beneficiarios seleccionados pueden reclamar sus devoluciones.
          <RouterLink :to="`/refund/${callId}`"
            class="ml-2 text-blue-700 underline font-medium">
            Ver reembolsos →
          </RouterLink>
        </div>

        <div v-if="userHasProposal && callClosed && !callInfo.finalized"
          class="px-4 py-3 bg-green-50 border border-green-200 text-green-800 text-sm rounded-lg">
          Presentaste una propuesta en este llamado.
          <RouterLink :to="`/deliver/${callId}`"
            class="ml-2 text-green-700 underline font-medium">
            Entregar archivos →
          </RouterLink>
        </div>

        <div v-if="userHasProposal && callInfo.finalized && userIsRefundable && !userAlreadyClaimed"
          class="px-4 py-3 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-lg">
          Tu oferta no fue seleccionada. Podés reclamar la devolución de tus tokens.
          <RouterLink :to="`/refund/${callId}`"
            class="ml-2 text-amber-700 underline font-medium">
            Reclamar devolución →
          </RouterLink>
        </div>

        <div v-if="userHasProposal && callInfo.finalized && userIsRefundable && userAlreadyClaimed"
          class="px-4 py-3 bg-gray-50 border border-gray-200 text-gray-600 text-sm rounded-lg">
          Ya reclamaste la devolución de tus tokens.
        </div>

        <div v-if="userHasProposal && callInfo.finalized && !userIsRefundable"
          class="px-4 py-3 bg-green-50 border border-green-200 text-green-800 text-sm rounded-lg">
          <span class="font-semibold">Tu oferta fue seleccionada.</span> Tu propuesta fue elegida por el creador del llamado.
        </div>

        <div v-if="!isCreator && callInfo?.hasGuarantee && callClosed && !callInfo?.finalized && userDeposited && !userHasProposal"
          class="px-4 py-3 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-lg">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <span>Depositaste una garantía en este llamado pero no registraste una propuesta. Podés retirar tus tokens.</span>
            <button @click="handleWithdrawGuarantee" :disabled="withdrawing"
              class="font-medium text-amber-900 hover:text-amber-950 underline disabled:opacity-50">
              {{ withdrawing ? 'Retirando…' : 'Retirar garantía' }}
            </button>
          </div>
        </div>
      </div>

      <div v-if="!callInfo?.hasGuarantee && callClosed && !callInfo?.finalized"
        class="px-4 py-3 bg-blue-50 border border-blue-200 text-blue-800 text-sm rounded-lg mb-3">
        Llamado anónimo — Podés entregar archivos si presentaste propuesta.
        <RouterLink :to="`/deliver/${callId}`"
          class="ml-2 text-blue-700 underline font-medium">
          Entregar archivos →
        </RouterLink>
      </div>
      <div v-else-if="!callInfo?.hasGuarantee && (!callClosed || callInfo?.finalized)"
        class="px-4 py-3 bg-gray-50 border border-gray-200 text-gray-400 text-sm rounded-lg mb-3">
        {{ callInfo?.finalized ? 'La entrega de archivos ya no está disponible.' : 'La entrega de archivos estará disponible después del cierre del llamado.' }}
      </div>

      <RouterLink v-if="callClosed" :to="`/deliveries/${callId}`"
        class="block px-4 py-3 bg-white border border-gray-200 rounded-lg text-sm text-red-600 hover:text-red-700 hover:border-red-300 transition-colors text-center font-medium">
        Ver entregas del llamado
      </RouterLink>
      <div v-else
        class="block px-4 py-3 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-400 text-center">
        Las entregas estarán disponibles después del cierre del llamado.
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, watch } from "vue"
import { useRoute } from "vue-router"
import axios from "axios"
import { ethers } from "ethers"
import { storeToRefs } from "pinia"
import { useContractStore } from "../stores/contract"
import { useBlockchainStore } from "../stores/blockchain"
import { useEnsDisplay } from "../composables/useEnsDisplay"

const contract = useContractStore()
const blockchain = useBlockchainStore()
const { account } = storeToRefs(blockchain)
const { ensNameFor } = useEnsDisplay()
const route = useRoute()

const callId = computed(() => route.params.callId)

const loading = ref(true)
const error = ref(null)
const callInfo = ref(null)
const isCreator = ref(false)
const userHasProposal = ref(false)
const userIsRefundable = ref(false)
const userAlreadyClaimed = ref(false)
const userDeposited = ref(false)
const withdrawing = ref(false)
const deliveredCount = ref(0)
const deliveryTotal = ref(0)

const callClosed = computed(() => {
  if (!callInfo.value?.closingTime) return false
  return callInfo.value.closingTime * 1000 < Date.now()
})

const deliveryPercent = computed(() => {
  if (deliveryTotal.value === 0) return 0
  return Math.round((deliveredCount.value / deliveryTotal.value) * 100)
})

function shortAddress(addr) {
  if (!addr) return "—"
  return addr.slice(0, 6) + "…" + addr.slice(-4)
}

function formatTokens(wei) {
  try {
    const val = BigInt(wei)
    if (val === 0n) return "0"
    return ethers.formatEther(val)
  } catch {
    return "0"
  }
}

function formatDate(isoString) {
  if (!isoString) return null
  const d = new Date(isoString)
  return d.toLocaleDateString("es-AR", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

async function checkUserProposal(cfpAddress) {
  if (!account.value || !cfpAddress) return

  try {
    const provider = new ethers.JsonRpcProvider(contract.hardhatUrl)
    const cfpAbi = [
      "function proposalCount() view returns (uint256)",
      "function proposals(uint256) view returns (bytes32)",
      "function proposalData(bytes32) view returns (tuple(address sender, uint256 blockNumber, uint256 timestamp))",
      "function finalized() view returns (bool)",
      "function refundable(address) view returns (bool)",
      "function hasClaimed(address) view returns (bool)",
      "function depositors(address) view returns (bool)",
    ]
    const cfp = new ethers.Contract(cfpAddress, cfpAbi, provider)
    const count = Number(await cfp.proposalCount())

    userDeposited.value = await cfp.depositors(account.value)

    for (let i = 0; i < count; i++) {
      const pHash = await cfp.proposals(i)
      const pData = await cfp.proposalData(pHash)
      if (pData.sender.toLowerCase() === account.value.toLowerCase()) {
        userHasProposal.value = true

        if (callInfo.value.finalized) {
          userIsRefundable.value = await cfp.refundable(account.value)
          userAlreadyClaimed.value = await cfp.hasClaimed(account.value)
        }
        break
      }
    }
  } catch { /* empty */ }
}

async function handleWithdrawGuarantee() {
  if (!blockchain.signer || !callInfo.value?.cfp || !contract.cfpABI) return
  withdrawing.value = true
  try {
    const cfp = new ethers.Contract(callInfo.value.cfp, contract.cfpABI, blockchain.signer)
    const tx = await cfp.withdrawGuarantee()
    await tx.wait()
    userDeposited.value = false
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      // user cancelled — do nothing
    } else {
      error.value = err.reason || err.data?.message || err.message || "Error al retirar garantía"
    }
  } finally {
    withdrawing.value = false
  }
}

watch([() => contract.factoryAddress, () => contract.factoryABI], async () => {
  if (!contract.factoryAddress || !contract.factoryABI) return
  try {
    const provider = new ethers.JsonRpcProvider(contract.hardhatUrl)
    const factory = new ethers.Contract(contract.factoryAddress, contract.factoryABI, provider)
    const callData = await factory.calls(callId.value)

    if (callData.creator === ethers.ZeroAddress) {
      error.value = "El llamado no existe"
      loading.value = false
      return
    }

    const cfpAbi = [
      "function closingTime() view returns (uint256)",
      "function guaranteeAmount() view returns (uint256)",
      "function finalized() view returns (bool)",
      "function proposalCount() view returns (uint256)",
    ]
    const cfp = new ethers.Contract(callData.cfp, cfpAbi, provider)

    const closingTime = await cfp.closingTime()
    const guaranteeAmount = await cfp.guaranteeAmount()
    const finalized = await cfp.finalized()
    const proposalCount = Number(await cfp.proposalCount())
    const hasGuarantee = guaranteeAmount > 0n

    const title = ref("")
    const description = ref("")
    try {
      const res = await axios.get(`${contract.apiUrl}/calls/${callId.value}`)
      title.value = res.data.title || ""
      description.value = res.data.description || ""
    } catch { /* empty */ }

    let creatorEns = ""
    let callEns = ""
    ensNameFor(callData.creator).then(name => {
      if (callInfo.value) callInfo.value.creatorEns = name || ""
    })
    ensNameFor(callData.cfp).then(name => {
      if (callInfo.value) callInfo.value.callEns = name || ""
    })

    isCreator.value = account.value && callData.creator.toLowerCase() === account.value.toLowerCase()

    if (proposalCount > 0) {
      try {
        const propRes = await axios.get(`${contract.apiUrl}/deliveries/${callId.value}/proposals`)
        const props = propRes.data || []
        deliveryTotal.value = props.length
        deliveredCount.value = props.filter(p => p.delivered).length
      } catch { /* empty */ }
    }

    callInfo.value = {
      callId: callId.value,
      title: title.value,
      description: description.value,
      creator: callData.creator,
      creatorEns,
      cfp: callData.cfp,
      callEns,
      guaranteeAmount: guaranteeAmount.toString(),
      hasGuarantee,
      finalized,
      proposalCount,
      closingTime: Number(closingTime),
      closingTimeFormatted: formatDate(new Date(Number(closingTime) * 1000).toISOString()),
    }

    if (account.value) {
      await checkUserProposal(callData.cfp)
    }
  } catch (err) {
    error.value = err.message || "Error al cargar el llamado"
  } finally {
    loading.value = false
  }
}, { immediate: true })
</script>
