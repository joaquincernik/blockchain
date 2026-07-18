import { defineStore } from "pinia"
import { ref } from "vue"
import axios from "axios"
import { ethers } from "ethers"
import { useContractStore } from "./contract"
import { useBlockchainStore } from "./blockchain"

export const useEnsStore = defineStore("ens", () => {
  const contract = useContractStore()
  const blockchain = useBlockchainStore()

  const registryAddress = ref(null)
  const resolverAddress = ref(null)
  const loading = ref(false)
  const txStep = ref("")
  const txCurrent = ref(0)
  const txTotal = ref(0)
  const userEnsName = ref(null)

  const registryAbi = ref([])
  const resolverAbi = ref([])
  const fifsRegistrarAbi = ref([])
  const reverseRegistrarAbi = ref([])

  async function fetchConfig() {
    try {
      const [configRes, abisRes] = await Promise.all([
        axios.get(`${contract.apiUrl}/ens/config`),
        axios.get(`${contract.apiUrl}/ens/abis`),
      ])
      registryAddress.value = configRes.data.registry
      resolverAddress.value = configRes.data.resolver
      registryAbi.value = abisRes.data.registry
      resolverAbi.value = abisRes.data.resolver
      fifsRegistrarAbi.value = abisRes.data.fifsRegistrar
      reverseRegistrarAbi.value = abisRes.data.reverseRegistrar
    } catch {
      registryAddress.value = null
      resolverAddress.value = null
    }
  }

  async function checkNameAvailable(name, domain) {
    try {
      const fullName = `${name}.${domain}`
      const res = await axios.get(`${contract.apiUrl}/ens/check/${fullName}`)
      return !res.data.registered
    } catch {
      return false
    }
  }

  async function resolveName(name) {
    try {
      const res = await axios.get(`${contract.apiUrl}/ens/resolve/${name}`)
      return res.data.address
    } catch {
      return null
    }
  }

  async function reverseResolve(address) {
    try {
      const res = await axios.get(`${contract.apiUrl}/ens/reverse/${address}`)
      return res.data.name
    } catch {
      return null
    }
  }

  async function registerUserENS(name) {
    if (!blockchain.signer || !registryAddress.value || !resolverAddress.value) {
      throw new Error("Faltan datos de configuración ENS o wallet no conectada")
    }

    loading.value = true
    txTotal.value = 4
    try {
      const registry = new ethers.Contract(
        registryAddress.value,
        registryAbi.value,
        blockchain.signer,
      )

      const usuariosNode = ethers.namehash("usuarios.cfp")
      const registrarOwner = await registry.owner(usuariosNode)

      const fifsRegistrar = new ethers.Contract(
        registrarOwner,
        fifsRegistrarAbi.value,
        blockchain.signer,
      )

      const labelHash = ethers.keccak256(ethers.toUtf8Bytes(name))
      txStep.value = "TX 1/4: Registrando nombre en la blockchain..."
      txCurrent.value = 1
      const tx1 = await fifsRegistrar.register(labelHash, blockchain.account)
      await tx1.wait()

      const nameNode = ethers.namehash(`${name}.usuarios.cfp`)
      txStep.value = "TX 2/4: Configurando resolutor..."
      txCurrent.value = 2
      const tx2 = await registry.setResolver(nameNode, resolverAddress.value)
      await tx2.wait()

      const resolver = new ethers.Contract(
        resolverAddress.value,
        resolverAbi.value,
        blockchain.signer,
      )
      txStep.value = "TX 3/4: Configurando resolución directa..."
      txCurrent.value = 3
      const tx3 = await resolver.setAddr(nameNode, blockchain.account)
      await tx3.wait()

      txStep.value = "TX 4/4: Configurando resolución inversa..."
      txCurrent.value = 4
      const reverseRegistrarAddress = await getReverseRegistrarAddress()
      if (reverseRegistrarAddress) {
        const reverseRegistrar = new ethers.Contract(
          reverseRegistrarAddress,
          reverseRegistrarAbi.value,
          blockchain.signer,
        )
        const tx4 = await reverseRegistrar.setName(`${name}.usuarios.cfp`)
        await tx4.wait()
      }

      userEnsName.value = `${name}.usuarios.cfp`
      return true
    } finally {
      loading.value = false
      txStep.value = ""
      txCurrent.value = 0
      txTotal.value = 0
    }
  }

  async function registerCallENS(name) {
    if (!blockchain.signer || !registryAddress.value || !resolverAddress.value) {
      throw new Error("Faltan datos de configuración ENS o wallet no conectada")
    }

    loading.value = true
    try {
      const registry = new ethers.Contract(
        registryAddress.value,
        registryAbi.value,
        blockchain.signer,
      )

      const llamadosNode = ethers.namehash("llamados.cfp")
      const registrarOwner = await registry.owner(llamadosNode)

      const fifsRegistrar = new ethers.Contract(
        registrarOwner,
        fifsRegistrarAbi.value,
        blockchain.signer,
      )

      const labelHash = ethers.keccak256(ethers.toUtf8Bytes(name))
      const tx1 = await fifsRegistrar.register(labelHash, blockchain.account)
      await tx1.wait()

      return true
    } finally {
      loading.value = false
    }
  }

  async function getReverseRegistrarAddress() {
    try {
      const registry = new ethers.Contract(
        registryAddress.value,
        registryAbi.value,
        blockchain.signer || new ethers.JsonRpcProvider(contract.hardhatUrl),
      )
      const addrReverseNode = ethers.namehash("addr.reverse")
      return await registry.owner(addrReverseNode)
    } catch {
      return null
    }
  }

  async function configureCallENS(name, cfpAddress, callId, { startStep = 1, total = 3 } = {}) {
    if (!blockchain.signer || !registryAddress.value || !resolverAddress.value) {
      throw new Error("Faltan datos de configuración ENS o wallet no conectada")
    }

    loading.value = true
    try {
      const fullEnsName = `${name}.llamados.cfp`
      const nameNode = ethers.namehash(fullEnsName)

      const registry = new ethers.Contract(
        registryAddress.value,
        registryAbi.value,
        blockchain.signer,
      )

      txStep.value = `TX ${startStep}/${total}: Configurando resolutor...`
      txCurrent.value = startStep
      const tx1 = await registry.setResolver(nameNode, resolverAddress.value)
      await tx1.wait()

      const resolver = new ethers.Contract(
        resolverAddress.value,
        resolverAbi.value,
        blockchain.signer,
      )
      txStep.value = `TX ${startStep + 1}/${total}: Configurando resolución directa...`
      txCurrent.value = startStep + 1
      const tx2 = await resolver.setAddr(nameNode, cfpAddress)
      await tx2.wait()

      txStep.value = `TX ${startStep + 2}/${total}: Configurando resolución inversa...`
      txCurrent.value = startStep + 2
      const reverseRegistrarAddress = await getReverseRegistrarAddress()
      if (reverseRegistrarAddress) {
        const factory = new ethers.Contract(
          contract.factoryAddress,
          contract.factoryABI,
          blockchain.signer,
        )
        const tx3 = await factory.configureCallENS(callId, fullEnsName, reverseRegistrarAddress)
        await tx3.wait()
      }

      return true
    } finally {
      loading.value = false
      txStep.value = ""
      txCurrent.value = 0
      txTotal.value = 0
    }
  }

  async function fetchUserEnsName(address) {
    if (!address) {
      userEnsName.value = null
      return null
    }
    const name = await reverseResolve(address)
    userEnsName.value = name && name.endsWith(".usuarios.cfp") ? name : null
    return userEnsName.value
  }

  return {
    registryAddress,
    resolverAddress,
    loading,
    txStep,
    txCurrent,
    txTotal,
    userEnsName,
    registryAbi,
    resolverAbi,
    fifsRegistrarAbi,
    reverseRegistrarAbi,
    fetchConfig,
    checkNameAvailable,
    resolveName,
    reverseResolve,
    registerUserENS,
    registerCallENS,
    configureCallENS,
    fetchUserEnsName,
  }
})
