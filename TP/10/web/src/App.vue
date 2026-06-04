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
      <RouterView v-slot="{ Component }">
        <component :is="Component" :ethers="ethers" :role="role" :account="account" :signer="signer" :apiUrl="apiUrl"
          :hardhatUrl="hardhatUrl" :factoryABI="factoryABI" :factoryAddress="factoryAddress" />
      </RouterView>
    </main>

    <footer class="bg-white border-t border-gray-200 py-4 text-center text-sm text-gray-500">
      &copy; 2026 CFP Platform
    </footer>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, markRaw } from "vue"
import { RouterView, RouterLink } from "vue-router"
import { BrowserProvider, getAddress } from "ethers"
import axios from "axios"
import WalletStatus from "./components/WalletStatus.vue"
import Header from "./components/Header.vue"

const props = defineProps(["apiUrl", "hardhatUrl"])

const ethers = window.ethereum ? markRaw(new BrowserProvider(window.ethereum)) : null;
const account = ref(null)
const signer = ref(null)
const error = ref(false)
const errorMessage = ref("")
const warning = ref(false)
const warningMessage = ref("")
const adminAddress = ref(null)
const ownerAddress = ref(null)
const factoryABI = ref(null)
const factoryAddress = ref(null)

const role = computed(() => {
  if (!account.value) return null
  const addr = account.value.toLowerCase()
  if (adminAddress.value && addr === adminAddress.value.toLowerCase()) return "admin"
  if (ownerAddress.value && addr === ownerAddress.value.toLowerCase()) return "owner"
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

  //vemos tema fondos
  try {
    const balance = await ethers.getBalance(account.value)
    if (balance === 0n) {
      await axios.get(`${props.apiUrl}/fonder/${account.value}`)
    }
  } catch (err) {
    console.error("Error al cargar fondos :", err)
  }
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

///en lugar de llamar en cada vista a la api para saber estos datos comunes, prefiero hacerlo al nacer la pagina
onMounted(async () => {
  const requests = [
    axios.get(`${props.apiUrl}/contract-owner`).then(r => { ownerAddress.value = r.data.address }).catch(() => { }),
    axios.get(`${props.apiUrl}/admin/address`).then(r => { adminAddress.value = r.data.address }).catch(() => { }),
    axios.get(`${props.apiUrl}/contract-abi`).then(r => { factoryABI.value = r.data.factoryABI }).catch(() => { }),
    axios.get(`${props.apiUrl}/contract-address`).then(r => { factoryAddress.value = r.data.address }).catch(() => { }),
  ]
  await Promise.all(requests)

  if (ethers) {
    const accounts = await window.ethereum.request({ method: "eth_accounts" })
    if (accounts.length > 0) {
      await accountsChanged(accounts)
      window.ethereum.on("accountsChanged", accountsChanged)
    }
    window.ethereum.on("chainChanged", () => {
      location.reload()
    })
  }
});
</script>
