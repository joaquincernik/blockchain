<template>
  <span
    v-if="status === 'authorized'"
    class="px-2 py-0.5 text-xs font-medium bg-green-100 text-green-700 rounded"
  >
    Autorizado
  </span>
  <span
    v-else-if="status === 'registered'"
    class="px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-700 rounded"
  >
    Registrado
  </span>
  <span
    v-else
    class="px-2 py-0.5 text-xs font-medium bg-yellow-100 text-yellow-700 rounded"
  >
    Pendiente
  </span>
</template>

<script setup>
defineProps({ status: { type: String, default: "pending" } })
</script>
