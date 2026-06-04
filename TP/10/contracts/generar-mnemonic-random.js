import { Wallet } from "ethers"

const wallet = Wallet.createRandom()

console.log("Mnemonic (frase semilla):")
console.log(wallet.mnemonic.phrase)
console.log()
console.log("Address (cuenta):")
console.log(wallet.address)
console.log()
console.log("Private Key:")
console.log(wallet.privateKey)
