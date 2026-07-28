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

  const userEnsTemporal = ref(null)
  const callEnsTemporal = ref(null)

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

  // --- Resolver helpers ---

  function getResolver(signerOrProvider) {
    return new ethers.Contract(resolverAddress.value, resolverAbi.value, signerOrProvider)
  }

  async function checkResolverSupportsInterface(ensName) {
    if (!resolverAddress.value || !ensName) return { addr: false, text: false, name: false }
    try {
      const provider = new ethers.JsonRpcProvider(contract.hardhatUrl)
      const resolver = getResolver(provider)
      const [addr, text, name] = await Promise.all([
        resolver.supportsInterface("0xeec17cde"),
        resolver.supportsInterface("0x4920eeb0"),
        resolver.supportsInterface("0x1e281622"),
      ])
      return { addr, text, name }
    } catch (err) {
      console.error("checkResolverSupportsInterface error:", err)
      return { addr: false, text: false, name: false }
    }
  }

  async function getTextRecord(ensName, key) {
    if (!resolverAddress.value || !ensName || !key) return ""
    try {
      const provider = new ethers.JsonRpcProvider(contract.hardhatUrl)
      const resolver = getResolver(provider)
      const nameNode = ethers.namehash(ensName)
      const value = await resolver.text(nameNode, key)
      return value || ""
    } catch (err) {
      console.error("getTextRecord error:", err)
      return ""
    }
  }

  async function setTextRecord(ensName, key, value) {
    if (!blockchain.signer || !resolverAddress.value || !ensName) {
      throw new Error("Faltan datos de configuración ENS o wallet no conectada")
    }
    loading.value = true
    try {
      const resolver = getResolver(blockchain.signer)
      const nameNode = ethers.namehash(ensName)
      const tx = await resolver.setText(nameNode, key, value)
      await tx.wait()
      return true
    } finally {
      loading.value = false
    }
  }

  // --- ENS User Temporal helpers ---

  async function saveUserEnsTemporal(name, step) {
    try {
      await axios.post(`${contract.apiUrl}/ens-user-temporal`, {
        address: blockchain.account,
        name,
        step,
      })
      userEnsTemporal.value = { address: blockchain.account, name, step }
    } catch { /* empty */ }
  }

  async function fetchUserEnsTemporal() {
    if (!blockchain.account) {
      userEnsTemporal.value = null
      return null
    }
    try {
      const res = await axios.get(`${contract.apiUrl}/ens-user-temporal/${blockchain.account}`)
      userEnsTemporal.value = res.data?.name ? res.data : null
      return userEnsTemporal.value
    } catch {
      userEnsTemporal.value = null
      return null
    }
  }

  async function deleteUserEnsTemporal() {
    if (!blockchain.account) return
    try {
      await axios.delete(`${contract.apiUrl}/ens-user-temporal/${blockchain.account}`)
    } catch { /* empty */ }
    userEnsTemporal.value = null
  }

  // --- ENS Call Temporal helpers ---

  async function saveCallEnsTemporal(callId, name, step) {
    try {
      await axios.post(`${contract.apiUrl}/ens-call-temporal`, {
        callId,
        creator: blockchain.account,
        name,
        step,
      })
      callEnsTemporal.value = { callId, creator: blockchain.account, name, step }
    } catch { /* empty */ }
  }

  async function fetchCallEnsTemporal(callId) {
    try {
      const res = await axios.get(`${contract.apiUrl}/ens-call-temporal/${callId}`)
      callEnsTemporal.value = res.data?.name ? res.data : null
      return callEnsTemporal.value
    } catch {
      callEnsTemporal.value = null
      return null
    }
  }

  async function fetchCallEnsTemporalByAddress(address) {
    try {
      const res = await axios.get(`${contract.apiUrl}/ens-call-temporal-by-address/${address}`)
      if (res.data && res.data.length > 0) {
        callEnsTemporal.value = res.data[0]
        return res.data[0]
      }
      callEnsTemporal.value = null
      return null
    } catch {
      callEnsTemporal.value = null
      return null
    }
  }

  async function deleteCallEnsTemporal(callId) {
    try {
      await axios.delete(`${contract.apiUrl}/ens-call-temporal/${callId}`)
    } catch { /* empty */ }
    callEnsTemporal.value = null
  }

  // --- Registration flows ---

  async function registerUserENS(name, { startStep = 1 } = {}) {
    name = name.toLowerCase()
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

      if (startStep <= 1) {
        txStep.value = "TX 1/4: Registrando nombre en la blockchain..."
        txCurrent.value = 1
        const tx1 = await fifsRegistrar.register(labelHash, blockchain.account)
        await tx1.wait()
        await saveUserEnsTemporal(name, 1)
      }

      const nameNode = ethers.namehash(`${name}.usuarios.cfp`)

      if (startStep <= 2) {
        txStep.value = "TX 2/4: Configurando resolutor..."
        txCurrent.value = 2
        const tx2 = await registry.setResolver(nameNode, resolverAddress.value)
        await tx2.wait()
        await saveUserEnsTemporal(name, 2)
      }

      if (startStep <= 3) {
        const resolver = new ethers.Contract(
          resolverAddress.value,
          resolverAbi.value,
          blockchain.signer,
        )
        txStep.value = "TX 3/4: Configurando resolución directa..."
        txCurrent.value = 3
        const tx3 = await resolver.setAddr(nameNode, blockchain.account)
        await tx3.wait()
        await saveUserEnsTemporal(name, 3)
      }

      if (startStep <= 4) {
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
      }

      await deleteUserEnsTemporal()
      userEnsName.value = `${name}.usuarios.cfp`
      return true
    } finally {
      loading.value = false
      txStep.value = ""
      txCurrent.value = 0
      txTotal.value = 0
    }
  }

  async function registerCallENS(name, { callId = null, startStep = 1 } = {}) {
    name = name.toLowerCase()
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

      if (startStep <= 1) {
        const tx1 = await fifsRegistrar.register(labelHash, blockchain.account)
        await tx1.wait()
        if (callId) await saveCallEnsTemporal(callId, name, 1)
      }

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
    name = name.toLowerCase()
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

      const remaining = total - startStep + 1
      let txNum = 1

      if (startStep <= 1) {
        txStep.value = `TX ${txNum}/${remaining}: Configurando resolutor...`
        txCurrent.value = txNum++
        const tx1 = await registry.setResolver(nameNode, resolverAddress.value)
        await tx1.wait()
        if (callId) await saveCallEnsTemporal(callId, name, 2)
      }

      if (startStep <= 2) {
        const resolver = new ethers.Contract(
          resolverAddress.value,
          resolverAbi.value,
          blockchain.signer,
        )
        txStep.value = `TX ${txNum}/${remaining}: Configurando resolución directa...`
        txCurrent.value = txNum++
        const tx2 = await resolver.setAddr(nameNode, cfpAddress)
        await tx2.wait()
        if (callId) await saveCallEnsTemporal(callId, name, 3)
      }

      if (startStep <= 3) {
        txStep.value = `TX ${txNum}/${remaining}: Configurando resolución inversa...`
        txCurrent.value = txNum++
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
    userEnsTemporal,
    callEnsTemporal,
    registryAbi,
    resolverAbi,
    fifsRegistrarAbi,
    reverseRegistrarAbi,
    fetchConfig,
    checkNameAvailable,
    resolveName,
    reverseResolve,
    getResolver,
    checkResolverSupportsInterface,
    getTextRecord,
    setTextRecord,
    registerUserENS,
    registerCallENS,
    configureCallENS,
    fetchUserEnsName,
    fetchUserEnsTemporal,
    deleteUserEnsTemporal,
    saveUserEnsTemporal,
    fetchCallEnsTemporal,
    fetchCallEnsTemporalByAddress,
    deleteCallEnsTemporal,
    saveCallEnsTemporal,
  }
})
