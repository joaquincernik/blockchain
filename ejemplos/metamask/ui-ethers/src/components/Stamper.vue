<template>
  <v-container>
    <p class="text-subtitle-1 mb-2">Seleccione archivos para sellar o verificar</p>
    <v-file-input v-model="selected_files" @update:modelValue="handleFiles" @click="reset" id="input" multiple chips counter
      show-size></v-file-input>
    <v-table v-if="showTable">
      <thead>
        <tr>
          <th class="text-left" id="h-name">Nombre</th>
          <th class="text-left" id="h-hash">Hash</th>
          <th class="text-left" id="h-sealed">Sellado</th>
          <th class="text-left" id="h-block">Bloque</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in files" :key="item.name">
          <td>{{ item.name }}</td>
          <td>{{ item.hash }}</td>
          <td>
            <v-icon v-if="item.block > 0"
              @mouseover="displaySigner(item.signer)"
              @mouseleave="showInfo = false"
              :style="{ color: signerColor(item.signer) }">
              mdi-thumb-up</v-icon>
            <v-icon v-else-if="item.block == 0" style="color: red">mdi-thumb-down</v-icon>
          </td>
          <td v-show="item.block > 0">{{ item.block }}</td>
        </tr>
      </tbody>
    </v-table>
    <v-divider></v-divider>
    <div v-if="buttonsEnabled" style="display:flex; flex-direction:column; align-items:center; gap:16px; margin:16px 0;">
      <div style="display:flex; justify-content:center; gap:24px;">
        <v-btn color="primary" variant="elevated" @click="stamp">Sellar</v-btn>
        <v-btn color="primary" variant="elevated" @click="verify">Verificar</v-btn>
      </div>
      <div v-if="stamper && account" style="display:flex; flex-wrap:wrap; justify-content:center; gap:16px;">
        <v-btn color="primary" variant="elevated" @click="stampMyself">Sellar con mi cuenta</v-btn>
        <v-btn color="primary" variant="elevated" @click="stampEIP191">Sellar con firma EIP-191</v-btn>
        <v-btn color="primary" variant="elevated" @click="stampEIP712">Sellar con firma EIP-712</v-btn>
      </div>
    </div>
    <v-snackbar v-model="showInfo" multi-line color="primary">
      {{ info }}
    </v-snackbar>
  </v-container>
</template>

<script>
import sha256 from "js-sha256"
import axios from "axios"
import { getBytes } from "ethers"

export default {
  name: "Stamper",
  props: ["ethers", "apiUrl", "stamper", "account"],
  data: () => ({
    selected_files: [],
    files: [],
    info: "",
    showInfo: false,
  }),
  computed: {
    buttonsEnabled() {
      return this.files.length > 0 && this.verified < this.files.length
    },
    verified() {
      return this.files.filter((file) => file.block > 0).length
    },
    showTable() {
      return this.files.length > 0 && this.selected_files.length == 0
    },
  },
  methods: {
    reset() {
      this.files = []
      this.$emit("warning", false)
      this.$emit("error", false)
    },
    unhandledError(err, errorMessage) {
      this.$emit("error", errorMessage)
      console.log(err)
    },
    isRejection(err) {
      return err.code == 4001 || err.code === "ACTION_REJECTED" || err.info?.error?.code === 4001
    },
    displaySigner(signer) {
      this.info = `Sellado por ${signer == this.account ? "mí" : signer}`
      this.showInfo = true
    },
    signerColor(signer) {
      return signer == this.account ? "blue" : "green"
    },
    handleFiles(files) {
      for (let file of files) {
        this.files.push({ file, name: file.name, hash: "", block: -1, signer: "" })
      }
    },
    async hashFile(file) {
      let buffer = await file.file.arrayBuffer()
      let hash = sha256.create()
      hash.update(buffer)
      file.hash = `0x${hash.hex()}`
    },
    async verifyFile(file) {
      try {
        if (!file.hash) await this.hashFile(file)
        let res = await axios.get(`${this.apiUrl}/stamped/${file.hash}`)
        file.block = res.data.blockNumber
        file.signer = res.data.signer
        if (file.block > 0) return true
      } catch (err) {
        if (err.response?.status == 404) { file.block = 0; return false }
        throw err
      }
    },
    async verify() {
      this.selected_files = []
      for (let file of this.files) {
        if (file.block > 0) continue
        this.verifyFile(file).catch((err) =>
          this.unhandledError(err, `Se ha producido un error al verificar el archivo ${file.name}: ${err.message}`)
        )
      }
    },
    async stampFile(file) {
      let stamped = await this.verifyFile(file)
      if (stamped) return
      await axios.post(`${this.apiUrl}/stamp`, { hash: file.hash })
      await this.verifyFile(file)
    },
    async stamp() {
      this.selected_files = []
      for (let file of this.files) {
        if (file.block > 0) continue
        this.stampFile(file).catch((err) => {
          let errorMessage = err.response?.data?.message
          if (errorMessage) { this.$emit("error", errorMessage) }
          else { this.unhandledError(err, `Se ha producido un error al sellar el archivo ${file.name}: ${err.message}`) }
        })
      }
    },
    async stampFileMyself(file) {
      await this.verifyFile(file)
      if (file.block > 0) {
        console.log(`El archivo ${file.name} ya está sellado en el bloque ${file.block}`)
        return
      }
      console.log(`Sellando el archivo ${file.name} con hash ${file.hash} en la cuenta ${this.account}`)
      await this.stamper.stamp(file.hash)
      console.log(`Archivo ${file.name} estampado con la cuenta ${this.account}`)
      await this.verifyFile(file)
    },
    async stampMyself() {
      if (!this.account) { this.$emit("error", "Sin acceso a cuenta ethereum"); return }
      this.selected_files = []
      for (let file of this.files) {
        if (file.block > 0) continue
        this.stampFileMyself(file).catch((err) => {
          if (this.isRejection(err)) {
            this.$emit("warning", `El usuario denegó el permiso para sellar el archivo ${file.name}`)
          } else {
            this.$emit("error", `Error al sellar el archivo ${file.name}`)
            console.log(err)
          }
        })
      }
    },
    async getContractInfo() {
      const res = await axios.get(`${this.apiUrl}/contract`)
      return { address: res.data.address, chainId: res.data.chainId }
    },
    async stampFileEIP191(file) {
      await this.verifyFile(file)
      if (file.block > 0) {
        console.log(`El archivo ${file.name} ya está sellado en el bloque ${file.block}`)
        return
      }
      const { address } = await this.getContractInfo()
      const message = new Uint8Array([...getBytes(file.hash), ...getBytes(address)])
      const signature = await this.stamper.runner.signMessage(message)
      await axios.post(`${this.apiUrl}/stamp`, { hash: file.hash, signature })
      await this.verifyFile(file)
    },
    async stampEIP191() {
      if (!this.account) { this.$emit("error", "Sin acceso a cuenta ethereum"); return }
      this.selected_files = []
      for (let file of this.files) {
        if (file.block > 0) continue
        this.stampFileEIP191(file).catch((err) => {
          if (this.isRejection(err)) {
            this.$emit("warning", `El usuario denegó la firma del archivo ${file.name}`)
          } else {
            const errorMessage = err.response?.data?.message
            if (errorMessage) { this.$emit("error", errorMessage) }
            else { this.unhandledError(err, `Error al sellar el archivo ${file.name}: ${err.message}`) }
          }
        })
      }
    },
    async stampFileEIP712(file) {
      await this.verifyFile(file)
      if (file.block > 0) {
        console.log(`El archivo ${file.name} ya está sellado en el bloque ${file.block}`)
        return
      }
      const { address, chainId } = await this.getContractInfo()
      const domain = { name: "Stamper", version: "1", chainId, verifyingContract: address }
      const types = { Stamp: [{ name: "hash", type: "bytes32" }] }
      const signature = await this.stamper.runner.signTypedData(domain, types, { hash: file.hash })
      await axios.post(`${this.apiUrl}/stamp`, { hash: file.hash, signature, type: "EIP-712" })
      await this.verifyFile(file)
    },
    async stampEIP712() {
      if (!this.account) { this.$emit("error", "Sin acceso a cuenta ethereum"); return }
      this.selected_files = []
      for (let file of this.files) {
        if (file.block > 0) continue
        this.stampFileEIP712(file).catch((err) => {
          if (this.isRejection(err)) {
            this.$emit("warning", `El usuario denegó la firma del archivo ${file.name}`)
          } else {
            const errorMessage = err.response?.data?.message
            if (errorMessage) { this.$emit("error", errorMessage) }
            else { this.unhandledError(err, `Error al sellar el archivo ${file.name}: ${err.message}`) }
          }
        })
      }
    },
  },
}
</script>
