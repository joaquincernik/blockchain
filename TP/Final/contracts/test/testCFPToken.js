import { expect } from "chai";
import hre from "hardhat";

const { ethers, networkHelpers } = await hre.network.create();
const { loadFixture } = networkHelpers;

describe("CFPToken", function () {

  const price = ethers.parseEther("0.1");

  async function deployCFPTokenFixture() {
    const signers = await ethers.getSigners();
    const CFPToken = await ethers.getContractFactory("CFPToken");
    const token = await CFPToken.deploy("CFP Token", "CFPT", price);
    return {
      token,
      owner: signers[0],
      recipient: signers[1],
      spender: signers[2],
    };
  }

  // ─── Inicialización ──────────────────────────────────────────────────────────

  it("debería tener el nombre correcto", async function () {
    const { token } = await loadFixture(deployCFPTokenFixture);
    expect(await token.name()).to.equal("CFP Token");
  });

  it("debería tener el símbolo correcto", async function () {
    const { token } = await loadFixture(deployCFPTokenFixture);
    expect(await token.symbol()).to.equal("CFPT");
  });

  it("debería tener 18 decimales", async function () {
    const { token } = await loadFixture(deployCFPTokenFixture);
    expect(await token.decimals()).to.equal(18n);
  });

  it("debería tener supply inicial en cero", async function () {
    const { token } = await loadFixture(deployCFPTokenFixture);
    expect(await token.totalSupply()).to.equal(0n);
  });

  it("debería tener el precio correcto", async function () {
    const { token } = await loadFixture(deployCFPTokenFixture);
    expect(await token.price()).to.equal(price);
  });

  it("debería tener al deployer como owner", async function () {
    const { token, owner } = await loadFixture(deployCFPTokenFixture);
    expect(await token.owner()).to.equal(owner.address);
  });

  it("debería rechazar precio cero", async function () {
    const CFPToken = await ethers.getContractFactory("CFPToken");
    await expect(CFPToken.deploy("CFP Token", "CFPT", 0n))
      .to.be.revertedWith("Precio debe ser mayor a cero");
  });

  // ─── buy() ──────────────────────────────────────────────────────────────────

  describe("buy", function () {

    it("debería acuñar tokens proporcionales al ETH enviado", async function () {
      const { token, recipient } = await loadFixture(deployCFPTokenFixture);
      const oneEth = ethers.parseEther("1");
      const expectedTokens = oneEth * ethers.parseEther("1") / price;
      await token.connect(recipient).buy({ value: oneEth });
      expect(await token.balanceOf(recipient.address)).to.equal(expectedTokens);
    });

    it("debería emitir el evento TokensPurchased", async function () {
      const { token, recipient } = await loadFixture(deployCFPTokenFixture);
      const oneEth = ethers.parseEther("1");
      const expectedTokens = oneEth * ethers.parseEther("1") / price;
      await expect(token.connect(recipient).buy({ value: oneEth }))
        .to.emit(token, "TokensPurchased")
        .withArgs(recipient.address, oneEth, expectedTokens);
    });

    it("debería acumular ETH en el contrato", async function () {
      const { token, recipient } = await loadFixture(deployCFPTokenFixture);
      const oneEth = ethers.parseEther("1");
      await token.connect(recipient).buy({ value: oneEth });
      expect(await ethers.provider.getBalance(token.target)).to.equal(oneEth);
    });

    it("debería incrementar el totalSupply", async function () {
      const { token, recipient } = await loadFixture(deployCFPTokenFixture);
      const oneEth = ethers.parseEther("1");
      const expectedTokens = oneEth * ethers.parseEther("1") / price;
      await token.connect(recipient).buy({ value: oneEth });
      expect(await token.totalSupply()).to.equal(expectedTokens);
    });

    it("debería rechazar la compra sin ETH", async function () {
      const { token, recipient } = await loadFixture(deployCFPTokenFixture);
      await expect(token.connect(recipient).buy({ value: 0n }))
        .to.be.revertedWith("Debes enviar ETH");
    });

    it("debería permitir compras múltiples", async function () {
      const { token, recipient } = await loadFixture(deployCFPTokenFixture);
      const halfEth = ethers.parseEther("0.5");
      const expectedTokens = halfEth * ethers.parseEther("1") / price;
      await token.connect(recipient).buy({ value: halfEth });
      await token.connect(recipient).buy({ value: halfEth });
      expect(await token.balanceOf(recipient.address)).to.equal(expectedTokens * 2n);
    });

  });

  // ─── redeem() ───────────────────────────────────────────────────────────────

  describe("redeem", function () {

    async function buyTokensFixture() {
      const ctx = await loadFixture(deployCFPTokenFixture);
      const oneEth = ethers.parseEther("1");
      await ctx.token.connect(ctx.recipient).buy({ value: oneEth });
      return ctx;
    }

    it("debería quemar tokens y devolver ETH", async function () {
      const { token, recipient } = await loadFixture(buyTokensFixture);
      const tokenAmount = ethers.parseEther("5");
      const expectedEth = tokenAmount * price / ethers.parseEther("1");
      const balanceBefore = await ethers.provider.getBalance(recipient.address);

      const tx = await token.connect(recipient).redeem(tokenAmount);
      const receipt = await tx.wait();
      const gasCost = receipt.gasUsed * receipt.gasPrice;

      const balanceAfter = await ethers.provider.getBalance(recipient.address);
      expect(balanceAfter).to.equal(balanceBefore + expectedEth - gasCost);
      expect(await token.balanceOf(recipient.address)).to.equal(ethers.parseEther("10") - tokenAmount);
    });

    it("debería emitir el evento TokensRedeemed", async function () {
      const { token, recipient } = await loadFixture(buyTokensFixture);
      const tokenAmount = ethers.parseEther("5");
      const expectedEth = tokenAmount * price / ethers.parseEther("1");
      await expect(token.connect(recipient).redeem(tokenAmount))
        .to.emit(token, "TokensRedeemed")
        .withArgs(recipient.address, tokenAmount, expectedEth);
    });

    it("debería decrementar el totalSupply", async function () {
      const { token, recipient } = await loadFixture(buyTokensFixture);
      const tokenAmount = ethers.parseEther("5");
      const supplyBefore = await token.totalSupply();
      await token.connect(recipient).redeem(tokenAmount);
      expect(await token.totalSupply()).to.equal(supplyBefore - tokenAmount);
    });

    it("debería rechazar monto cero", async function () {
      const { token, recipient } = await loadFixture(buyTokensFixture);
      await expect(token.connect(recipient).redeem(0n))
        .to.be.revertedWith("Monto invalido");
    });

    it("debería rechazar saldo insuficiente", async function () {
      const { token, recipient } = await loadFixture(buyTokensFixture);
      const tooMuch = ethers.parseEther("100");
      await expect(token.connect(recipient).redeem(tooMuch))
        .to.be.revertedWith("Saldo insuficiente");
    });

    it("debería rechazar si no hay suficiente ETH en el contrato", async function () {
      const { token, recipient } = await loadFixture(buyTokensFixture);
      const tokenAmount = ethers.parseEther("10");
      await token.connect(recipient).redeem(tokenAmount);

      const CFPToken = await ethers.getContractFactory("CFPToken");
      const token2 = await CFPToken.deploy("CFP Token 2", "CFPT2", price);
      const signers = await ethers.getSigners();
      await token2.connect(signers[2]).buy({ value: ethers.parseEther("1") });
      await expect(token2.connect(signers[2]).redeem(ethers.parseEther("100")))
        .to.be.revertedWith("Saldo insuficiente");
    });

  });

  // ─── withdraw() ─────────────────────────────────────────────────────────────

  describe("withdraw", function () {

    it("debería transferir ETH acumulado al destinatario", async function () {
      const { token, owner, recipient } = await loadFixture(deployCFPTokenFixture);
      const oneEth = ethers.parseEther("1");
      await token.connect(recipient).buy({ value: oneEth });

      const ownerBefore = await ethers.provider.getBalance(owner.address);
      const tx = await token.withdraw(owner.address);
      const receipt = await tx.wait();
      const gasCost = receipt.gasUsed * receipt.gasPrice;

      expect(await ethers.provider.getBalance(owner.address))
        .to.equal(ownerBefore + oneEth - gasCost);
      expect(await ethers.provider.getBalance(token.target)).to.equal(0n);
    });

    it("debería rechazar el retiro si no hay fondos", async function () {
      const { token, owner } = await loadFixture(deployCFPTokenFixture);
      await expect(token.withdraw(owner.address))
        .to.be.revertedWith("No hay fondos para retirar");
    });

    it("debería rechazar el retiro si no es el owner", async function () {
      const { token, recipient } = await loadFixture(deployCFPTokenFixture);
      const oneEth = ethers.parseEther("1");
      await token.connect(recipient).buy({ value: oneEth });
      await expect(token.connect(recipient).withdraw(recipient.address))
        .to.be.revertedWith("Ownable: caller is not the owner");
    });

  });

  // ─── ERC20 estándar ─────────────────────────────────────────────────────────

  describe("ERC20 estándar", function () {

    it("debería permitir transferencias", async function () {
      const { token, recipient, spender } = await loadFixture(deployCFPTokenFixture);
      const oneEth = ethers.parseEther("1");
      const tokens = oneEth * ethers.parseEther("1") / price;
      await token.connect(recipient).buy({ value: oneEth });

      await token.connect(recipient).transfer(spender.address, tokens);
      expect(await token.balanceOf(spender.address)).to.equal(tokens);
      expect(await token.balanceOf(recipient.address)).to.equal(0n);
    });

    it("debería emitir evento Transfer con argumentos correctos", async function () {
      const { token, recipient, spender } = await loadFixture(deployCFPTokenFixture);
      const oneEth = ethers.parseEther("1");
      const tokens = oneEth * ethers.parseEther("1") / price;
      await token.connect(recipient).buy({ value: oneEth });

      await expect(token.connect(recipient).transfer(spender.address, tokens))
        .to.emit(token, "Transfer")
        .withArgs(recipient.address, spender.address, tokens);
    });

    it("debería permitir approve y transferFrom", async function () {
      const { token, recipient, spender, owner } = await loadFixture(deployCFPTokenFixture);
      const oneEth = ethers.parseEther("1");
      const tokens = oneEth * ethers.parseEther("1") / price;
      await token.connect(recipient).buy({ value: oneEth });

      await token.connect(recipient).approve(spender.address, tokens);
      expect(await token.allowance(recipient.address, spender.address)).to.equal(tokens);

      await token.connect(spender).transferFrom(recipient.address, owner.address, tokens);
      expect(await token.balanceOf(owner.address)).to.equal(tokens);
    });

    it("debería emitir evento Approval con argumentos correctos", async function () {
      const { token, recipient, spender } = await loadFixture(deployCFPTokenFixture);
      const approveAmount = ethers.parseEther("10000");
      await expect(token.connect(recipient).approve(spender.address, approveAmount))
        .to.emit(token, "Approval")
        .withArgs(recipient.address, spender.address, approveAmount);
    });

  });

  // ─── receive fallback ───────────────────────────────────────────────────────

  describe("receive fallback", function () {

    it("debería aceptar ETH directo sin acunar tokens", async function () {
      const { token, recipient } = await loadFixture(deployCFPTokenFixture);
      const oneEth = ethers.parseEther("1");
      const ethBefore = await ethers.provider.getBalance(recipient.address);
      const tx = await recipient.sendTransaction({ to: token.target, value: oneEth });
      const receipt = await tx.wait();
      const gasCost = receipt.gasUsed * receipt.gasPrice;

      const ethAfter = await ethers.provider.getBalance(recipient.address);
      expect(ethBefore - ethAfter).to.equal(oneEth + gasCost);
      expect(await ethers.provider.getBalance(token.target)).to.equal(oneEth);
      expect(await token.balanceOf(recipient.address)).to.equal(0n);
    });

  });

});
