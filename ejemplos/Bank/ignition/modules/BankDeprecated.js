import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("BankDeprecatedModule", (m) => {
  const bankDeprecated = m.contract("BankDeprecated");
  return { bankDeprecated };
});
