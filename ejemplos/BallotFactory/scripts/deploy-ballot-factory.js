import hre from "hardhat";

async function main() {
  const { ethers } = await hre.network.create();
  const ballotFactory = await ethers.deployContract("BallotFactory");
  await ballotFactory.waitForDeployment();

  console.log("BallotFactory deployed to:", ballotFactory.target);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
