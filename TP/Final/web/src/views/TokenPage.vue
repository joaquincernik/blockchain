<template>
  <div>
    <h1 class="text-2xl font-title font-bold text-gray-900 mb-6">Tokens CFPT</h1>

    <div v-if="!account" class="px-4 py-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg">
      Conectá tu wallet para comprar o redimir tokens.
    </div>

    <div v-else-if="tokenStore.price === null" class="text-gray-500">Cargando información del token…</div>

    <template v-else>
      <div class="bg-white border border-gray-200 rounded-lg p-6 max-w-lg mb-6 space-y-2">
        <h2 class="text-lg font-title font-semibold text-gray-900">Información del Token</h2>
        <div class="text-sm text-gray-600">
          Precio: <span class="font-medium text-gray-800">{{ formatEth(tokenStore.price) }} ETH por token</span>
        </div>
        <div class="text-sm text-gray-600">
          Tu saldo: <span class="font-medium text-gray-800">{{ formatTokens(tokenStore.balance) }} CFPT</span>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div class="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
          <h2 class="text-lg font-title font-semibold text-gray-900">Comprar Tokens</h2>
          <p class="text-xs text-gray-500">Enviá ETH y recibí tokens al precio fijo.</p>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Monto en ETH</label>
            <input v-model="buyEth" type="number" step="0.01" min="0" placeholder="0.1"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
          </div>
          <div v-if="buyEth && tokenStore.price" class="text-xs text-gray-500">
            Recibirás ~{{ estimatedBuyTokens }} tokens
          </div>
          <div v-if="buyError" class="px-3 py-2 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
            {{ buyError }}
          </div>
          <button @click="handleBuy"
            :disabled="tokenStore.buyLoading || !buyEth || Number(buyEth) <= 0"
            class="w-full px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors">
            {{ tokenStore.buyLoading ? 'Procesando…' : 'Comprar' }}
          </button>
        </div>

        <div class="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
          <h2 class="text-lg font-title font-semibold text-gray-900">Redimir Tokens</h2>
          <p class="text-xs text-gray-500">Quemá tokens y recibí ETH de vuelta.</p>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Cantidad de tokens</label>
            <input v-model="redeemTokens" type="number" step="1" min="0" placeholder="10"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500" />
          </div>
          <div v-if="redeemTokens && tokenStore.price" class="text-xs text-gray-500">
            Recibirás ~{{ estimatedRedeemEth }} ETH
          </div>
          <div v-if="redeemError" class="px-3 py-2 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
            {{ redeemError }}
          </div>
          <button @click="handleRedeem"
            :disabled="tokenStore.redeemLoading || !redeemTokens || Number(redeemTokens) <= 0"
            class="w-full px-4 py-2 bg-gray-800 text-white text-sm rounded-lg hover:bg-gray-900 disabled:opacity-50 transition-colors">
            {{ tokenStore.redeemLoading ? 'Procesando…' : 'Redimir' }}
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from "vue"
import { ethers } from "ethers"
import { storeToRefs } from "pinia"
import { useBlockchainStore } from "../stores/blockchain"
import { useTokenStore } from "../stores/token"

const blockchain = useBlockchainStore()
const { account } = storeToRefs(blockchain)
const tokenStore = useTokenStore()

const buyEth = ref("")
const redeemTokens = ref("")
const buyError = ref(null)
const redeemError = ref(null)

const estimatedBuyTokens = computed(() => {
  if (!buyEth.value || !tokenStore.price) return "0"
  const ethWei = ethers.parseEther(String(buyEth.value))
  const tokens = ethWei * ethers.parseEther("1") / tokenStore.price
  return ethers.formatEther(tokens)
})

const estimatedRedeemEth = computed(() => {
  if (!redeemTokens.value || !tokenStore.price) return "0"
  const tokensWei = ethers.parseEther(String(redeemTokens.value))
  const eth = tokensWei * tokenStore.price / ethers.parseEther("1")
  return ethers.formatEther(eth)
})

function formatEth(wei) {
  if (wei === null || wei === undefined) return "0"
  return ethers.formatEther(wei)
}

function formatTokens(wei) {
  if (wei === null || wei === undefined) return "0"
  return ethers.formatEther(wei)
}

async function handleBuy() {
  buyError.value = null
  try {
    const ethWei = ethers.parseEther(String(buyEth.value))
    await tokenStore.buy(ethWei)
    buyEth.value = ""
  } catch (err) {
    buyError.value = err.reason || err.message || "Error al comprar"
  }
}

async function handleRedeem() {
  redeemError.value = null
  try {
    const tokensWei = ethers.parseEther(String(redeemTokens.value))
    await tokenStore.redeem(tokensWei)
    redeemTokens.value = ""
  } catch (err) {
    redeemError.value = err.reason || err.message || "Error al redimir"
  }
}

onMounted(async () => {
  if (account.value) {
    await tokenStore.fetchPrice()
    await tokenStore.fetchBalance()
  }
})

watch(account, async (val) => {
  if (val) {
    await tokenStore.fetchPrice()
    await tokenStore.fetchBalance()
  }
})
</script>
