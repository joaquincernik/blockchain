<template>
    <header class="bg-white shadow-sm border-b border-gray-200">
        <div class="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
            <RouterLink to="/" class="text-xl font-bold text-red-600">
                Blockhain 2026
            </RouterLink>
            <div class="flex items-center gap-6">
                <nav class="space-x-4 text-sm">
                    <RouterLink to="/" class="text-gray-600 hover:text-red-600 transition-colors">
                        Inicio
                    </RouterLink>
                    <RouterLink to="/creators" class="text-gray-600 hover:text-red-600 transition-colors">
                        Creadores
                    </RouterLink>
                    <RouterLink to="/calls" class="text-gray-600 hover:text-red-600 transition-colors">
                        Llamados
                    </RouterLink>
                    <RouterLink to="/verify" class="text-gray-600 hover:text-red-600 transition-colors">
                        Verificar recibo
                    </RouterLink>
                    <RouterLink v-if="blockchain.account && role !== 'admin' && !registration.isRegistered" to="/register" class="text-gray-600 hover:text-red-600 transition-colors">
                        Registrarse
                    </RouterLink>
                    <RouterLink v-if="blockchain.account && role !== 'admin'" to="/dashboard" class="text-gray-600 hover:text-red-600 transition-colors">
                        Dashboard
                    </RouterLink>
                    <RouterLink v-if="role === 'admin'" to="/admin" class="text-gray-600 hover:text-red-600 transition-colors">
                        Admin
                    </RouterLink>
                </nav>
                <WalletStatus />
            </div>
        </div>
    </header>
</template>
<script setup>
import { watch } from "vue"
import { RouterLink } from "vue-router"
import WalletStatus from './WalletStatus.vue'
import { storeToRefs } from "pinia"
import { useBlockchainStore } from "../stores/blockchain"
import { useRoleStore } from "../stores/role"
import { useRegistrationStore } from "../stores/registration"

const blockchain = useBlockchainStore()
const { role } = storeToRefs(useRoleStore())
const registration = useRegistrationStore()
</script>
