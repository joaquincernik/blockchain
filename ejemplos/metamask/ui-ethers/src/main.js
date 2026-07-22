import { createApp } from 'vue'
import App from './App.vue'
import vuetify from './plugins/vuetify'
import buildInfo from "../../contracts/deployments/Stamper.json"

const abi = buildInfo.abi
const networks = buildInfo.networks
const apiUrl = "http://127.0.0.1:5000"

createApp(App, { abi, networks, apiUrl }).use(vuetify).mount('#app')
