<template>
  <div class="min-h-screen flex flex-col">
    <Header :account="account" :role="role" :ethers="ethers" :signer="signer" :enableEthereum="enableEthereum"
      :disconnect="disconnect" />
    <main class="flex-1 max-w-7xl mx-auto px-4 py-8 w-full">
      <div v-if="warning"
        class="mb-4 px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
        {{ warningMessage }}
      </div>
      <div v-if="error" class="mb-4 px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
        {{ errorMessage }}
      </div>
      <RouterView v-slot="{ Component }"> <!-- aca mostramos las views y le inyectamos las variables que quiera-->
        <component :is="Component" :ethers="ethers" :account="account" :signer="signer" :apiUrl="apiUrl" :hardhatUrl="hardhatUrl" />
      </RouterView>
    </main>

    <footer class="bg-white border-t border-gray-200 py-4 text-center text-sm text-gray-500">
      &copy; 2026 CFP Platform
    </footer>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from "vue"
import { RouterView, RouterLink } from "vue-router"
import { BrowserProvider, getAddress } from "ethers"
import WalletStatus from "./components/WalletStatus.vue"
import Header from "./components/Header.vue"

const props = defineProps(["apiUrl", "hardhatUrl"])

//const adminAddress = (import.meta.env.VITE_CFP_ADMIN_ADDRESS || "").toLowerCase()
//const ownerAddress = (import.meta.env.VITE_CFP_OWNER_ADDRESS || "").toLowerCase()

const ethers = window.ethereum ? new BrowserProvider(window.ethereum) : null
const account = ref(null)
const signer = ref(null)
const error = ref(false)
const errorMessage = ref("")
const warning = ref(false)
const warningMessage = ref("")

const role = computed(() => {
  if (!account.value) return null
  const addr = account.value.toLowerCase()
 /* if (addr === adminAddress) return "admin"
  if (addr === ownerAddress) return "owner"*/
  return "external"
})

async function enableEthereum() {
  try {
    const accounts = await window.ethereum.request({ method: "eth_requestAccounts" })
    await accountsChanged(accounts)
    window.ethereum.on("accountsChanged", accountsChanged)
  } catch (err) {
    if (err.code === 4001) {
      showError("El usuario denegó la conexión de MetaMask")
    } else {
      showError("Error al conectar MetaMask")
      console.error(err)
    }
  }
}

async function accountsChanged(accounts) {
  if (!accounts || accounts.length === 0) {
    account.value = null
    signer.value = null
    return
  }
  account.value = getAddress(accounts[0])
  signer.value = await ethers.getSigner(accounts[0])
}

function disconnect() {
  account.value = null
  signer.value = null
}

function showError(msg) {
  error.value = true
  errorMessage.value = msg
}

function showWarning(msg) {
  warning.value = true
  warningMessage.value = msg
}

onMounted(async () => {
  if (ethers) {
    const accounts = await window.ethereum.request({ method: "eth_accounts" }) //aca reviso el historial de su ya estaba conectado antes
    if (accounts.length > 0) {
      await accountsChanged(accounts)
      window.ethereum.on("accountsChanged", accountsChanged) // aca dejo vigilante activado que activa ewto si el usuario cambia de cuenta
    }
    window.ethereum.on("chainChanged", () => {
      location.reload()
    })
  }
});
</script>
