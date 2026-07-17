<template>
  <div class="text-center py-12">
    <h1 class="text-4xl font-title font-bold text-gray-900 mb-4">
      Bienvenido a CFP Platform
    </h1>
    <p class="text-lg text-gray-600 max-w-2xl mx-auto">
      Sistema de gestión de llamados a presentación de propuestas.
      Explorá llamados abiertos, creadores registrados y más.
    </p>
    <div class="mt-8 flex justify-center gap-4">
      <router-link
        to="/creators"
        class="px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
      >
        Ver Creadores
      </router-link>
      <router-link
        to="/calls"
        class="px-6 py-3 bg-white text-red-600 border border-red-600 rounded-lg hover:bg-red-50 transition-colors"
      >
        Ver Llamados
      </router-link>
    </div>
  </div>
</template>
