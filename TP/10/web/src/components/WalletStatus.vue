<template>
  <div class="flex items-center gap-3">
    <div v-if="!hasMetaMask" class="text-xs text-gray-500">
      <a href="https://metamask.io" target="_blank" rel="noopener noreferrer"
        class="text-red-600 hover:text-red-700 underline">
        Instalar MetaMask
      </a>
    </div>

    <div v-else-if="!account">
      <button @click="$emit('connect')"
        class="px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700 transition-colors">
        Conectar Wallet
      </button>
    </div>

    <template v-else>
      <div class="flex items-center gap-2">
        <span class="w-2 h-2 rounded-full bg-green-500" />
        <span class="text-sm font-mono text-gray-700">{{ truncatedAddress }}</span>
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
        <button @click="$emit('disconnect')" class="text-xs text-gray-400 hover:text-gray-600 transition-colors"
          title="Desconectar">
          ✕
        </button>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed } from "vue"

const props = defineProps({
  ethers: Object,
  account: String,
  role: String,
})

defineEmits(["connect", "disconnect"])

const hasMetaMask = computed(() => typeof window !== "undefined")
const truncatedAddress = computed(() => {
  if (!props.account) return ""
  return `${props.account.slice(0, 6)}...${props.account.slice(-4)}`
})
</script>
