<template>
  <v-app>
    <v-app-bar color="primary">
      <v-app-bar-title>
        {{ ethers ? "Ejemplo de sello de tiempo con Metamask" : "Ejemplo de sello de tiempo" }}
      </v-app-bar-title>
      <template v-slot:append>
        <v-btn v-if="ethers && !account" @click="enableEthereum">Habilitar Ethereum</v-btn>
        <img v-if="stamper" alt="Contract" class="mr-2" :src="contract_logo" style="height: 40px;" />
        <img v-if="ethers" alt="Metamask" class="mr-2" :src="metamask_logo" :style="[grayed, { height: '30px' }]" />
      </template>
    </v-app-bar>

    <v-main>
      <v-alert v-model="error" type="error" closable>{{ errorMessage }}</v-alert>
      <v-alert v-model="warning" type="warning" closable>{{ warningMessage }}</v-alert>
      <stamper :ethers="ethers"
        :apiUrl="apiUrl"
        :stamper="stamper"
        :account="account"
        @error="showError"
        @warning="showWarning" />
    </v-main>
  </v-app>
</template>

<script>
import axios from "axios"
import metamaskLogo from "./assets/metamask.png"
import contractLogo from "./assets/contract.png"
import { BrowserProvider, Contract, getAddress } from "ethers"
import { markRaw } from "vue"
import Stamper from "./components/Stamper.vue"

export default {
  name: "App",
  components: { Stamper },
  props: ["abi", "networks", "apiUrl"],
  data: () => ({
    metamask_logo: metamaskLogo,
    contract_logo: contractLogo,
    networkId: 0,
    apiChainId: 0,
    ethers: window.ethereum ? markRaw(new BrowserProvider(window.ethereum)) : null,
    account: null,
    signer: null,
    error: false,
    errorMessage: "Error",
    warning: false,
    warningMessage: "Advertencia",
    apiContractAddress: "",
  }),
  computed: {
    grayed() {
      return this.account ? {} : { filter: "grayscale(100%)" }
    },
    stamperAddress() {
      return this.networks?.[this.networkId]?.address
    },
    stamper() {
      if (!this.ethers) return null
      const address = this.stamperAddress
      if (address == this.apiContractAddress) {
        return markRaw(new Contract(address, this.abi, this.signer))
      }
      return null
    },
  },
  methods: {
    async enableEthereum() {
      try {
        const accounts = await window.ethereum.request({ method: "eth_requestAccounts" })
        await this.accountsChanged(accounts)
        window.ethereum.on("accountsChanged", this.accountsChanged)
        await this.promptChainSwitch()
      } catch (err) {
        if (err.code === 4001) {
          this.errorMessage = "El usuario negó la habilitación de Ethereum"
        } else {
          this.errorMessage = "Se ha producido un error al habilitar Ethereum"
          console.log(err)
        }
        this.error = true
      }
    },
    async accountsChanged(accounts) {
      if (!accounts || accounts.length === 0) {
        this.account = null
        this.signer = null
        return
      }
      this.account = getAddress(accounts[0])
      this.signer = markRaw(await this.ethers.getSigner(accounts[0]))
    },
    async updateNetwork() {
      try {
        this.networkId = await window.ethereum.request({ method: "net_version" })
      } catch {
        this.networkId = 0
      }
    },
    async promptChainSwitch() {
      if (!this.apiChainId || Number(this.networkId) === this.apiChainId) return
      try {
        await window.ethereum.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: "0x" + this.apiChainId.toString(16) }],
        })
      } catch {
        this.showWarning(
          `Por favor, cambia MetaMask a la red del contrato (Chain ID ${this.apiChainId})`
        )
      }
    },
    showError(errorMessage) {
      if (errorMessage) { this.error = true; this.errorMessage = errorMessage }
      else { this.error = false }
    },
    showWarning(warningMessage) {
      if (warningMessage) { this.warning = true; this.warningMessage = warningMessage }
      else { this.warning = false }
    },
  },
  async created() {
    if (this.ethers) {
      await this.updateNetwork()
      const accounts = await window.ethereum.request({ method: "eth_accounts" })
      if (accounts.length > 0) {
        await this.accountsChanged(accounts)
        window.ethereum.on("accountsChanged", this.accountsChanged)
      }
      window.ethereum.on("chainChanged", async () => {
        await this.updateNetwork()
        await this.promptChainSwitch()
      })
    }
    axios.get(`${this.apiUrl}/contract`)
      .then((res) => {
        this.apiContractAddress = res.data.address
        this.apiChainId = res.data.chainId
      })
      .catch((err) => {
        this.errorMessage = `Fallo al obtener la dirección del contrato de la API: ${err.message}`
        this.error = true
      })
  },
}
</script>
