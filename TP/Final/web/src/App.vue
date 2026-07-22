<template>
  <div class="min-h-screen flex flex-col">
    <Header />
    <main class="flex-1 max-w-7xl mx-auto px-4 py-8 w-full">
      <div v-if="blockchain.account && !blockchain.isCorrectChain"
        class="mb-4 px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg flex items-center justify-between">
        <span>Estás en la red incorrecta. Conectate a Hardhat Local (chainId 31337).</span>
        <button @click="blockchain.switchToHardhat()"
          class="ml-4 px-3 py-1 bg-yellow-600 text-white text-xs rounded hover:bg-yellow-700 transition-colors">
          Cambiar red
        </button>
      </div>
      <div v-if="error" class="mb-4 px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
        {{ errorMessage }}
      </div>
      <RouterView />
    </main>

    <footer class="bg-white border-t border-gray-200 py-4 text-center text-sm text-gray-500">
      &copy; 2026 CFP Platform
    </footer>
  </div>
</template>

<script setup>
import { ref, onMounted } from "vue"
import { RouterView } from "vue-router"
import Header from "./components/Header.vue"
import { useBlockchainStore } from "./stores/blockchain"
import { useContractStore } from "./stores/contract"
import { useRoleStore } from "./stores/role"

const blockchain = useBlockchainStore()
const contract = useContractStore()

const error = ref(false)
const errorMessage = ref("")

onMounted(async () => {
  await contract.fetchConfig()
  await blockchain.init()
})
</script>
