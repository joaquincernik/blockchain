import { expect } from "chai";
import hre from "hardhat";

const { ethers, networkHelpers } = await hre.network.create();
const { loadFixture } = networkHelpers;

describe("Bank", function () {

  async function deployBankFixture() {
    const accounts = await ethers.getSigners();
    const Bank = await ethers.getContractFactory("Bank");
    const bank = await Bank.deploy();
    return { bank, accounts };
  }

  async function bankWithDepositsFixture() {
    const { bank, accounts } = await loadFixture(deployBankFixture);
    await bank.connect(accounts[0]).deposit({ value: 100_000n });
    await bank.connect(accounts[1]).deposit({ value: 50_000n });
    return { bank, accounts };
  }

  // ─── Despliegue ──────────────────────────────────────────────────────────────

  describe("Despliegue", function () {

    it("debería designar al deployer como manager", async function () {
      const { bank, accounts } = await loadFixture(deployBankFixture);
      expect(await bank.manager()).to.equal(accounts[0].address);
    });

    it("debería estar abierto al desplegarse", async function () {
      const { bank } = await loadFixture(deployBankFixture);
      expect(await bank.status()).to.equal(0n); // Status.Open == 0
    });

    it("debería emitir ContractCreated al desplegarse", async function () {
      const { accounts } = await loadFixture(deployBankFixture);
      const Bank = await ethers.getContractFactory("Bank");
      const bank = await Bank.deploy();
      const receipt = await bank.deploymentTransaction().wait();
      const event = receipt.logs.find(
        (log) => bank.interface.parseLog(log)?.name === "ContractCreated"
      );
      expect(event).to.not.be.undefined;
      const parsed = bank.interface.parseLog(event);
      expect(parsed.args[0]).to.equal(accounts[0].address);
    });

  });

  // ─── Depósito ────────────────────────────────────────────────────────────────

  describe("deposit", function () {

    it("debería incrementar el balance de la cuenta", async function () {
      const { bank, accounts } = await loadFixture(deployBankFixture);
      await bank.connect(accounts[0]).deposit({ value: 100_000n });
      expect(await bank.balance(accounts[0])).to.equal(100_000n);
    });

    it("debería activar la cuenta en el primer depósito", async function () {
      const { bank, accounts } = await loadFixture(deployBankFixture);
      expect((await bank.accounts(accounts[0])).active).to.be.false;
      await bank.connect(accounts[0]).deposit({ value: 1n });
      expect((await bank.accounts(accounts[0])).active).to.be.true;
    });

    it("debería acumular depósitos sucesivos", async function () {
      const { bank, accounts } = await loadFixture(deployBankFixture);
      await bank.connect(accounts[0]).deposit({ value: 40_000n });
      await bank.connect(accounts[0]).deposit({ value: 60_000n });
      expect(await bank.balance(accounts[0])).to.equal(100_000n);
    });

    it("debería aumentar el balance del contrato", async function () {
      const { bank, accounts } = await loadFixture(deployBankFixture);
      await bank.connect(accounts[0]).deposit({ value: 100_000n });
      expect(await ethers.provider.getBalance(bank.target)).to.equal(100_000n);
    });

    it("debería emitir el evento Deposit", async function () {
      const { bank, accounts } = await loadFixture(deployBankFixture);
      await expect(bank.connect(accounts[0]).deposit({ value: 100_000n }))
        .to.emit(bank, "Deposit")
        .withArgs(accounts[0].address, 100_000n);
    });

    it("debería rechazar depósitos si el banco está cerrado", async function () {
      const { bank, accounts } = await loadFixture(deployBankFixture);
      await bank.connect(accounts[0]).close();
      await expect(bank.connect(accounts[1]).deposit({ value: 1n }))
        .to.be.revertedWith("bank is closed");
    });

  });

  // ─── Retiro ──────────────────────────────────────────────────────────────────

  describe("withdraw", function () {

    it("debería decrementar el balance de la cuenta", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      await bank.connect(accounts[0]).withdraw(40_000n);
      expect(await bank.balance(accounts[0])).to.equal(60_000n);
    });

    it("debería transferir los fondos al remitente", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      const before = await ethers.provider.getBalance(accounts[0]);
      const tx = await bank.connect(accounts[0]).withdraw(40_000n);
      const receipt = await tx.wait();
      const gasCost = receipt.gasUsed * receipt.gasPrice;
      const after = await ethers.provider.getBalance(accounts[0]);
      expect(after).to.equal(before + 40_000n - gasCost);
      expect(await ethers.provider.getBalance(bank.target)).to.equal(110_000n);
    });

    it("debería emitir el evento Withdraw", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      await expect(bank.connect(accounts[0]).withdraw(40_000n))
        .to.emit(bank, "Withdraw")
        .withArgs(accounts[0].address, 40_000n);
    });

    it("debería rechazar retiros con fondos insuficientes", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      await expect(bank.connect(accounts[0]).withdraw(200_000n))
        .to.be.revertedWithCustomError(bank, "InsufficientFunds")
        .withArgs(200_000n, 100_000n);
    });

    it("debería rechazar retiros de monto cero", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      await expect(bank.connect(accounts[0]).withdraw(0n))
        .to.be.revertedWith("amount is zero");
    });

    it("debería rechazar retiros si el banco está cerrado", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      await bank.connect(accounts[0]).close();
      await expect(bank.connect(accounts[1]).withdraw(1n))
        .to.be.revertedWith("bank is closed");
    });

  });

  // ─── Transferencia interna ────────────────────────────────────────────────────

  describe("transfer", function () {

    it("debería mover fondos de origen a destino", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      await bank.connect(accounts[0]).transfer(accounts[1].address, 30_000n);
      expect(await bank.balance(accounts[0])).to.equal(70_000n);
      expect(await bank.balance(accounts[1])).to.equal(80_000n);
    });

    it("no debería cambiar el balance ETH del contrato", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      const before = await ethers.provider.getBalance(bank.target);
      await bank.connect(accounts[0]).transfer(accounts[1].address, 30_000n);
      expect(await ethers.provider.getBalance(bank.target)).to.equal(before);
    });

    it("debería emitir el evento Transfer", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      await expect(bank.connect(accounts[0]).transfer(accounts[1].address, 30_000n))
        .to.emit(bank, "Transfer")
        .withArgs(accounts[0].address, accounts[1].address, 30_000n);
    });

    it("debería rechazar la transferencia si el destino está inactivo", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      await expect(bank.connect(accounts[0]).transfer(accounts[2].address, 10_000n))
        .to.be.revertedWith("inactive account");
    });

    it("debería rechazar la transferencia con fondos insuficientes", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      await expect(bank.connect(accounts[0]).transfer(accounts[1].address, 200_000n))
        .to.be.revertedWithCustomError(bank, "InsufficientFunds")
        .withArgs(200_000n, 100_000n);
    });

    it("debería rechazar transferencias de monto cero", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      await expect(bank.connect(accounts[0]).transfer(accounts[1].address, 0n))
        .to.be.revertedWith("amount is zero");
    });

    it("debería rechazar transferencias si el banco está cerrado", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      await bank.connect(accounts[0]).close();
      await expect(bank.connect(accounts[1]).transfer(accounts[0].address, 1n))
        .to.be.revertedWith("bank is closed");
    });

  });

  // ─── Cierre ──────────────────────────────────────────────────────────────────

  describe("close", function () {

    it("debería transferir todos los fondos al manager", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      const before = await ethers.provider.getBalance(accounts[0]);
      const tx = await bank.connect(accounts[0]).close();
      const receipt = await tx.wait();
      const gasCost = receipt.gasUsed * receipt.gasPrice;
      const after = await ethers.provider.getBalance(accounts[0]);
      expect(after).to.equal(before + 150_000n - gasCost);
      expect(await ethers.provider.getBalance(bank.target)).to.equal(0n);
    });

    it("debería cambiar el estado a Closed", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      expect(await bank.status()).to.equal(0n); // Status.Open == 0
      await bank.connect(accounts[0]).close();
      expect(await bank.status()).to.equal(1n); // Status.Closed == 1
    });

    it("debería emitir el evento ContractTerminated", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      await expect(bank.connect(accounts[0]).close())
        .to.emit(bank, "ContractTerminated")
        .withArgs(accounts[0].address, 150_000n);
    });

    it("debería rechazar el cierre si no es el manager", async function () {
      const { bank, accounts } = await loadFixture(bankWithDepositsFixture);
      await expect(bank.connect(accounts[1]).close())
        .to.be.revertedWith("only for managers");
    });

    it("debería rechazar el cierre si ya está cerrado", async function () {
      const { bank, accounts } = await loadFixture(deployBankFixture);
      await bank.connect(accounts[0]).close();
      await expect(bank.connect(accounts[0]).close())
        .to.be.revertedWith("bank is closed");
    });

  });

  // ─── Client ──────────────────────────────────────────────────────────────────

  describe("Client", function () {

    async function deployClientFixture() {
      const { bank, accounts } = await loadFixture(deployBankFixture);
      const Client = await ethers.getContractFactory("Client");
      const client = await Client.connect(accounts[0]).deploy();
      return { bank, client, accounts };
    }

    async function clientWithDepositFixture() {
      const { bank, client, accounts } = await loadFixture(deployClientFixture);
      await client.connect(accounts[0]).deposit(bank.target, { value: 100_000n });
      return { bank, client, accounts };
    }

    it("debería registrar el depósito a nombre del contrato Client", async function () {
      const { bank, client, accounts } = await loadFixture(clientWithDepositFixture);
      expect(await bank.balance(client.target)).to.equal(100_000n);
    });

    it("debería emitir ClientDeposit al depositar", async function () {
      const { bank, client, accounts } = await loadFixture(deployClientFixture);
      await expect(client.connect(accounts[0]).deposit(bank.target, { value: 100_000n }))
        .to.emit(client, "ClientDeposit")
        .withArgs(bank.target, 100_000n);
    });

    it("debería retirar fondos al contrato Client", async function () {
      const { bank, client, accounts } = await loadFixture(clientWithDepositFixture);
      await client.connect(accounts[0]).withdraw(bank.target, 40_000n);
      expect(await bank.balance(client.target)).to.equal(60_000n);
      expect(await ethers.provider.getBalance(client.target)).to.equal(40_000n);
    });

    it("debería emitir ClientWithdraw al retirar", async function () {
      const { bank, client, accounts } = await loadFixture(clientWithDepositFixture);
      await expect(client.connect(accounts[0]).withdraw(bank.target, 40_000n))
        .to.emit(client, "ClientWithdraw")
        .withArgs(bank.target, 40_000n);
    });

    it("debería rechazar withdraw si no es el client", async function () {
      const { bank, client, accounts } = await loadFixture(clientWithDepositFixture);
      await expect(client.connect(accounts[1]).withdraw(bank.target, 1n))
        .to.be.revertedWith("only Client");
    });

    it("debería devolver los fondos al owner con returnFunds", async function () {
      const { bank, client, accounts } = await loadFixture(clientWithDepositFixture);
      await client.connect(accounts[0]).withdraw(bank.target, 40_000n);
      const before = await ethers.provider.getBalance(accounts[0]);
      const tx = await client.connect(accounts[0]).returnFunds();
      const receipt = await tx.wait();
      const gasCost = receipt.gasUsed * receipt.gasPrice;
      const after = await ethers.provider.getBalance(accounts[0]);
      expect(after).to.equal(before + 40_000n - gasCost);
      expect(await ethers.provider.getBalance(client.target)).to.equal(0n);
    });

    it("debería emitir ClientFundsReturned al devolver fondos", async function () {
      const { bank, client, accounts } = await loadFixture(clientWithDepositFixture);
      await client.connect(accounts[0]).withdraw(bank.target, 40_000n);
      await expect(client.connect(accounts[0]).returnFunds())
        .to.emit(client, "ClientFundsReturned")
        .withArgs(accounts[0].address, 40_000n);
    });

  });

});
