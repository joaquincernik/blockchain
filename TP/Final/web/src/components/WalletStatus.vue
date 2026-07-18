<template>
  <div class="flex items-center gap-3">
    <div v-if="!hasMetaMask" class="text-xs text-gray-500">
      <a href="https://metamask.io" target="_blank" rel="noopener noreferrer"
        class="text-red-600 hover:text-red-700 underline">
        Instalar MetaMask
      </a>
    </div>

    <div v-else-if="!blockchain.account">
      <button @click="blockchain.connect()"
        class="px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors">
        Conectar Wallet
      </button>
    </div>

    <template v-else>
      <div class="flex items-center gap-2">
        <span class="w-2 h-2 rounded-full bg-green-500" />
        <span class="text-xs font-mono text-gray-700 max-w-[120px] truncate">{{ displayName }}</span>
        <span
          v-if="role === 'admin'"
          class="px-2 py-0.5 text-xs font-medium bg-red-100 text-red-700 rounded"
        >
          Admin
        </span>
        <span
          v-else-if="role === 'owner'"
          class="px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-700 rounded"
        >
          Owner
        </span>
        <span
          v-else
          class="px-2 py-0.5 text-xs font-medium bg-gray-100 text-gray-500 rounded"
        >
          Cuenta externa
        </span>
        <button @click="blockchain.disconnect()" class="text-xs text-gray-400 hover:text-gray-600 transition-colors"
          title="Desconectar">
          &#x2715;
        </button>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue"
import { storeToRefs } from "pinia"
import { useBlockchainStore } from "../stores/blockchain"
import { useRoleStore } from "../stores/role"
import { useEnsDisplay } from "../composables/useEnsDisplay"

const blockchain = useBlockchainStore()
const { role } = storeToRefs(useRoleStore())
const { ensNameFor } = useEnsDisplay()

const hasMetaMask = computed(() => typeof window !== "undefined")
const truncatedAddress = computed(() => {
  if (!blockchain.account) return ""
  return `${blockchain.account.slice(0, 6)}...${blockchain.account.slice(-4)}`
})

const displayName = ref("")
watch(() => blockchain.account, async (account) => {
  if (!account) { displayName.value = ""; return }
  const name = await ensNameFor(account)
  displayName.value = name || truncatedAddress.value
}, { immediate: true })
</script>
