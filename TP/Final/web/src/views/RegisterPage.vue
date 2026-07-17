<template>
  <div>
    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Registro de Creador</h1>

    <div v-if="!account" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Conectá tu wallet para registrarte como creador.
    </div>

    <div v-else-if="role === 'admin'" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      La cuenta administradora no puede registrarse como creador.
    </div>

    <div v-else-if="!ensRegistered" class="space-y-4 max-w-md">
      <div class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
        Antes de registrarte como creador, necesitás registrar un nombre ENS en el dominio <code class="bg-yellow-100 px-1 rounded">usuarios.cfp</code>.
      </div>
      <RouterLink to="/register-ens"
        class="inline-block px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors">
        Registrar Nombre ENS
      </RouterLink>
    </div>

    <template v-else-if="registration.status == 'registered'">
      <div class="px-4 py-3 bg-blue-50 border border-blue-200 text-blue-700 text-sm rounded-lg mb-4">
        Ya estás registrado como <strong>{{ userEnsName || registration.name }}</strong>. Estado actual: {{ registration.status }}
      </div>
      <RouterLink to="/dashboard" class="text-red-600 hover:text-red-700 text-sm underline">
        Ir al Dashboard
      </RouterLink>
    </template>

    <div v-else-if="ensRegistered && registration.status !== 'registered'" class="max-w-md space-y-4">
      <div class="px-4 py-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">
        Tu nombre ENS: <strong>{{ userEnsName }}</strong>
      </div>

      <div v-if="temporalName && !submitting" class="space-y-4">
        <div class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
          Tenés un registro pendiente por completar.
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
          <input :value="temporalName" disabled
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-100" />
        </div>
        <button @click="handleContinue"
          class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors">
          Completar registro
        </button>
      </div>

      <form v-else-if="!submitting" @submit.prevent="handleRegister" class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Nombre</label>
          <input v-model="name" type="text" required placeholder="Tu nombre o seudónimo" 
            class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
        </div>

        <button type="submit" :disabled="!name.trim()"
          class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
          Firmar y Registrarse
        </button>
      </form>

      <div v-else class="space-y-3">
        <div v-if="step === 'tx'"
          class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
          Enviando transacción al contrato…
        </div>
        <div v-if="step === 'sign'"
          class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
          Firmando mensaje EIP-712 en MetaMask…
        </div>
        <div v-if="step === 'api'"
          class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
          Registrando en la base de datos…
        </div>
        <div v-if="apiError" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {{ apiError }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch } from "vue"
import { useRouter } from "vue-router"
import { ethers } from "ethers"
import axios from "axios"
import { signRegisterRequest } from "../utils/signatures.js"
import { storeToRefs } from "pinia"
import { useBlockchainStore } from "../stores/blockchain"
import { useContractStore } from "../stores/contract"
import { useRoleStore } from "../stores/role"
import { useRegistrationStore } from "../stores/registration"
import { useEnsStore } from "../stores/ens"

const blockchain = useBlockchainStore()
const contract = useContractStore()
const { account } = storeToRefs(blockchain)
const { role } = storeToRefs(useRoleStore())
const registration = useRegistrationStore()
const ens = useEnsStore()

const router = useRouter()

const name = ref("")
const submitting = ref(false)
const step = ref("idle")
const apiError = ref(null)
const temporalName = ref(null)
const temporalCheckDone = ref(false)
const ensRegistered = ref(false)
const userEnsName = ref(null)

watch(() => blockchain.account, async (newAccount) => {
  temporalCheckDone.value = false
  temporalName.value = null
  ensRegistered.value = false
  userEnsName.value = null

  if (!newAccount) {
    temporalCheckDone.value = true
    return
  }

  // Check ENS registration
  try {
    await ens.fetchConfig()
    const ensName = await ens.fetchUserEnsName(newAccount)
    if (ensName) {
      ensRegistered.value = true
      userEnsName.value = ensName
      name.value = ensName.split(".")[0]
    }
  } catch {
    ensRegistered.value = false
  }

  try {
    const res = await axios.get(`${contract.apiUrl}/register-temporal/${newAccount}`)
    temporalName.value = res.data?.name || null
  } catch {
    temporalName.value = null
  } finally {
    temporalCheckDone.value = true
  }
}, { immediate: true })

async function handleRegister() {
  if (!blockchain.account || !blockchain.signer || !contract.factoryABI || !contract.factoryAddress || role === "admin") return

  apiError.value = null
  submitting.value = true

  try {
    step.value = "tx"
    const c = new ethers.Contract(
      contract.factoryAddress,
      contract.factoryABI,
      blockchain.signer
    )
    await c.register()

    try {
      await axios.post(`${contract.apiUrl}/register-temporal`, {
        address: blockchain.account,
        name: name.value.trim(),
      })
      temporalName.value = name.value.trim()
    } catch { /* empty */ }

    step.value = "sign"
    let n = await axios.get(`${contract.apiUrl}/registrations/${blockchain.account}`)
    let nonce = n.data.nonce ?? 0

    const signature = await signRegisterRequest(
      blockchain.signer,
      contract.factoryAddress,
      nonce,
      name.value.trim()
    )

    step.value = "api"
    await axios.post(`${contract.apiUrl}/register`, {
      address: blockchain.account,
      signature,
      name: name.value.trim(),
    })

    temporalName.value = null
    await registration.fetch()
    router.push("/dashboard")
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      apiError.value = "Firma rechazada en MetaMask"
    } else if (err.reason) {
      apiError.value = err.reason
    } else if (err.response) {
      apiError.value = err.response.data.message || "Error en la API"
    } else {
      apiError.value = err.message || "Error inesperado"
      console.log(err)
    }
  } finally {
    if (apiError.value) {
      submitting.value = false
      step.value = "idle"
    }
  }
}

async function handleContinue() {
  if (!blockchain.account || !blockchain.signer || !contract.factoryABI || !contract.factoryAddress) return

  apiError.value = null
  submitting.value = true

  try {
    step.value = "sign"
    let n = await axios.get(`${contract.apiUrl}/registrations/${blockchain.account}`)
    let nonce = n.data.nonce ?? 0

    const signature = await signRegisterRequest(
      blockchain.signer,
      contract.factoryAddress,
      nonce,
      temporalName.value,
    )

    step.value = "api"
    await axios.post(`${contract.apiUrl}/register`, {
      address: blockchain.account,
      signature,
      name: temporalName.value,
    })

    temporalName.value = null
    await registration.fetch()
    router.push("/dashboard")
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      apiError.value = "Firma rechazada en MetaMask"
    } else if (err.reason) {
      apiError.value = err.reason
    } else if (err.response) {
      apiError.value = err.response.data.message || "Error en la API"
    } else {
      apiError.value = err.message || "Error inesperado"
      console.log(err)
    }
  } finally {
    if (apiError.value) {
      submitting.value = false
      step.value = "idle"
    }
  }
}
</script>
