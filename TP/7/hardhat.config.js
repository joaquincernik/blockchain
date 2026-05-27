import { configVariable, defineConfig } from "hardhat/config";
import hardhatEthers from "@nomicfoundation/hardhat-ethers";
import hardhatEthersChaiMatchers from "@nomicfoundation/hardhat-ethers-chai-matchers";
import hardhatMocha from "@nomicfoundation/hardhat-mocha";
import hardhatNetworkHelpers from "@nomicfoundation/hardhat-network-helpers";
import dotenv from "dotenv";
dotenv.config();

export default defineConfig({
  plugins: [
    hardhatEthers,
    hardhatEthersChaiMatchers,
    hardhatMocha,
    hardhatNetworkHelpers,
  ],
  solidity: "0.8.19",
  networks: {
    hardhat: {
      type: "edr-simulated", // Le avisa al motor moderno que es el nodo local
      accounts: {
        mnemonic: process.env.MNEMONIC_PHRASE,
        path: "m/44'/60'/0'/0",
        initialIndex: 0,
      },
    },
  },
  localhost: {
    url: "http://127.0.0.1:8545",
  },
});
