<template>
  <div>
    <div class="mb-4">
      <RouterLink to="/register" class="text-sm text-red-600 hover:text-red-700 underline">
        &larr; Volver al Registro
      </RouterLink>
    </div>

    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Panel ENS</h1>

    <div v-if="!account" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Conectá tu wallet para acceder al panel ENS.
    </div>

    <div v-else-if="role === 'admin'" class="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
      La cuenta administradora no puede registrar nombres de usuario.
    </div>

    <!-- ─── Dashboard when registered ─── -->
    <div v-else-if="alreadyRegistered" class="space-y-6">

      <!-- Identity -->
      <div class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-3">
        <h2 class="text-sm font-semibold text-gray-700 uppercase tracking-wide">Identidad</h2>
        <div class="space-y-2 text-sm">
          <div class="flex items-center gap-2">
            <span class="text-gray-500 w-20">Nombre:</span>
            <span class="font-semibold text-gray-900">{{ ensName }}</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-gray-500 w-20">Address:</span>
            <span class="font-mono text-xs text-gray-700 break-all">{{ account }}</span>
            <button @click="copyAddress"
              class="text-xs text-gray-400 hover:text-gray-600 underline shrink-0">
              {{ copied ? 'Copiado' : 'Copiar' }}
            </button>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-gray-500 w-20">Dominio:</span>
            <span class="text-gray-700">usuarios.cfp</span>
          </div>
          <div v-if="originalTextValues.email" class="flex items-center gap-2">
            <span class="text-gray-500 w-20">Email:</span>
            <span class="text-gray-700 break-all">{{ originalTextValues.email }}</span>
          </div>
          <div v-if="originalTextValues.url" class="flex items-center gap-2">
            <span class="text-gray-500 w-20">URL:</span>
            <span class="text-gray-700 break-all">{{ originalTextValues.url }}</span>
          </div>
          <div v-if="originalTextValues.avatar" class="flex items-center gap-3 pt-2">
            <img :src="originalTextValues.avatar" alt="Avatar"
              class="w-12 h-12 rounded-full object-cover border border-gray-200" />
            <span class="text-gray-500 text-xs">avatar</span>
          </div>
        </div>
      </div>

      <!-- EIP-165 Interface Support -->
      <div class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-3">
        <h2 class="text-sm font-semibold text-gray-700 uppercase tracking-wide">Interfaces del Resolver</h2>
        <p class="text-xs text-gray-500">EIP-165: detección de interfaces soportadas por el resolutor.</p>
        <div class="space-y-1 text-sm">
          <div class="flex items-center gap-2">
            <span :class="interfaces.addr ? 'text-green-600' : 'text-red-400'">
              {{ interfaces.addr ? '✓' : '✗' }}
            </span>
            <span class="text-gray-700">IAddrResolver</span>
            <span class="text-gray-400 font-mono text-xs">0xeec17cde</span>
          </div>
          <div class="flex items-center gap-2">
            <span :class="interfaces.text ? 'text-green-600' : 'text-red-400'">
              {{ interfaces.text ? '✓' : '✗' }}
            </span>
            <span class="text-gray-700">ITextResolver</span>
            <span class="text-gray-400 font-mono text-xs">0x4920eeb0</span>
          </div>
          <div class="flex items-center gap-2">
            <span :class="interfaces.name ? 'text-green-600' : 'text-red-400'">
              {{ interfaces.name ? '✓' : '✗' }}
            </span>
            <span class="text-gray-700">INameResolver</span>
            <span class="text-gray-400 font-mono text-xs">0x1e281622</span>
          </div>
        </div>
      </div>

      <!-- Text Records -->
      <div v-if="interfaces.text" class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg space-y-4">
        <h2 class="text-sm font-semibold text-gray-700 uppercase tracking-wide">Registros de texto</h2>
        <p class="text-xs text-gray-500">Información asociada a tu nombre ENS (EIP-634).</p>

        <div v-if="textError" class="px-3 py-2 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
          {{ textError }}
        </div>
        <div v-if="textSuccess" class="px-3 py-2 bg-green-50 border border-green-200 text-green-700 text-xs rounded-lg">
          {{ textSuccess }}
        </div>

        <!-- Email -->
        <div class="space-y-1">
          <label class="block text-xs font-medium text-gray-600">Email</label>
          <div class="flex gap-2">
            <input v-model="textFields.email" type="email" placeholder="tu@email.com"
              class="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
            <button @click="saveTextRecord('email', textFields.email)"
              :disabled="savingField === 'email' || !textFields.email.trim() || textFields.email.trim() === originalTextValues.email"
              class="px-3 py-1.5 bg-red-600 text-white text-xs rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors">
              {{ savingField === 'email' ? 'Guardando…' : 'Guardar' }}
            </button>
          </div>
        </div>

        <!-- URL -->
        <div class="space-y-1">
          <label class="block text-xs font-medium text-gray-600">URL</label>
          <div class="flex gap-2">
            <input v-model="textFields.url" type="url" placeholder="https://..."
              class="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
            <button @click="saveTextRecord('url', textFields.url)"
              :disabled="savingField === 'url' || !textFields.url.trim() || textFields.url.trim() === originalTextValues.url"
              class="px-3 py-1.5 bg-red-600 text-white text-xs rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors">
              {{ savingField === 'url' ? 'Guardando…' : 'Guardar' }}
            </button>
          </div>
        </div>

        <!-- Avatar -->
        <div class="space-y-1">
          <label class="block text-xs font-medium text-gray-600">Avatar</label>
          <div class="flex gap-2">
            <input v-model="textFields.avatar" type="url" placeholder="https://example.com/avatar.png"
              class="flex-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
            <button @click="saveTextRecord('avatar', textFields.avatar)"
              :disabled="savingField === 'avatar' || !textFields.avatar.trim() || textFields.avatar.trim() === originalTextValues.avatar"
              class="px-3 py-1.5 bg-red-600 text-white text-xs rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors">
              {{ savingField === 'avatar' ? 'Guardando…' : 'Guardar' }}
            </button>
          </div>
        </div>
      </div>

      <!-- Action -->
      <div class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg">
        <RouterLink v-if="!isCreatorAuthorized" to="/register"
          class="inline-flex items-center gap-1 px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors">
          Continuar con el registro como creador
          <span>&rarr;</span>
        </RouterLink>
        <div v-else class="text-sm text-gray-600">
          Ya estás registrado como creador.
          <RouterLink to="/my-calls" class="text-red-600 underline ml-1">Ir a mis llamados &rarr;</RouterLink>
        </div>
      </div>
    </div>

    <!-- ─── Registration form ─── -->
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
import axios from "axios"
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
const isCreatorAuthorized = ref(false)
const userEnsTemporal = ref(null)

const interfaces = ref({ addr: false, text: false, name: false })
const textFields = ref({ email: "", url: "", avatar: "" })
const originalTextValues = ref({ email: "", url: "", avatar: "" })
const savingField = ref(null)
const textError = ref(null)
const textSuccess = ref(null)
const copied = ref(false)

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
    isCreatorAuthorized.value = false
    ensName.value = name
    await loadDashboard(name)
    try {
      const { data } = await axios.get(`${contract.apiUrl}/authorized/${account.value}`)
      isCreatorAuthorized.value = data.authorized
    } catch {
      isCreatorAuthorized.value = false
    }
  } else {
    alreadyRegistered.value = false
    userEnsTemporal.value = await ens.fetchUserEnsTemporal()
    if (userEnsTemporal.value) {
      ensName.value = userEnsTemporal.value.name
    }
  }
}, { immediate: true })

async function loadDashboard(name) {
  interfaces.value = await ens.checkResolverSupportsInterface(name)
  if (interfaces.value.text) {
    const [email, url, avatar] = await Promise.all([
      ens.getTextRecord(name, "email"),
      ens.getTextRecord(name, "url"),
      ens.getTextRecord(name, "avatar"),
    ])
    textFields.value = { email, url, avatar }
    originalTextValues.value = { email, url, avatar }
  }
}

watch(ensName, async (val) => {
  if (alreadyRegistered.value) return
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

async function saveTextRecord(key, value) {
  textError.value = null
  textSuccess.value = null
  savingField.value = key
  try {
    await ens.setTextRecord(ensName.value, key, value.trim())
    textSuccess.value = `Registro "${key}" guardado correctamente.`
    setTimeout(() => { textSuccess.value = null }, 3000)
  } catch (err) {
    if (err.code === "ACTION_REJECTED" || err.code === 4001) {
      textError.value = "Transacción rechazada en MetaMask"
    } else {
      textError.value = err.message || "Error al guardar registro"
    }
  } finally {
    savingField.value = null
  }
}

function copyAddress() {
  navigator.clipboard.writeText(account.value)
  copied.value = true
  setTimeout(() => { copied.value = false }, 2000)
}
</script>
