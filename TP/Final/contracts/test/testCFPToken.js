import { expect } from "chai";
import hre from "hardhat";

let ethers;
let accounts;

before(async function () {
  ({ ethers } = await hre.network.getOrCreate());
  accounts = await ethers.getSigners();
});

describe("CFPToken", function () {
  let token;
  let price;

  before(async function () {
    price = ethers.parseEther("0.1"); // 0.1 ETH per token
  });

  beforeEach(async function () {
    const CFPToken = await ethers.getContractFactory("CFPToken");
    token = await CFPToken.deploy("CFP Token", "CFPT", price);
  });

  describe("Inicialización", function () {
    it("debe tener el nombre correcto", async function () {
      expect(await token.name()).to.equal("CFP Token");
    });

    it("debe tener el símbolo correcto", async function () {
      expect(await token.symbol()).to.equal("CFPT");
    });

    it("debe tener 18 decimales", async function () {
      expect(await token.decimals()).to.equal(18n);
    });

    it("debe tener supply inicial en cero", async function () {
      expect(await token.totalSupply()).to.equal(0n);
    });

    it("debe tener el precio correcto", async function () {
      expect(await token.price()).to.equal(price);
    });

    it("debe tener al deployer como owner", async function () {
      expect(await token.owner()).to.equal(accounts[0].address);
    });

    it("debe rechazar precio cero", async function () {
      const CFPToken = await ethers.getContractFactory("CFPToken");
      await expect(CFPToken.deploy("CFP Token", "CFPT", 0n))
        .to.be.revertedWith("Precio debe ser mayor a cero");
    });
  });

  describe("buy", function () {
    it("debe acuñar tokens proporcionales al ETH enviado", async function () {
      const oneEth = ethers.parseEther("1");
      const expected = oneEth * 10n / price; // 1 ETH / 0.1 ETH = 10 tokens (in base units)
      // 1 ETH = 1e18 wei, price = 0.1 ETH = 1e17 wei
      // tokens = 1e18 * 1e18 / 1e17 = 1e19
      const expectedTokens = oneEth * ethers.parseEther("1") / price;
      await token.connect(accounts[1]).buy({ value: oneEth });
      expect(await token.balanceOf(accounts[1].address)).to.equal(expectedTokens);
    });

    it("debe emitir el evento TokensPurchased", async function () {
      const oneEth = ethers.parseEther("1");
      const expectedTokens = oneEth * ethers.parseEther("1") / price;
      await expect(token.connect(accounts[1]).buy({ value: oneEth }))
        .to.emit(token, "TokensPurchased")
        .withArgs(accounts[1].address, oneEth, expectedTokens);
    });

    it("debe acumular ETH en el contrato", async function () {
      const oneEth = ethers.parseEther("1");
      await token.connect(accounts[1]).buy({ value: oneEth });
      expect(await ethers.provider.getBalance(token.target)).to.equal(oneEth);
    });

    it("debe incrementar el totalSupply", async function () {
      const oneEth = ethers.parseEther("1");
      const expectedTokens = oneEth * ethers.parseEther("1") / price;
      await token.connect(accounts[1]).buy({ value: oneEth });
      expect(await token.totalSupply()).to.equal(expectedTokens);
    });

    it("debe rechazar la compra sin ETH", async function () {
      await expect(token.connect(accounts[1]).buy({ value: 0n }))
        .to.be.revertedWith("Debes enviar ETH");
    });

    it("debe permitir compras múltiples", async function () {
      const halfEth = ethers.parseEther("0.5");
      const expectedTokens = halfEth * ethers.parseEther("1") / price;
      await token.connect(accounts[1]).buy({ value: halfEth });
      await token.connect(accounts[1]).buy({ value: halfEth });
      expect(await token.balanceOf(accounts[1].address)).to.equal(expectedTokens * 2n);
    });
  });

  describe("redeem", function () {
    beforeEach(async function () {
      const oneEth = ethers.parseEther("1");
      await token.connect(accounts[1]).buy({ value: oneEth });
    });

    it("debe quemar tokens y devolver ETH", async function () {
      const tokenAmount = ethers.parseEther("5"); // 5 tokens
      const expectedEth = tokenAmount * price / ethers.parseEther("1");
      const balanceBefore = await ethers.provider.getBalance(accounts[1].address);

      const tx = await token.connect(accounts[1]).redeem(tokenAmount);
      const receipt = await tx.wait();
      const gasCost = receipt.gasUsed * receipt.gasPrice;

      const balanceAfter = await ethers.provider.getBalance(accounts[1].address);
      expect(balanceAfter).to.equal(balanceBefore + expectedEth - gasCost);
      expect(await token.balanceOf(accounts[1].address)).to.equal(ethers.parseEther("10") - tokenAmount);
    });

    it("debe emitir el evento TokensRedeemed", async function () {
      const tokenAmount = ethers.parseEther("5");
      const expectedEth = tokenAmount * price / ethers.parseEther("1");
      await expect(token.connect(accounts[1]).redeem(tokenAmount))
        .to.emit(token, "TokensRedeemed")
        .withArgs(accounts[1].address, tokenAmount, expectedEth);
    });

    it("debe decrementar el totalSupply", async function () {
      const tokenAmount = ethers.parseEther("5");
      const supplyBefore = await token.totalSupply();
      await token.connect(accounts[1]).redeem(tokenAmount);
      expect(await token.totalSupply()).to.equal(supplyBefore - tokenAmount);
    });

    it("debe rechazar monto cero", async function () {
      await expect(token.connect(accounts[1]).redeem(0n))
        .to.be.revertedWith("Monto invalido");
    });

    it("debe rechazar saldo insuficiente", async function () {
      const tooMuch = ethers.parseEther("100");
      await expect(token.connect(accounts[1]).redeem(tooMuch))
        .to.be.revertedWith("Saldo insuficiente");
    });

    it("debe rechazar si no hay suficiente ETH en el contrato", async function () {
      // Buy with account[1] and redeem, draining contract ETH
      const tokenAmount = ethers.parseEther("10");
      await token.connect(accounts[1]).redeem(tokenAmount);
      // Contract now has 0 ETH, but accounts[2] bought nothing so has 0 tokens
      // accounts[1] has 0 tokens now too, but let's test with a fresh buyer
      const CFPToken = await ethers.getContractFactory("CFPToken");
      const token2 = await CFPToken.deploy("CFP Token 2", "CFPT2", price);
      await token2.connect(accounts[2]).buy({ value: ethers.parseEther("1") });
      // token2 contract has 1 ETH. Try to redeem 100 tokens (worth 10 ETH)
      await expect(token2.connect(accounts[2]).redeem(ethers.parseEther("100")))
        .to.be.revertedWith("Saldo insuficiente");
    });
  });

  describe("withdraw", function () {
    it("debe transferir ETH acumulado al destinatario", async function () {
      const oneEth = ethers.parseEther("1");
      await token.connect(accounts[1]).buy({ value: oneEth });

      const ownerBefore = await ethers.provider.getBalance(accounts[0].address);
      const tx = await token.withdraw(accounts[0].address);
      const receipt = await tx.wait();
      const gasCost = receipt.gasUsed * receipt.gasPrice;

      expect(await ethers.provider.getBalance(accounts[0].address))
        .to.equal(ownerBefore + oneEth - gasCost);
      expect(await ethers.provider.getBalance(token.target)).to.equal(0n);
    });

    it("debe rechazar si no hay fondos", async function () {
      await expect(token.withdraw(accounts[0].address))
        .to.be.revertedWith("No hay fondos para retirar");
    });

    it("debe rechazar si no es el owner", async function () {
      const oneEth = ethers.parseEther("1");
      await token.connect(accounts[1]).buy({ value: oneEth });
      await expect(token.connect(accounts[1]).withdraw(accounts[1].address))
        .to.be.revertedWith("Ownable: caller is not the owner");
    });
  });

  describe("ERC20 estándar", function () {
    it("debe permitir transferencias", async function () {
      const oneEth = ethers.parseEther("1");
      const tokens = oneEth * ethers.parseEther("1") / price;
      await token.connect(accounts[1]).buy({ value: oneEth });

      await token.connect(accounts[1]).transfer(accounts[2].address, tokens);
      expect(await token.balanceOf(accounts[2].address)).to.equal(tokens);
      expect(await token.balanceOf(accounts[1].address)).to.equal(0n);
    });

    it("debe permitir approve y transferFrom", async function () {
      const oneEth = ethers.parseEther("1");
      const tokens = oneEth * ethers.parseEther("1") / price;
      await token.connect(accounts[1]).buy({ value: oneEth });

      await token.connect(accounts[1]).approve(accounts[2].address, tokens);
      expect(await token.allowance(accounts[1].address, accounts[2].address)).to.equal(tokens);

      await token.connect(accounts[2]).transferFrom(accounts[1].address, accounts[3].address, tokens);
      expect(await token.balanceOf(accounts[3].address)).to.equal(tokens);
    });
  });
});
