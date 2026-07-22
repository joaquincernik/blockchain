import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("ClientModule", (m) => {
  const client = m.contract("Client");
  return { client };
});
