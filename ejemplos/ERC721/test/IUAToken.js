import { expect } from "chai";
import hre from "hardhat";

const { ethers, networkHelpers } = await hre.network.create();
const { loadFixture } = networkHelpers;

describe("IUAToken", function () {

  async function deployIUATokenFixture() {
    const signers = await ethers.getSigners();
    const IUAToken = await ethers.getContractFactory("IUAToken");
    const iuaToken = await IUAToken.deploy();
    const decimals = await iuaToken.decimals();
    return {
      iuaToken,
      decimals,
      owner: signers[0],
      recipient: signers[1],
    };
  }

  it("Creates a token with a name", async function () {
    const { iuaToken } = await loadFixture(deployIUATokenFixture);
    expect(await iuaToken.name()).to.equal("IUAToken");
  });

  it("Creates a token with a symbol", async function () {
    const { iuaToken } = await loadFixture(deployIUATokenFixture);
    expect(await iuaToken.symbol()).to.equal("IUA");
  });

  it("Has a valid decimal", async function () {
    const { iuaToken } = await loadFixture(deployIUATokenFixture);
    expect(await iuaToken.decimals()).to.equal(18n);
  });

  it("Has a valid total supply", async function () {
    const { iuaToken, decimals } = await loadFixture(deployIUATokenFixture);
    const expectedSupply = ethers.parseUnits("1000000", decimals);
    expect(await iuaToken.totalSupply()).to.equal(expectedSupply);
  });

  it("Is able to query account balances", async function () {
    const { iuaToken, owner } = await loadFixture(deployIUATokenFixture);
    const balance = await iuaToken.balanceOf(owner.address);
    expect(balance).to.be.gt(0n);
  });

  it("Transfers the right amount of tokens to/from an account", async function () {
    const { iuaToken, owner, recipient } = await loadFixture(deployIUATokenFixture);
    const transferAmount = 1000n;
    await expect(iuaToken.transfer(recipient.address, transferAmount))
      .to.emit(iuaToken, "Transfer")
      .withArgs(owner.address, recipient.address, transferAmount);
    expect(await iuaToken.balanceOf(recipient.address)).to.equal(transferAmount);
  });

  it("Emits a transfer event with the right arguments", async function () {
    const { iuaToken, owner, recipient, decimals } = await loadFixture(deployIUATokenFixture);
    const transferAmount = ethers.parseUnits("100000", decimals);
    await expect(iuaToken.transfer(recipient.address, transferAmount))
      .to.emit(iuaToken, "Transfer")
      .withArgs(owner.address, recipient.address, transferAmount);
  });

  it("Allows for allowance approvals and queries", async function () {
    const { iuaToken, owner, recipient, decimals } = await loadFixture(deployIUATokenFixture);
    const approveAmount = ethers.parseUnits("10000", decimals);
    await iuaToken.connect(recipient).approve(owner.address, approveAmount);
    expect(await iuaToken.allowance(recipient.address, owner.address)).to.equal(approveAmount);
  });

  it("Emits an approval event with the right arguments", async function () {
    const { iuaToken, owner, recipient, decimals } = await loadFixture(deployIUATokenFixture);
    const approveAmount = ethers.parseUnits("10000", decimals);
    await expect(iuaToken.connect(recipient).approve(owner.address, approveAmount))
      .to.emit(iuaToken, "Approval")
      .withArgs(recipient.address, owner.address, approveAmount);
  });

  it("Allows an approved spender to transfer from owner", async function () {
    const { iuaToken, owner, recipient, decimals } = await loadFixture(deployIUATokenFixture);
    const transferAmount = ethers.parseUnits("10000", decimals);
    const smallAmount = 10000n;
    await iuaToken.transfer(recipient.address, transferAmount);
    await iuaToken.connect(recipient).approve(owner.address, transferAmount);
    await expect(iuaToken.transferFrom(recipient.address, owner.address, smallAmount))
      .to.emit(iuaToken, "Transfer")
      .withArgs(recipient.address, owner.address, smallAmount);
    expect(await iuaToken.balanceOf(recipient.address)).to.equal(transferAmount - smallAmount);
  });

  it("Emits a transfer event with the right arguments when conducting an approved transfer", async function () {
    const { iuaToken, owner, recipient, decimals } = await loadFixture(deployIUATokenFixture);
    const transferAmount = ethers.parseUnits("10000", decimals);
    await iuaToken.transfer(recipient.address, transferAmount);
    await iuaToken.connect(recipient).approve(owner.address, transferAmount);
    await expect(iuaToken.transferFrom(recipient.address, owner.address, transferAmount))
      .to.emit(iuaToken, "Transfer")
      .withArgs(recipient.address, owner.address, transferAmount);
  });

  // ─── buy() ───────────────────────────────────────────────────────────────────

  describe("buy", function () {

    it("debería acuñar tokens proporcionales al ETH enviado", async function () {
      const { iuaToken, recipient } = await loadFixture(deployIUATokenFixture);
      const oneEth = ethers.parseEther("1");
      const tokensPerEth = await iuaToken.TOKENS_PER_ETH();
      const expected = oneEth * tokensPerEth;
      await iuaToken.connect(recipient).buy({ value: oneEth });
      expect(await iuaToken.balanceOf(recipient.address)).to.equal(expected);
    });

    it("debería emitir el evento TokensPurchased", async function () {
      const { iuaToken, recipient } = await loadFixture(deployIUATokenFixture);
      const oneEth = ethers.parseEther("1");
      const tokensPerEth = await iuaToken.TOKENS_PER_ETH();
      const expected = oneEth * tokensPerEth;
      await expect(iuaToken.connect(recipient).buy({ value: oneEth }))
        .to.emit(iuaToken, "TokensPurchased")
        .withArgs(recipient.address, oneEth, expected);
    });

    it("debería acumular ETH en el contrato", async function () {
      const { iuaToken, recipient } = await loadFixture(deployIUATokenFixture);
      const oneEth = ethers.parseEther("1");
      await iuaToken.connect(recipient).buy({ value: oneEth });
      expect(await ethers.provider.getBalance(iuaToken.target)).to.equal(oneEth);
    });

    it("debería rechazar la compra sin ETH", async function () {
      const { iuaToken, recipient } = await loadFixture(deployIUATokenFixture);
      await expect(iuaToken.connect(recipient).buy({ value: 0n }))
        .to.be.revertedWith("Debes enviar ETH para comprar tokens");
    });

  });

  // ─── withdraw() ──────────────────────────────────────────────────────────────

  describe("withdraw", function () {

    it("debería transferir el ETH acumulado al destinatario", async function () {
      const { iuaToken, owner, recipient } = await loadFixture(deployIUATokenFixture);
      const oneEth = ethers.parseEther("1");
      await iuaToken.connect(recipient).buy({ value: oneEth });

      const ownerBefore = await ethers.provider.getBalance(owner.address);
      const tx = await iuaToken.withdraw(owner.address);
      const receipt = await tx.wait();
      const gasCost = receipt.gasUsed * receipt.gasPrice;

      expect(await ethers.provider.getBalance(owner.address))
        .to.equal(ownerBefore + oneEth - gasCost);
      expect(await ethers.provider.getBalance(iuaToken.target)).to.equal(0n);
    });

    it("debería rechazar el retiro si no hay fondos", async function () {
      const { iuaToken, owner } = await loadFixture(deployIUATokenFixture);
      await expect(iuaToken.withdraw(owner.address))
        .to.be.revertedWith("No hay fondos para retirar");
    });

    it("debería rechazar el retiro si no es el owner", async function () {
      const { iuaToken, recipient } = await loadFixture(deployIUATokenFixture);
      const oneEth = ethers.parseEther("1");
      await iuaToken.connect(recipient).buy({ value: oneEth });
      await expect(iuaToken.connect(recipient).withdraw(recipient.address))
        .to.be.revertedWithCustomError(iuaToken, "OwnableUnauthorizedAccount");
    });

  });

});
