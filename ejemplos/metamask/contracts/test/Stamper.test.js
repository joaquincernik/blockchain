import { expect } from "chai";
import hre from "hardhat";

let ethers;
let owner, other;

before(async function () {
  ({ ethers } = await hre.network.getOrCreate());
  [owner, other] = await ethers.getSigners();
});

describe("Stamper", function () {
  let stamper;

  beforeEach(async function () {
    const Stamper = await ethers.getContractFactory("Stamper");
    stamper = await Stamper.deploy();
  });

  describe("stamped() — hash no sellado", function () {
    it("devuelve signer=address(0) y blockNumber=0", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const [signer, blockNumber] = await stamper.stamped(hash);
      expect(signer).to.equal(ethers.ZeroAddress);
      expect(blockNumber).to.equal(0n);
    });
  });

  describe("stamp()", function () {
    it("registra msg.sender como signer y un blockNumber > 0", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const tx = await stamper.connect(owner).stamp(hash);
      const receipt = await tx.wait();
      const [signer, blockNumber] = await stamper.stamped(hash);
      expect(signer).to.equal(owner.address);
      expect(blockNumber).to.equal(BigInt(receipt.blockNumber));
    });

    it("emite el evento FileStamped", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const tx = stamper.connect(owner).stamp(hash);
      const receipt = await (await tx).wait();
      await expect(tx)
        .to.emit(stamper, "FileStamped")
        .withArgs(owner.address, hash, BigInt(receipt.blockNumber));
    });

    it("rechaza sellar el mismo hash dos veces", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      await stamper.stamp(hash);
      await expect(stamper.stamp(hash))
        .to.be.revertedWithCustomError(stamper, "AlreadyStamped")
        .withArgs(hash);
    });

    it("permite a distintas cuentas sellar hashes distintos", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      await stamper.connect(other).stamp(hash);
      const [signer] = await stamper.stamped(hash);
      expect(signer).to.equal(other.address);
    });
  });

  describe("stampFor()", function () {
    it("el owner puede sellar en nombre de otro signer", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const tx = await stamper.connect(owner).stampFor(other.address, hash);
      const receipt = await tx.wait();
      const [signer, blockNumber] = await stamper.stamped(hash);
      expect(signer).to.equal(other.address);
      expect(blockNumber).to.equal(BigInt(receipt.blockNumber));
    });

    it("emite el evento FileStamped con el signer especificado", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      const tx = stamper.connect(owner).stampFor(other.address, hash);
      const receipt = await (await tx).wait();
      await expect(tx)
        .to.emit(stamper, "FileStamped")
        .withArgs(other.address, hash, BigInt(receipt.blockNumber));
    });

    it("el signer registrado es el especificado, no el owner", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      await stamper.connect(owner).stampFor(other.address, hash);
      const [signer] = await stamper.stamped(hash);
      expect(signer).to.not.equal(owner.address);
      expect(signer).to.equal(other.address);
    });

    it("rechaza si el hash ya fue sellado", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      await stamper.stampFor(other.address, hash);
      await expect(stamper.stampFor(other.address, hash))
        .to.be.revertedWithCustomError(stamper, "AlreadyStamped")
        .withArgs(hash);
    });

    it("rechaza si una cuenta que no es owner llama stampFor", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      await expect(stamper.connect(other).stampFor(other.address, hash))
        .to.be.revertedWithCustomError(stamper, "OnlyOwner");
    });

    it("rechaza si se intenta sellar con stampFor un hash ya sellado con stamp", async function () {
      const hash = ethers.hexlify(ethers.randomBytes(32));
      await stamper.stamp(hash);
      await expect(stamper.connect(owner).stampFor(other.address, hash))
        .to.be.revertedWithCustomError(stamper, "AlreadyStamped")
        .withArgs(hash);
    });
  });
});
