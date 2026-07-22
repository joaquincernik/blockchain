import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("BuggyBankModule", (m) => {
  const buggyBank = m.contract("BuggyBank");
  const veryBuggyBank = m.contract("VeryBuggyBank");
  const fixedBank = m.contract("FixedBank");
  const client = m.contract("Client");
  const thief = m.contract("Thief");

  return { buggyBank, veryBuggyBank, fixedBank, client, thief };
});
