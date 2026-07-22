import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("IUATokenModule", (m) => {
  const token = m.contract("IUAToken");
  return { token };
});
