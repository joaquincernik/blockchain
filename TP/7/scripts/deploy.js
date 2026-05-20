import hre from "hardhat";

async function main() {
  const { ethers } = await hre.network.getOrCreate();

  const CFPF = await ethers.getContractFactory("CFPFactory"); //busca el archivo .sol y trae la abi
  const cfpFactory = await CFPF.deploy();

  await cfpFactory.waitForDeployment();

  console.log(`CFP factory desplegado en: ${await cfpFactory.getAddress()}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});