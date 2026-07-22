<template>
  <div class="max-w-5xl mx-auto px-4 py-16">
    <div class="text-center mb-14">
      <h1 class="text-5xl font-title font-bold text-gray-900 tracking-tight">
        Blockchain 2026
      </h1>
      <p class="mt-3 text-gray-500 text-lg max-w-xl mx-auto">
        Plataforma de gestión de llamados a presentación de propuestas con garantía on-chain.
      </p>
    </div>

    <section class="mb-12">
      <h2 class="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4">
        Vista pública
      </h2>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <RouterLink
          to="/calls"
          class="group block bg-white border border-gray-200 rounded-xl p-6 hover:border-red-300 hover:shadow-lg transition-all duration-200"
        >
          <div class="w-9 h-9 rounded-lg bg-red-50 flex items-center justify-center mb-3 group-hover:bg-red-100 transition-colors">
            <span class="text-red-600 text-lg">📋</span>
          </div>
          <h3 class="font-semibold text-gray-900 mb-1">Llamados</h3>
          <p class="text-sm text-gray-500 leading-relaxed">
            Explorá llamados abiertos y presentá propuestas con o sin garantía.
          </p>
        </RouterLink>

        <RouterLink
          to="/creators"
          class="group block bg-white border border-gray-200 rounded-xl p-6 hover:border-red-300 hover:shadow-lg transition-all duration-200"
        >
          <div class="w-9 h-9 rounded-lg bg-red-50 flex items-center justify-center mb-3 group-hover:bg-red-100 transition-colors">
            <span class="text-red-600 text-lg">👥</span>
          </div>
          <h3 class="font-semibold text-gray-900 mb-1">Creadores</h3>
          <p class="text-sm text-gray-500 leading-relaxed">
            Conocé a los creadores registrados en la plataforma.
          </p>
        </RouterLink>

        <RouterLink
          to="/verify"
          class="group block bg-white border border-gray-200 rounded-xl p-6 hover:border-red-300 hover:shadow-lg transition-all duration-200"
        >
          <div class="w-9 h-9 rounded-lg bg-red-50 flex items-center justify-center mb-3 group-hover:bg-red-100 transition-colors">
            <span class="text-red-600 text-lg">🔍</span>
          </div>
          <h3 class="font-semibold text-gray-900 mb-1">Verificar recibo</h3>
          <p class="text-sm text-gray-500 leading-relaxed">
            Validá la autenticidad y trazabilidad de una propuesta.
          </p>
        </RouterLink>
      </div>
    </section>

    <section>
      <h2 class="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4">
        Gestión de usuario
      </h2>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <RouterLink
          to="/dashboard"
          class="group block bg-white border border-gray-200 rounded-xl p-6 hover:border-red-300 hover:shadow-lg transition-all duration-200"
        >
          <div class="w-9 h-9 rounded-lg bg-red-50 flex items-center justify-center mb-3 group-hover:bg-red-100 transition-colors">
            <span class="text-red-600 text-lg">📊</span>
          </div>
          <h3 class="font-semibold text-gray-900 mb-1">Dashboard de creador</h3>
          <p class="text-sm text-gray-500 leading-relaxed">
            Gestioná tus llamados, propuestas y finalizaciones.
          </p>
        </RouterLink>

        <RouterLink
          to="/tokens"
          class="group block bg-white border border-gray-200 rounded-xl p-6 hover:border-red-300 hover:shadow-lg transition-all duration-200"
        >
          <div class="w-9 h-9 rounded-lg bg-red-50 flex items-center justify-center mb-3 group-hover:bg-red-100 transition-colors">
            <span class="text-red-600 text-lg">🪙</span>
          </div>
          <h3 class="font-semibold text-gray-900 mb-1">Tokens</h3>
          <p class="text-sm text-gray-500 leading-relaxed">
            Comprá y redimí tokens CFPT para garantías.
          </p>
        </RouterLink>

        <RouterLink
          to="/register-ens"
          class="group block bg-white border border-gray-200 rounded-xl p-6 hover:border-red-300 hover:shadow-lg transition-all duration-200"
        >
          <div class="w-9 h-9 rounded-lg bg-red-50 flex items-center justify-center mb-3 group-hover:bg-red-100 transition-colors">
            <span class="text-red-600 text-lg">🏷️</span>
          </div>
          <h3 class="font-semibold text-gray-900 mb-1">ENS</h3>
          <p class="text-sm text-gray-500 leading-relaxed">
            Registrá tu nombre de usuario en la blockchain.
          </p>
        </RouterLink>
      </div>
    </section>
  </div>
</template>

<script setup>
import { RouterLink } from "vue-router"
</script>
