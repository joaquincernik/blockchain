import { expect } from "chai";
import hre from "hardhat";

let ethers;
let owner, other;

before(async function () {
  ({ ethers } = await hre.network.getOrCreate());
  [owner, other] = await ethers.getSigners();
});

describe("StamperOZ", function () {
  let stamper;

  beforeEach(async function () {
    const StamperOZ = await ethers.getContractFactory("StamperOZ");
    stamper = await StamperOZ.deploy();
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
        .to.be.revertedWithCustomError(stamper, "HashAlreadyStamped")
        .withArgs(hash);
    });

    it("revierte si el hash ya fue registrado con stampSigned", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const signature = await other.signMessage(ethers.getBytes(hash));
      await stamper.stampSigned(hash, signature);
      await expect(stamper.stamp(hash))
        .to.be.revertedWithCustomError(stamper, "HashAlreadyStamped")
        .withArgs(hash);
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
        .to.be.revertedWithCustomError(stamper, "HashAlreadyStamped")
        .withArgs(hash);
    });

    it("revierte si el hash ya fue registrado con stamp", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const signature = await other.signMessage(ethers.getBytes(hash));
      await stamper.stamp(hash);
      await expect(stamper.stampSigned(hash, signature))
        .to.be.revertedWithCustomError(stamper, "HashAlreadyStamped")
        .withArgs(hash);
    });

    it("revierte si la firma tiene longitud incorrecta", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const shortSig = ethers.randomBytes(64);
      await expect(stamper.stampSigned(hash, shortSig))
        .to.be.revertedWithCustomError(stamper, "ECDSAInvalidSignatureLength")
        .withArgs(64n);
    });

    it("revierte si la firma no corresponde a ninguna dirección válida", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      // v=0 es inválido para ecrecover; OZ revierte con ECDSAInvalidSignature
      const invalidSig = new Uint8Array(65);
      await expect(stamper.stampSigned(hash, invalidSig))
        .to.be.revertedWithCustomError(stamper, "ECDSAInvalidSignature");
    });
  });
});
