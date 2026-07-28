<template>
  <div>
    <div class="mb-4">
      <RouterLink to="/register" class="text-sm text-red-600 hover:text-red-700 underline">
        &larr; Volver al Registro
      </RouterLink>
    </div>

    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Registrar Nombre ENS</h1>

    <div v-if="!account" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Conectá tu wallet para registrar un nombre ENS.
    </div>

    <div v-else-if="role === 'admin'" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      La cuenta administradora no puede registrar nombres de usuario.
    </div>

    <div v-else-if="alreadyRegistered" class="space-y-4">
      <div class="px-4 py-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">
        Ya tenés un nombre ENS registrado: <strong>{{ ensName }}</strong>
      </div>
      <RouterLink to="/register" class="text-red-600 hover:text-red-700 text-sm underline">
        Continuar con el registro como creador &rarr;
      </RouterLink>
    </div>

    <div v-else class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
      <p class="text-sm text-gray-600">
        Registrá un nombre en el dominio <code class="bg-gray-100 px-1 rounded">usuarios.cfp</code> asociado a tu cuenta.
        Este paso es <strong>obligatorio</strong> antes de poder registrarte como creador.
      </p>

      <div v-if="registerError" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
        {{ registerError }}
      </div>
      <div v-if="registerSuccess" class="px-4 py-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">
        Nombre registrado correctamente. Redirigiendo…
      </div>

      <div v-if="step === 'idle'">
        <label class="block text-sm font-medium text-gray-700 mb-1">Nombre deseado</label>
        <div class="flex gap-2">
          <input :value="ensName" @input="ensName = $event.target.value.toLowerCase()" type="text" placeholder="mi nombre" :disabled="!!userEnsTemporal"
            class="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500 disabled:bg-gray-100 disabled:text-gray-500" />
          <span class="flex items-center px-3 py-2 bg-gray-100 border border-gray-300 rounded-lg text-sm text-gray-500">
            .usuarios.cfp
          </span>
        </div>
        <p v-if="ensName && hasSpaces" class="text-xs text-red-500 mt-1">
          El nombre no puede contener espacios.
        </p>
        <p v-else-if="ensName && !nameAvailable" class="text-xs text-red-500 mt-1">
          Ese nombre ya está registrado. Elegí otro.
        </p>
        <p v-else-if="ensName && nameAvailable" class="text-xs text-green-600 mt-1">
          Nombre disponible.
        </p>
      </div>

      <div v-if="step === 'registering'" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
        {{ ens.txStep || 'Iniciando...' }}<br>
        <span class="text-xs">Aceptá la transacción en MetaMask.</span>
      </div>

      <button v-if="step === 'idle'" @click="handleRegister"
        :disabled="!ensName.trim() || !nameAvailable || hasSpaces || ensLoading"
        class="px-6 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
        {{ ensLoading ? 'Registrando…' : 'Registrar Nombre' }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, computed } from "vue"
import { useRouter } from "vue-router"
import { storeToRefs } from "pinia"
import { useBlockchainStore } from "../stores/blockchain"
import { useContractStore } from "../stores/contract"
import { useRoleStore } from "../stores/role"
import { useEnsStore } from "../stores/ens"

const blockchain = useBlockchainStore()
const contract = useContractStore()
const { account } = storeToRefs(blockchain)
const { role } = storeToRefs(useRoleStore())
const ens = useEnsStore()

const router = useRouter()

const ensName = ref("")
const nameAvailable = ref(false)
const checkingName = ref(false)
const hasSpaces = ref(false)
const step = ref("idle")
const registerError = ref(null)
const registerSuccess = ref(false)
const alreadyRegistered = ref(false)
const userEnsTemporal = ref(null)

const ensLoading = computed(() => ens.loading)

watch(account, async () => {
  if (!account.value) {
    alreadyRegistered.value = false
    userEnsTemporal.value = null
    return
  }
  await ens.fetchConfig()
  const name = await ens.reverseResolve(account.value)
  if (name && name.endsWith(".usuarios.cfp")) {
    alreadyRegistered.value = true
  }
  userEnsTemporal.value = await ens.fetchUserEnsTemporal()
  if (userEnsTemporal.value) {
    ensName.value = userEnsTemporal.value.name
  }
}, { immediate: true })

watch(ensName, async (val) => {
  hasSpaces.value = /\s/.test(val)
  if (!val || val.length < 2 || hasSpaces.value) {
    nameAvailable.value = false
    return
  }
  if (userEnsTemporal.value && val === userEnsTemporal.value.name) {
    nameAvailable.value = true
    return
  }
  checkingName.value = true
  try {
    const available = await ens.checkNameAvailable(val, "usuarios.cfp")
    nameAvailable.value = available || (userEnsTemporal.value && userEnsTemporal.value.name === val)
  } catch {
    nameAvailable.value = !!(userEnsTemporal.value && userEnsTemporal.value.name === val)
  } finally {
    checkingName.value = false
  }
})

async function handleRegister() {
  if (!ensName.value.trim() || !nameAvailable.value || hasSpaces.value) return

  registerError.value = null
  registerSuccess.value = false

  try {
    step.value = "registering"
    const opts = userEnsTemporal.value && userEnsTemporal.value.name === ensName.value.trim()
      ? { startStep: userEnsTemporal.value.step + 1 }
      : {}
    await ens.registerUserENS(ensName.value.trim(), opts)

    registerSuccess.value = true
    alreadyRegistered.value = true

    setTimeout(() => {
      window.location.reload()
    }, 1500)
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      registerError.value = "Transacción rechazada en MetaMask"
    } else if (err.reason) {
      registerError.value = err.reason
    } else if (err.response) {
      registerError.value = err.response.data.message || "Error en la API"
    } else {
      registerError.value = err.message || "Error inesperado"
    }
    step.value = "idle"
  }
}
</script>
