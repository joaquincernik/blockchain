<template>
  <div>
    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Dashboard de Creador</h1>

    <div v-if="!account" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Conectá tu wallet para ver tu dashboard.
    </div>

    <div v-else-if="role === 'admin'" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      El panel de creador no está disponible para la cuenta administradora.
    </div>

    <div v-else-if="registration.loading" class="text-gray-500">Cargando información…</div>

    <div v-else-if="error" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      {{ error }}
    </div>

    <template v-else>
      <div class="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
        <h2 class="text-lg font-title font-semibold text-gray-900">Estado de Registración</h2>

        <div class="flex items-center gap-2">
          <span class="text-sm text-gray-500">Estado:</span>
          <RegistrationStatus :status="registration.status" />
        </div>

        <div v-if="registration.nonce !== null" class="text-sm text-gray-500">
          Nonce: <span class="font-mono text-gray-700">{{ registration.nonce }}</span>
        </div>

        <div v-if="!registration.isRegistered" class="text-sm">
          <RouterLink to="/register" class="text-red-600 hover:text-red-700 underline">
            Registrarse como creador
          </RouterLink>
        </div>
      </div>

      <div v-if="registration.isRegistered" class="flex gap-4 mt-6">
        <RouterLink to="/dashboard/edit-profile"
          class="flex-1 px-6 py-4 bg-white border border-gray-200 rounded-lg text-center hover:border-red-300 hover:shadow-sm transition-all">
          <span class="block text-sm font-semibold text-gray-900">Editar Perfil</span>
          <span class="block text-xs text-gray-500 mt-1">Actualizar nombre de creador</span>
        </RouterLink>
        <RouterLink v-if="registration.isAuthorized" to="/dashboard/create-call"
          class="flex-1 px-6 py-4 bg-white border border-gray-200 rounded-lg text-center hover:border-red-300 hover:shadow-sm transition-all">
          <span class="block text-sm font-semibold text-gray-900">Crear Llamado</span>
          <span class="block text-xs text-gray-500 mt-1">Abrir convocatoria</span>
        </RouterLink>
      </div>

      <div v-if="registration.isAuthorized && createdCalls.length > 0" class="bg-white border border-gray-200 rounded-lg p-6 mt-6 space-y-4">
        <h2 class="text-lg font-title font-semibold text-gray-900">Mis Llamados</h2>
        <div class="overflow-x-auto">
          <table class="w-full text-sm text-left">
            <thead class="text-gray-500 uppercase text-xs border-b border-gray-200">
              <tr>
                <th class="px-4 py-3 font-medium">ENS</th>
                <th class="px-4 py-3 font-medium">Título</th>
                <th class="px-4 py-3 font-medium">Garantía</th>
                <th class="px-4 py-3 font-medium text-right">Propuestas</th>
                <th class="px-4 py-3 font-medium">Cierre</th>
                <th class="px-4 py-3 font-medium">Estado</th>
                <th class="px-4 py-3 font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100">
              <tr v-for="c in createdCalls" :key="c.callId"
                :class="['hover:bg-gray-50', { 'opacity-40': !c.title }]">
                <td class="px-4 py-3 text-gray-700 text-sm whitespace-nowrap">{{ c.ensName || '—' }}</td>
                <td class="px-4 py-3 text-gray-700 max-w-[200px] truncate font-medium">{{ c.title || 'Sin título' }}</td>
                <td class="px-4 py-3">
                  <span v-if="c.isGuarantee"
                    class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-amber-100 text-amber-700">
                    {{ c.guaranteeDisplay }} CFPT
                  </span>
                  <span v-else class="text-xs text-gray-400">Sin garantía</span>
                </td>
                <td class="px-4 py-3 text-right">
                  <span class="text-sm text-gray-700">{{ c.proposalCount }}</span>
                </td>
                <td class="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">{{ c.closingTimeDisplay || '—' }}</td>
                <td class="px-4 py-3">
                  <span v-if="!c.title"
                    class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-500">
                    Borrador
                  </span>
                  <span v-else-if="c.status === 'open'"
                    class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-green-100 text-green-700">
                    Abierto
                  </span>
                  <span v-else-if="c.status === 'closed'"
                    class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-amber-100 text-amber-700">
                    Cerrado
                  </span>
                  <span v-else-if="c.status === 'finalized'"
                    class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-blue-100 text-blue-700">
                    Finalizado
                  </span>
                  <span v-else
                    class="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-500">
                    —
                  </span>
                </td>
                <td class="px-4 py-3">
                  <div class="flex items-center gap-3">
                    <RouterLink v-if="c.title"
                      :to="`/calls/${c.callId}`"
                      class="text-xs text-gray-500 hover:text-gray-700 underline">
                      Ver
                    </RouterLink>
                    <RouterLink v-if="c.isGuarantee && c.status === 'closed' && c.title"
                      :to="`/finalize/${c.callId}`"
                      class="text-xs text-red-600 hover:text-red-700 underline font-medium">
                      Finalizar
                    </RouterLink>
                    <RouterLink v-if="c.isGuarantee && c.status === 'finalized'"
                      :to="`/refund/${c.callId}`"
                      class="text-xs text-blue-600 hover:text-blue-700 underline">
                      Reembolsos
                    </RouterLink>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, watch } from "vue"
import axios from "axios"
import { ethers } from "ethers"
import RegistrationStatus from "../components/RegistrationStatus.vue"
import { storeToRefs } from "pinia"
import { useBlockchainStore } from "../stores/blockchain"
import { useContractStore } from "../stores/contract"
import { useRoleStore } from "../stores/role"
import { useRegistrationStore } from "../stores/registration"
import { useEnsDisplay } from "../composables/useEnsDisplay"

const blockchain = useBlockchainStore()
const contract = useContractStore()
const { account } = storeToRefs(blockchain)
const { role } = storeToRefs(useRoleStore())
const registration = useRegistrationStore()
const { ensNameFor } = useEnsDisplay()

const error = ref(null)
const createdCalls = ref([])

function formatTokens(wei) {
  try {
    const val = BigInt(wei)
    if (val === 0n) return "0"
    return ethers.formatEther(val)
  } catch {
    return wei
  }
}

function formatDate(timestamp) {
  const date = new Date(Number(timestamp) * 1000)
  return date.toLocaleDateString("es-AR", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function computeStatus(closingTimeTs, isFinalized, hasTitle) {
  if (!hasTitle) return "draft"
  const now = Math.floor(Date.now() / 1000)
  if (isFinalized) return "finalized"
  if (Number(closingTimeTs) <= now) return "closed"
  return "open"
}

watch(() => blockchain.account, async () => {
  if (blockchain.account) await loadCreatedCalls()
}, { immediate: true })

watch([() => contract.factoryAddress, () => contract.factoryABI], () => {
  if (contract.factoryAddress && contract.factoryABI && blockchain.account) {
    loadCreatedCalls()
  }
})

async function loadCreatedCalls() {
  if (!blockchain.account || !contract.factoryAddress || !contract.factoryABI) return

  try {
    const provider = new ethers.JsonRpcProvider(contract.hardhatUrl)
    const c = new ethers.Contract(contract.factoryAddress, contract.factoryABI, provider)

    const count = Number(await c.createdByCount(blockchain.account))
    const calls = []

    for (let i = count - 1; i >= 0; i--) {
      const callId = await c.createdBy(blockchain.account, i)
      let title = ""
      let cfpAddress = ""

      try {
        const res = await axios.get(`${contract.apiUrl}/calls/${callId}`)
        title = res.data.title || ""
        cfpAddress = res.data.cfp || ""
      } catch {
        title = ""
        cfpAddress = ""
      }

      let closingTimeTs = 0n
      let guaranteeAmount = "0"
      let isFinalized = false
      let proposalCount = 0

      if (cfpAddress) {
        try {
          const cfpAbi = [
            "function closingTime() view returns (uint256)",
            "function guaranteeAmount() view returns (uint256)",
            "function finalized() view returns (bool)",
            "function proposalCount() view returns (uint256)",
          ]
          const cfp = new ethers.Contract(cfpAddress, cfpAbi, provider)
          closingTimeTs = await cfp.closingTime()
          guaranteeAmount = (await cfp.guaranteeAmount()).toString()
          isFinalized = await cfp.finalized()
          proposalCount = Number(await cfp.proposalCount())
        } catch { /* empty */ }
      }

      const isGuarantee = BigInt(guaranteeAmount) > 0n
      const hasTitle = !!title
      const status = computeStatus(closingTimeTs, isFinalized, hasTitle)

      let ensName = ""
      if (cfpAddress) {
        ensName = await ensNameFor(cfpAddress) || ""
      }

      calls.push({
        callId,
        title,
        cfpAddress,
        ensName,
        guaranteeAmount,
        guaranteeDisplay: formatTokens(guaranteeAmount),
        isGuarantee,
        closingTimeDisplay: closingTimeTs > 0n ? formatDate(closingTimeTs) : "—",
        proposalCount,
        status,
      })
    }

    createdCalls.value = calls
  } catch {
    /* empty */
  }
}
</script>
