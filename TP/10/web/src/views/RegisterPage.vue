<template>
  <div>
    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Registro de Creador</h1>

    <div v-if="!account" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Conectá tu wallet para registrarte como creador.
    </div>

    <div v-else-if="role === 'admin'" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      La cuenta administradora no puede registrarse como creador.
    </div>

    <template v-else-if="existingStatus">
      <div class="px-4 py-3 bg-blue-50 border border-blue-200 text-blue-700 text-sm rounded-lg mb-4">
        Ya estás registrado. Estado actual:
        <RegistrationStatus :status="existingStatus" />
      </div>
      <RouterLink to="/dashboard" class="text-red-600 hover:text-red-700 text-sm underline">
        Ir al Dashboard
      </RouterLink>
    </template>

    <form v-else-if="!txHash && !polling" @submit.prevent="handleRegister" class="max-w-md space-y-4">
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
        <input
          v-model="name"
          type="text"
          required
          placeholder="Tu nombre o seudónimo"
          class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
        />
      </div>

      <div v-if="step === 'sign'" class="text-sm text-gray-500">
        Firmando mensaje EIP-712 en MetaMask…
      </div>
      <div v-else-if="step === 'api' && apiError" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
        {{ apiError }}
      </div>
      <div v-else-if="step === 'tx'" class="text-sm text-gray-500">
        Confirmá la transacción en MetaMask para registrarte en el contrato.
      </div>

      <button
        v-if="step === 'idle' || step === 'api'"
        type="submit"
        :disabled="!name.trim() || loading"
        class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {{ loading ? 'Procesando…' : 'Firmar y Registrarse' }}
      </button>
    </form>

    <div v-else class="space-y-4">
      <div class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
        Transacción enviada: {{ txHash }}
      </div>
      <div v-if="polling" class="text-sm text-gray-500">
        Esperando confirmación on-chain…
      </div>
      <div v-else-if="finalStatus" class="px-4 py-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">
        Registro completado. Estado:
        <RegistrationStatus :status="finalStatus" />
        <RouterLink to="/dashboard" class="ml-2 text-red-600 hover:text-red-700 underline text-sm">
          Ir al Dashboard
        </RouterLink>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from "vue"
import { ethers } from "ethers"
import axios from "axios"
import RegistrationStatus from "../components/RegistrationStatus.vue"
import { signRegisterRequest } from "../utils/signatures.js"

const props = defineProps(["account", "signer", "apiUrl", "hardhatUrl", "factoryABI", "factoryAddress", "role"])

const name = ref("")
const loading = ref(false)
const step = ref("idle")
const apiError = ref(null)
const txHash = ref(null)
const polling = ref(false)
const finalStatus = ref(null)
const existingStatus = ref(null)

async function checkExisting() {
  if (!props.account) return
  try {
    const res = await axios.get(`${props.apiUrl}/registrations/${props.account}`)
    if (res.data.status !== "pending" || res.data.name) {
      existingStatus.value = res.data.status
    }
  } catch (_) {
  }
}

onMounted(async () => {
  await checkExisting()
})

async function handleRegister() {
  if (!props.account || !props.signer || !props.factoryABI || !props.factoryAddress || props.role === "admin") return

  apiError.value = null
  step.value = "sign"
  loading.value = true

  try {
    const signature = await signRegisterRequest(
      props.signer,
      props.factoryAddress,
      0,
      name.value.trim()
    )

    step.value = "api"

    const regRes = await axios.post(`${props.apiUrl}/register`, {
      address: props.account,
      signature,
      name: name.value.trim(),
    })

    if (regRes.data.status === "pending" || regRes.data.status === "registered") {
      step.value = "tx"

      const contract = new ethers.Contract(
        props.factoryAddress,
        props.factoryABI,
        props.signer
      )

      const tx = await contract.register()
      txHash.value = tx.hash
      await tx.wait()

      polling.value = true
      const maxAttempts = 30
      for (let i = 0; i < maxAttempts; i++) {
        await new Promise(r => setTimeout(r, 2000))
        const checkRes = await axios.get(`${props.apiUrl}/registrations/${props.account}`)
        if (checkRes.data.status === "registered" || checkRes.data.status === "authorized") {
          finalStatus.value = checkRes.data.status
          polling.value = false
          return
        }
      }
      polling.value = false
      finalStatus.value = "registered"
    }
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      apiError.value = "Firma rechazada en MetaMask"
    } else if (err.response) {
      apiError.value = err.response.data.message || "Error en la API"
    } else {
      apiError.value = err.message || "Error inesperado"
    }
  } finally {
    loading.value = false
    if (apiError.value) step.value = "api"
  }
}
</script>
