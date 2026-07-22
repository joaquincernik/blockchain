import { expect } from "chai";
import hre from "hardhat";

const { ethers, networkHelpers } = await hre.network.create();
const { loadFixture } = networkHelpers;

describe("EventTicket", function () {

  async function deployFixture() {
    const accounts = await ethers.getSigners();
    const [owner, buyer1, buyer2] = accounts;

    const IUAToken = await ethers.getContractFactory("IUAToken");
    const token = await IUAToken.deploy();

    const ticketPrice = 100n * 10n ** 18n;
    const maxTickets = 5n;

    const EventTicket = await ethers.getContractFactory("EventTicket");
    const ticket = await EventTicket.deploy(
      "EventTicket", "ETIX", token.target, ticketPrice, maxTickets
    );

    // Distribuir tokens a los compradores
    await token.transfer(buyer1.address, ticketPrice * 10n);
    await token.transfer(buyer2.address, ticketPrice * 10n);

    return { ticket, token, ticketPrice, maxTickets, owner, buyer1, buyer2 };
  }

  async function deployAndApproveFixture() {
    const ctx = await loadFixture(deployFixture);
    await ctx.token.connect(ctx.buyer1).approve(ctx.ticket.target, ctx.ticketPrice);
    return ctx;
  }

  // ─── Despliegue ──────────────────────────────────────────────────────────────

  describe("Despliegue", function () {

    it("debería configurar el token de pago correctamente", async function () {
      const { ticket, token } = await loadFixture(deployFixture);
      expect(await ticket.paymentToken()).to.equal(token.target);
    });

    it("debería configurar el precio correctamente", async function () {
      const { ticket, ticketPrice } = await loadFixture(deployFixture);
      expect(await ticket.ticketPrice()).to.equal(ticketPrice);
    });

    it("debería configurar el máximo de entradas correctamente", async function () {
      const { ticket, maxTickets } = await loadFixture(deployFixture);
      expect(await ticket.maxTickets()).to.equal(maxTickets);
    });

    it("debería iniciar con cero entradas vendidas", async function () {
      const { ticket } = await loadFixture(deployFixture);
      expect(await ticket.totalMinted()).to.equal(0n);
    });

    it("debería designar al deployer como owner", async function () {
      const { ticket, owner } = await loadFixture(deployFixture);
      expect(await ticket.owner()).to.equal(owner.address);
    });

    it("debería rechazar precio cero", async function () {
      const { token } = await loadFixture(deployFixture);
      const EventTicket = await ethers.getContractFactory("EventTicket");
      await expect(EventTicket.deploy("T", "T", token.target, 0n, 10n))
        .to.be.revertedWith("Precio inválido");
    });

    it("debería rechazar maxTickets cero", async function () {
      const { token, ticketPrice } = await loadFixture(deployFixture);
      const EventTicket = await ethers.getContractFactory("EventTicket");
      await expect(EventTicket.deploy("T", "T", token.target, ticketPrice, 0n))
        .to.be.revertedWith("Debe haber al menos un ticket");
    });

    it("debería rechazar token de pago address(0)", async function () {
      const { ticketPrice } = await loadFixture(deployFixture);
      const EventTicket = await ethers.getContractFactory("EventTicket");
      await expect(EventTicket.deploy("T", "T", ethers.ZeroAddress, ticketPrice, 10n))
        .to.be.revertedWith("Token de pago inválido");
    });

  });

  // ─── buyTicket ───────────────────────────────────────────────────────────────

  describe("buyTicket", function () {

    it("debería acuñar un NFT al comprador", async function () {
      const { ticket, buyer1 } = await loadFixture(deployAndApproveFixture);
      await ticket.connect(buyer1).buyTicket();
      expect(await ticket.ownerOf(1n)).to.equal(buyer1.address);
    });

    it("debería incrementar totalMinted", async function () {
      const { ticket, buyer1 } = await loadFixture(deployAndApproveFixture);
      await ticket.connect(buyer1).buyTicket();
      expect(await ticket.totalMinted()).to.equal(1n);
    });

    it("debería decrementar ticketsRemaining", async function () {
      const { ticket, buyer1, maxTickets } = await loadFixture(deployAndApproveFixture);
      await ticket.connect(buyer1).buyTicket();
      expect(await ticket.ticketsRemaining()).to.equal(maxTickets - 1n);
    });

    it("debería cobrar el precio al comprador", async function () {
      const { ticket, token, buyer1, ticketPrice } = await loadFixture(deployAndApproveFixture);
      const before = await token.balanceOf(buyer1.address);
      await ticket.connect(buyer1).buyTicket();
      expect(await token.balanceOf(buyer1.address)).to.equal(before - ticketPrice);
    });

    it("debería acumular el pago en el contrato", async function () {
      const { ticket, token, buyer1, ticketPrice } = await loadFixture(deployAndApproveFixture);
      await ticket.connect(buyer1).buyTicket();
      expect(await token.balanceOf(ticket.target)).to.equal(ticketPrice);
    });

    it("debería asignar tokenIds consecutivos", async function () {
      const { ticket, token, buyer1, buyer2, ticketPrice } = await loadFixture(deployFixture);
      await token.connect(buyer1).approve(ticket.target, ticketPrice);
      await token.connect(buyer2).approve(ticket.target, ticketPrice);
      await ticket.connect(buyer1).buyTicket();
      await ticket.connect(buyer2).buyTicket();
      expect(await ticket.ownerOf(1n)).to.equal(buyer1.address);
      expect(await ticket.ownerOf(2n)).to.equal(buyer2.address);
    });

    it("debería emitir el evento TicketPurchased", async function () {
      const { ticket, buyer1 } = await loadFixture(deployAndApproveFixture);
      await expect(ticket.connect(buyer1).buyTicket())
        .to.emit(ticket, "TicketPurchased")
        .withArgs(buyer1.address, 1n);
    });

    it("debería rechazar la compra si no hay aprobación de tokens", async function () {
      const { ticket, token, buyer1, ticketPrice } = await loadFixture(deployFixture);
      await expect(ticket.connect(buyer1).buyTicket())
        .to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance");
    });

    it("debería rechazar la compra si el comprador no tiene fondos suficientes", async function () {
      const { ticket, token, ticketPrice } = await loadFixture(deployFixture);
      const accounts = await ethers.getSigners();
      const broke = accounts[5];
      await token.connect(broke).approve(ticket.target, ticketPrice);
      await expect(ticket.connect(broke).buyTicket())
        .to.be.revertedWithCustomError(token, "ERC20InsufficientBalance");
    });

    it("debería rechazar la compra si las entradas están agotadas", async function () {
      const { ticket, token, buyer1, ticketPrice, maxTickets } = await loadFixture(deployFixture);
      await token.connect(buyer1).approve(ticket.target, ticketPrice * maxTickets);
      for (let i = 0n; i < maxTickets; i++) {
        await ticket.connect(buyer1).buyTicket();
      }
      await token.connect(buyer1).approve(ticket.target, ticketPrice);
      await expect(ticket.connect(buyer1).buyTicket())
        .to.be.revertedWith("Entradas agotadas");
    });

  });

  // ─── setTicketPrice ───────────────────────────────────────────────────────────

  describe("setTicketPrice", function () {

    it("debería actualizar el precio", async function () {
      const { ticket } = await loadFixture(deployFixture);
      const newPrice = 200n * 10n ** 18n;
      await ticket.setTicketPrice(newPrice);
      expect(await ticket.ticketPrice()).to.equal(newPrice);
    });

    it("debería emitir TicketPriceUpdated", async function () {
      const { ticket } = await loadFixture(deployFixture);
      const newPrice = 200n * 10n ** 18n;
      await expect(ticket.setTicketPrice(newPrice))
        .to.emit(ticket, "TicketPriceUpdated")
        .withArgs(newPrice);
    });

    it("debería rechazar precio cero", async function () {
      const { ticket } = await loadFixture(deployFixture);
      await expect(ticket.setTicketPrice(0n))
        .to.be.revertedWith("Precio inválido");
    });

    it("debería rechazar el llamado si no es el owner", async function () {
      const { ticket, buyer1 } = await loadFixture(deployFixture);
      await expect(ticket.connect(buyer1).setTicketPrice(1n))
        .to.be.revertedWithCustomError(ticket, "OwnableUnauthorizedAccount");
    });

  });

  // ─── withdraw ────────────────────────────────────────────────────────────────

  describe("withdraw", function () {

    it("debería transferir los fondos acumulados al destinatario", async function () {
      const { ticket, token, buyer1, owner, ticketPrice } = await loadFixture(deployAndApproveFixture);
      await ticket.connect(buyer1).buyTicket();
      const before = await token.balanceOf(owner.address);
      await ticket.withdraw(owner.address);
      expect(await token.balanceOf(owner.address)).to.equal(before + ticketPrice);
      expect(await token.balanceOf(ticket.target)).to.equal(0n);
    });

    it("debería rechazar el retiro si no hay fondos", async function () {
      const { ticket, owner } = await loadFixture(deployFixture);
      await expect(ticket.withdraw(owner.address))
        .to.be.revertedWith("No hay fondos para retirar");
    });

    it("debería rechazar el llamado si no es el owner", async function () {
      const { ticket, buyer1 } = await loadFixture(deployAndApproveFixture);
      await ticket.connect(buyer1).buyTicket();
      await expect(ticket.connect(buyer1).withdraw(buyer1.address))
        .to.be.revertedWithCustomError(ticket, "OwnableUnauthorizedAccount");
    });

  });

  // ─── Transferencia de NFT ────────────────────────────────────────────────────

  describe("Transferencia de NFT", function () {

    it("debería permitir transferir una entrada a otra cuenta", async function () {
      const { ticket, buyer1, buyer2 } = await loadFixture(deployAndApproveFixture);
      await ticket.connect(buyer1).buyTicket();
      await ticket.connect(buyer1).transferFrom(buyer1.address, buyer2.address, 1n);
      expect(await ticket.ownerOf(1n)).to.equal(buyer2.address);
    });

    it("debería actualizar los balances tras una transferencia", async function () {
      const { ticket, buyer1, buyer2 } = await loadFixture(deployAndApproveFixture);
      await ticket.connect(buyer1).buyTicket();
      await ticket.connect(buyer1).transferFrom(buyer1.address, buyer2.address, 1n);
      expect(await ticket.balanceOf(buyer1.address)).to.equal(0n);
      expect(await ticket.balanceOf(buyer2.address)).to.equal(1n);
    });

    it("debería rechazar transferencia de quien no es propietario ni aprobado", async function () {
      const { ticket, buyer1, buyer2 } = await loadFixture(deployAndApproveFixture);
      await ticket.connect(buyer1).buyTicket();
      await expect(ticket.connect(buyer2).transferFrom(buyer1.address, buyer2.address, 1n))
        .to.be.revertedWithCustomError(ticket, "ERC721InsufficientApproval");
    });

  });

});
