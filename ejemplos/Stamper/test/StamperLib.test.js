import { expect } from "chai";
import hre from "hardhat";

let ethers;
let owner, other;
let signatureLib;

before(async function () {
  ({ ethers } = await hre.network.getOrCreate());
  [owner, other] = await ethers.getSigners();

  // SignatureLib se despliega una sola vez: es una biblioteca externa compartida.
  const SignatureLib = await ethers.getContractFactory("SignatureLib");
  signatureLib = await SignatureLib.deploy();
});

describe("StamperLib", function () {
  let stamper;

  beforeEach(async function () {
    const StamperLib = await ethers.getContractFactory("StamperLib", {
      libraries: { SignatureLib: await signatureLib.getAddress() },
    });
    stamper = await StamperLib.deploy();
  });

  describe("stamped", function () {
    it("devuelve valores cero para un hash no registrado", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const record = await stamper.stamped(hash);
      expect(record.signer).to.equal(ethers.ZeroAddress);
      expect(record.blockNumber).to.equal(0n);
    });
  });

  describe("stamp", function () {
    it("registra el signer y el blockNumber correctamente", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const tx = await stamper.connect(owner).stamp(hash);
      const receipt = await tx.wait();
      const record = await stamper.stamped(hash);
      expect(record.signer).to.equal(owner.address);
      expect(record.blockNumber).to.equal(receipt.blockNumber);
    });

    it("emite el evento Stamped", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const tx = stamper.connect(owner).stamp(hash);
      const receipt = await (await tx).wait();
      await expect(tx)
        .to.emit(stamper, "Stamped")
        .withArgs(hash, owner.address, BigInt(receipt.blockNumber));
    });

    it("revierte si el hash ya fue registrado con stamp", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      await stamper.stamp(hash);
      await expect(stamper.stamp(hash))
        .to.be.revertedWith("The hash is already stamped");
    });

    it("revierte si el hash ya fue registrado con stampSigned", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const signature = await other.signMessage(ethers.getBytes(hash));
      await stamper.stampSigned(hash, signature);
      await expect(stamper.stamp(hash))
        .to.be.revertedWith("The hash is already stamped");
    });
  });

  describe("stampSigned", function () {
    it("registra el signer de la firma, no msg.sender", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const signature = await other.signMessage(ethers.getBytes(hash));
      const tx = await stamper.connect(owner).stampSigned(hash, signature);
      const receipt = await tx.wait();
      const record = await stamper.stamped(hash);
      expect(record.signer).to.equal(other.address);
      expect(record.blockNumber).to.equal(receipt.blockNumber);
    });

    it("emite el evento Stamped con el signer de la firma", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const signature = await other.signMessage(ethers.getBytes(hash));
      const tx = stamper.connect(owner).stampSigned(hash, signature);
      const receipt = await (await tx).wait();
      await expect(tx)
        .to.emit(stamper, "Stamped")
        .withArgs(hash, other.address, BigInt(receipt.blockNumber));
    });

    it("revierte si el hash ya fue registrado con stampSigned", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const signature = await other.signMessage(ethers.getBytes(hash));
      await stamper.stampSigned(hash, signature);
      await expect(stamper.stampSigned(hash, signature))
        .to.be.revertedWith("The hash is already stamped");
    });

    it("revierte si el hash ya fue registrado con stamp", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const signature = await other.signMessage(ethers.getBytes(hash));
      await stamper.stamp(hash);
      await expect(stamper.stampSigned(hash, signature))
        .to.be.revertedWith("The hash is already stamped");
    });

    it("revierte si la firma tiene longitud incorrecta", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const shortSig = ethers.randomBytes(64);
      await expect(stamper.stampSigned(hash, shortSig))
        .to.be.revertedWith("Invalid signature length");
    });

    it("revierte si la firma no corresponde a ninguna dirección válida", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      // v=0 es inválido para ecrecover; retorna address(0)
      const invalidSig = new Uint8Array(65);
      await expect(stamper.stampSigned(hash, invalidSig))
        .to.be.revertedWith("Invalid signature");
    });
  });
});
