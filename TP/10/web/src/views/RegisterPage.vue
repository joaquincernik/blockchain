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
        Ya estás registrado. Estado actual: {{ existingStatus }}
      </div>
      <RouterLink to="/dashboard" class="text-red-600 hover:text-red-700 text-sm underline">
        Ir al Dashboard
      </RouterLink>
    </template>

    <form v-else-if="!submitting" @submit.prevent="handleRegister" class="max-w-md space-y-4">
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

    <div v-else class="space-y-3 max-w-md">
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
</template>

<script setup>
import { ref, onMounted } from "vue"
import { useRouter } from "vue-router"
import { ethers } from "ethers"
import axios from "axios"
import { signRegisterRequest } from "../utils/signatures.js"

const props = defineProps(["account", "signer", "apiUrl", "hardhatUrl", "factoryABI", "factoryAddress", "role"])
const router = useRouter()

const name = ref("")
const submitting = ref(false)
const step = ref("idle")
const apiError = ref(null)
const existingStatus = ref(null)

async function checkExisting() {
  if (!props.account) return
  try {
    const res = await axios.get(`${props.apiUrl}/registrations/${props.account}`)
    if (res.data.status == "authorized") {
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
  submitting.value = true

  try {
    step.value = "tx"
    const contract = new ethers.Contract(
      props.factoryAddress,
      props.factoryABI,
      props.signer
    )
    await contract.register()

    step.value = "sign"
    //ahora el usaurio se puede volver a registrar, neceisot el nonce verdadero
    let n = await axios.get(`${props.apiUrl}/registrations/${props.account}`)

    let nonce = n.data.nonce ?? 0

    const signature = await signRegisterRequest(
      props.signer,
      props.factoryAddress,
      nonce,
      name.value.trim()
    )

    step.value = "api"
    await axios.post(`${props.apiUrl}/register`, {
      address: props.account,
      signature,
      name: name.value.trim(),
    })

    router.push("/dashboard")
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      apiError.value = "Firma rechazada en MetaMask"
      router.push("/dashboard")

    } else if (err.reason) {
      apiError.value = err.reason
    } else if (err.response) {
      apiError.value = err.response.data.message || "Error en la API"
    } else {
      apiError.value = err.message || "Error inesperado"
      console.log(err);

    }
  } finally {
    if (apiError.value) {
      submitting.value = false
      step.value = "idle"
    }
  }
}
</script>
