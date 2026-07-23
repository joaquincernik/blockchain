import { expect } from "chai";
import hre from "hardhat";
import { HashGenerator, emptyAddress } from "./shared.js";

let ethers;
let networkHelpers;
let accounts;

before(async function () {
  ({ ethers, networkHelpers } = await hre.network.getOrCreate());
  accounts = await ethers.getSigners();
});

const gen = new HashGenerator();

describe("Call for Proposals", function () {
  describe("Inicialización del contrato", function () {
    let closingTime;
    let cfp;
    let callId;

    before(async function () {
      callId = gen.next();
      const latestBlock = await ethers.provider.getBlock("latest");
      closingTime = latestBlock.timestamp + 100;
      const CFP = await ethers.getContractFactory("CFP");
      cfp = await CFP.deploy(callId, BigInt(closingTime), ethers.ZeroAddress, 0n);
    });

    it("no debe haber propuestas", async () => {
      expect(await cfp.proposalCount()).to.equal(0n);
    });

    it("tiene que tener el callId correcto", async () => {
      expect(await cfp.callId()).to.equal(callId);
    });

    it("tiene que tener el tiempo de cierre correcto", async () => {
      expect(await cfp.closingTime()).to.equal(BigInt(closingTime));
    });

    it("debe tener el creador correcto", async () => {
      expect(await cfp.creator()).to.equal(accounts[0].address);
    });
  });

  describe("Inicialización incorrecta del contrato", function () {
    it("debe rechazar tiempos de cierre que están en el pasado", async () => {
      const currentBlock = await ethers.provider.getBlock("latest");
      const CFP = await ethers.getContractFactory("CFP");
      await expect(
        CFP.deploy(gen.next(), BigInt(currentBlock.timestamp), ethers.ZeroAddress, 0n)
      ).to.be.revertedWith(
        "El cierre de la convocatoria no puede estar en el pasado"
      );
    });
  });

  describe("Registro de propuestas", function () {
    let initialBlock;
    let lastBlock;
    let cfp;
    let proposalCount;
    let closingTime;
    const proposals = [];

    before(async function () {
      initialBlock = await ethers.provider.getBlock("latest");
      closingTime = initialBlock.timestamp + 100;
      const CFP = await ethers.getContractFactory("CFP");
      cfp = await CFP.deploy(gen.get(0), BigInt(closingTime), ethers.ZeroAddress, 0n);
      proposalCount = 5 + Math.trunc(Math.random() * 10);
      for (let i = 0; i < proposalCount; i++) {
        const proposal = gen.next();
        await cfp.registerProposal(proposal);
        proposals.push(proposal);
      }
      lastBlock = await ethers.provider.getBlock("latest");
    });

    it("debe devolver la cantidad correcta de propuestas", async () => {
      expect(await cfp.proposalCount()).to.equal(BigInt(proposalCount));
    });

    it("debe devolver todas las propuestas registradas", async () => {
      for (let i = 0; i < proposalCount; i++) {
        expect(await cfp.proposals(i)).to.equal(proposals[i]);
      }
    });

    it("no debe tener propuestas que no han sido registradas", async () => {
      await expect(cfp.proposals(proposalCount)).to.be.rejected;
    });

    it("debe devolver números de bloque plausibles", async () => {
      const initialBlockNumber = BigInt(initialBlock.number);
      const lastBlockNumber = BigInt(lastBlock.number);
      let prevBlockNumber = initialBlockNumber;
      for (let i = 0; i < proposalCount; i++) {
        const proposalData = await cfp.proposalData(proposals[i]);
        const pbn = proposalData.blockNumber;
        expect(pbn >= prevBlockNumber).to.be.true;
        expect(pbn <= lastBlockNumber).to.be.true;
        prevBlockNumber = pbn;
      }
    });

    it("debe devolver información de tiempo correcta", async () => {
      for (let i = 0; i < proposalCount; i++) {
        const proposalData = await cfp.proposalData(proposals[i]);
        const block = await ethers.provider.getBlock(
          Number(proposalData.blockNumber)
        );
        expect(proposalData.timestamp).to.equal(BigInt(block.timestamp));
        expect(await cfp.proposalTimestamp(proposals[i])).to.equal(
          BigInt(block.timestamp)
        );
      }
    });

    it("debe devolver el emisor correcto", async () => {
      for (let i = 0; i < proposalCount; i++) {
        const proposalData = await cfp.proposalData(proposals[i]);
        expect(proposalData.sender).to.equal(accounts[0].address);
      }
    });

    it("debe rechazar propuestas que ya han sido registradas con registerProposal", async () => {
      await expect(cfp.registerProposal(proposals[0])).to.be.revertedWith(
        "La propuesta ya ha sido registrada"
      );
    });

    it("debe permitir que el creador use registerProposalFor", async () => {
      const proposal = gen.next();
      await cfp.registerProposalFor(proposal, accounts[1].address);
      const proposalData = await cfp.proposalData(proposal);
      expect(proposalData.sender).to.equal(accounts[1].address);
    });

    it("debe permitir que quien no es creador pueda usar registerProposal", async () => {
      const proposal = gen.next();
      const sender = accounts[2];
      await cfp.connect(sender).registerProposal(proposal);
      const proposalData = await cfp.proposalData(proposal);
      expect(proposalData.sender).to.equal(sender.address);
    });

    it("debe rechazar propuestas que ya han sido registradas con registerProposalFor", async () => {
      await expect(
        cfp.registerProposalFor(proposals[1], accounts[1].address)
      ).to.be.revertedWith("La propuesta ya ha sido registrada");
    });

    it("debe emitir el evento ProposalRegistered al registrar con registerProposal", async () => {
      const proposal = gen.next();
      const tx = cfp.registerProposal(proposal);
      const receipt = await (await tx).wait();
      const blockNumber = BigInt(receipt.blockNumber);
      await expect(tx)
        .to.emit(cfp, "ProposalRegistered")
        .withArgs(proposal, accounts[0].address, blockNumber);
    });

    it("debe emitir el evento ProposalRegistered al registrar con registerProposalFor", async () => {
      const proposal = gen.next();
      const tx = cfp.registerProposalFor(proposal, accounts[1].address);
      const receipt = await (await tx).wait();
      const blockNumber = BigInt(receipt.blockNumber);
      await expect(tx)
        .to.emit(cfp, "ProposalRegistered")
        .withArgs(proposal, accounts[1].address, blockNumber);
    });

    it("debe devolver información correcta para una propuesta no registrada", async () => {
      const proposal = gen.next();
      const proposalData = await cfp.proposalData(proposal);
      expect(proposalData.blockNumber).to.equal(0n);
      expect(proposalData.timestamp).to.equal(0n);
      expect(proposalData.sender).to.equal(emptyAddress);
      expect(await cfp.proposalTimestamp(proposal)).to.equal(0n);
    });
  });

  describe("Cierre de convocatoria", function () {
    it("debe rechazar propuestas enviadas después del cierre", async () => {
      const latestBlock = await ethers.provider.getBlock("latest");
      const closingTime = latestBlock.timestamp + 10;
      const CFP = await ethers.getContractFactory("CFP");
      const cfp = await CFP.deploy(gen.next(), BigInt(closingTime), ethers.ZeroAddress, 0n);
      await networkHelpers.time.increaseTo(closingTime + 1);
      await expect(cfp.registerProposal(gen.next())).to.be.revertedWith(
        "Convocatoria cerrada"
      );
    });
  });

  describe("Inicialización con garantía", function () {
    it("debe tener garantía si se pasa token y monto", async function () {
      const latestBlock = await ethers.provider.getBlock("latest");
      const closingTime = latestBlock.timestamp + 100;
      const CFPToken = await ethers.getContractFactory("CFPToken");
      const cfpToken = await CFPToken.deploy("Token", "TKN", ethers.parseEther("0.1"));
      const CFP = await ethers.getContractFactory("CFP");
      const cfp = await CFP.deploy(gen.next(), BigInt(closingTime), await cfpToken.getAddress(), ethers.parseEther("10"));
      expect(await cfp.hasGuarantee()).to.be.true;
      expect(await cfp.token()).to.equal(await cfpToken.getAddress());
      expect(await cfp.guaranteeAmount()).to.equal(ethers.parseEther("10"));
    });

    it("debe rechazar token address(0) con monto > 0", async function () {
      const latestBlock = await ethers.provider.getBlock("latest");
      const closingTime = latestBlock.timestamp + 100;
      const CFP = await ethers.getContractFactory("CFP");
      await expect(
        CFP.deploy(gen.next(), BigInt(closingTime), ethers.ZeroAddress, ethers.parseEther("10"))
      ).to.be.revertedWith("Se requiere direccion del token");
    });

    it("debe no tener garantía si token y monto son 0", async function () {
      const latestBlock = await ethers.provider.getBlock("latest");
      const closingTime = latestBlock.timestamp + 100;
      const CFP = await ethers.getContractFactory("CFP");
      const cfp = await CFP.deploy(gen.next(), BigInt(closingTime), ethers.ZeroAddress, 0n);
      expect(await cfp.hasGuarantee()).to.be.false;
    });
  });

  describe("Registro de entrega (delivery)", function () {
    let cfp;
    let closingTime;
    let proposal;

    before(async function () {
      const latestBlock = await ethers.provider.getBlock("latest");
      closingTime = latestBlock.timestamp + 100;
      const CFP = await ethers.getContractFactory("CFP");
      cfp = await CFP.deploy(gen.next(), BigInt(closingTime), ethers.ZeroAddress, 0n);
      proposal = gen.next();
      await cfp.registerProposal(proposal);
      await networkHelpers.time.increaseTo(closingTime + 1);
    });

    it("debe registrar entrega después del cierre", async function () {
      const tx = cfp.registerDelivery(proposal);
      await expect(tx).to.emit(cfp, "DeliveryRegistered");
    });

    it("debe revertir si se intenta registrar entrega antes del cierre", async function () {
      const latestBlock = await ethers.provider.getBlock("latest");
      const ct = latestBlock.timestamp + 100;
      const CFP = await ethers.getContractFactory("CFP");
      const c = await CFP.deploy(gen.next(), BigInt(ct), ethers.ZeroAddress, 0n);
      const p = gen.next();
      await c.registerProposal(p);
      await expect(c.registerDelivery(p)).to.be.revertedWith(
        "Convocatoria aún abierta"
      );
    });

    it("debe revertir si la propuesta no está registrada", async function () {
      const unregisteredProposal = gen.next();
      await expect(cfp.registerDelivery(unregisteredProposal)).to.be.revertedWith(
        "Propuesta no registrada"
      );
    });

    it("debe revertir si la entrega ya fue registrada", async function () {
      await expect(cfp.registerDelivery(proposal)).to.be.revertedWith(
        "Entrega ya registrada"
      );
    });

    it("debe incrementar deliveryCount", async function () {
      const latestBlock = await ethers.provider.getBlock("latest");
      const ct = latestBlock.timestamp + 100;
      const CFP = await ethers.getContractFactory("CFP");
      const c = await CFP.deploy(gen.next(), BigInt(ct), ethers.ZeroAddress, 0n);
      const p1 = gen.next();
      const p2 = gen.next();
      await c.registerProposal(p1);
      await c.registerProposal(p2);
      await networkHelpers.time.increaseTo(ct + 1);
      expect(await c.deliveryCount()).to.equal(0n);
      await c.registerDelivery(p1);
      expect(await c.deliveryCount()).to.equal(1n);
      await c.registerDelivery(p2);
      expect(await c.deliveryCount()).to.equal(2n);
    });

    it("debe devolver la propuesta correcta en deliveries(index)", async function () {
      const latestBlock = await ethers.provider.getBlock("latest");
      const ct = latestBlock.timestamp + 100;
      const CFP = await ethers.getContractFactory("CFP");
      const c = await CFP.deploy(gen.next(), BigInt(ct), ethers.ZeroAddress, 0n);
      const p1 = gen.next();
      const p2 = gen.next();
      await c.registerProposal(p1);
      await c.registerProposal(p2);
      await networkHelpers.time.increaseTo(ct + 1);
      await c.registerDelivery(p1);
      await c.registerDelivery(p2);
      expect(await c.deliveries(0)).to.equal(p1);
      expect(await c.deliveries(1)).to.equal(p2);
    });

    it("debe devolver deliveryData correcto", async function () {
      const latestBlock = await ethers.provider.getBlock("latest");
      const ct = latestBlock.timestamp + 100;
      const CFP = await ethers.getContractFactory("CFP");
      const c = await CFP.deploy(gen.next(), BigInt(ct), ethers.ZeroAddress, 0n);
      const p = gen.next();
      await c.registerProposal(p);
      await networkHelpers.time.increaseTo(ct + 1);
      const tx = await c.registerDelivery(p);
      const receipt = await tx.wait();
      const dd = await c.deliveryData(p);
      expect(dd.sender).to.equal(accounts[0].address);
      expect(dd.blockNumber).to.equal(BigInt(receipt.blockNumber));
      expect(dd.timestamp).to.be.greaterThan(0n);
    });
  });

  describe("Garantía y refund", function () {
    let cfpToken;
    let cfp;
    let closingTime;

    beforeEach(async function () {
      const CFPToken = await ethers.getContractFactory("CFPToken");
      cfpToken = await CFPToken.deploy("Token", "TKN", ethers.parseEther("0.1"));
      const latestBlock = await ethers.provider.getBlock("latest");
      closingTime = latestBlock.timestamp + 100;
      const CFP = await ethers.getContractFactory("CFP");
      cfp = await CFP.deploy(gen.next(), BigInt(closingTime), await cfpToken.getAddress(), ethers.parseEther("5"));
    });

    it("debe transferir tokens al depositar garantía", async function () {
      await cfpToken.connect(accounts[1]).buy({ value: ethers.parseEther("1") });
      await cfpToken.connect(accounts[1]).approve(await cfp.getAddress(), ethers.parseEther("5"));
      await cfp.connect(accounts[1]).depositGuarantee(accounts[1].address);
      expect(await cfpToken.balanceOf(await cfp.getAddress())).to.equal(ethers.parseEther("5"));
      expect(await cfpToken.balanceOf(accounts[1].address)).to.equal(ethers.parseEther("5"));
    });

    it("debe permitir submitProposalWithGuarantee después de depositar", async function () {
      await cfpToken.connect(accounts[1]).buy({ value: ethers.parseEther("1") });
      await cfpToken.connect(accounts[1]).approve(await cfp.getAddress(), ethers.parseEther("5"));
      await cfp.connect(accounts[1]).depositGuarantee(accounts[1].address);
      const proposal = gen.next();
      await cfp.connect(accounts[1]).submitProposalWithGuarantee(proposal);
      const pd = await cfp.proposalData(proposal);
      expect(pd.sender).to.equal(accounts[1].address);
    });

    it("debe revertir submitProposalWithGuarantee si no hay garantía", async function () {
      const latestBlock = await ethers.provider.getBlock("latest");
      const ct = latestBlock.timestamp + 100;
      const CFP = await ethers.getContractFactory("CFP");
      const noGuaranteeCfp = await CFP.deploy(gen.next(), BigInt(ct), ethers.ZeroAddress, 0n);
      await expect(
        noGuaranteeCfp.connect(accounts[1]).submitProposalWithGuarantee(gen.next())
      ).to.be.revertedWith("Este llamado no requiere garantía");
    });

    it("debe emitir CallFinalized al finalizar", async function () {
      await cfpToken.connect(accounts[1]).buy({ value: ethers.parseEther("1") });
      await cfpToken.connect(accounts[1]).approve(await cfp.getAddress(), ethers.parseEther("5"));
      await cfp.connect(accounts[1]).depositGuarantee(accounts[1].address);
      const proposal = gen.next();
      await cfp.connect(accounts[1]).submitProposalWithGuarantee(proposal);
      await networkHelpers.time.increaseTo(closingTime + 1);
      await expect(cfp.finalize([accounts[1].address]))
        .to.emit(cfp, "CallFinalized")
        .withArgs(accounts[0].address, await cfp.callId());
    });

    it("debe revertir finalize si no es el creador", async function () {
      await networkHelpers.time.increaseTo(closingTime + 1);
      await expect(
        cfp.connect(accounts[1]).finalize([accounts[1].address])
      ).to.be.revertedWith("Solo el creador puede finalizar");
    });

    it("debe revertir finalize si ya fue finalizado", async function () {
      await cfpToken.connect(accounts[1]).buy({ value: ethers.parseEther("1") });
      await cfpToken.connect(accounts[1]).approve(await cfp.getAddress(), ethers.parseEther("5"));
      await cfp.connect(accounts[1]).depositGuarantee(accounts[1].address);
      const proposal = gen.next();
      await cfp.connect(accounts[1]).submitProposalWithGuarantee(proposal);
      await networkHelpers.time.increaseTo(closingTime + 1);
      await cfp.finalize([accounts[1].address]);
      await expect(cfp.finalize([accounts[1].address])).to.be.revertedWith(
        "Ya fue finalizado"
      );
    });

    it("debe permitir claimRefund y transferir tokens", async function () {
      await cfpToken.connect(accounts[1]).buy({ value: ethers.parseEther("1") });
      await cfpToken.connect(accounts[1]).approve(await cfp.getAddress(), ethers.parseEther("5"));
      await cfp.connect(accounts[1]).depositGuarantee(accounts[1].address);
      const proposal = gen.next();
      await cfp.connect(accounts[1]).submitProposalWithGuarantee(proposal);
      await networkHelpers.time.increaseTo(closingTime + 1);
      await cfp.finalize([accounts[1].address]);
      expect(await cfp.refundable(accounts[1].address)).to.be.true;
      const balBefore = await cfpToken.balanceOf(accounts[1].address);
      await expect(cfp.connect(accounts[1]).claimRefund())
        .to.emit(cfp, "RefundClaimed")
        .withArgs(accounts[1].address, ethers.parseEther("5"));
      const balAfter = await cfpToken.balanceOf(accounts[1].address);
      expect(balAfter - balBefore).to.equal(ethers.parseEther("5"));
    });

    it("debe revertir claimRefund si no está finalizado", async function () {
      await expect(
        cfp.connect(accounts[1]).claimRefund()
      ).to.be.revertedWith("El llamado no ha sido finalizado");
    });

    it("debe revertir claimRefund si no es refundable", async function () {
      await cfpToken.connect(accounts[1]).buy({ value: ethers.parseEther("1") });
      await cfpToken.connect(accounts[1]).approve(await cfp.getAddress(), ethers.parseEther("5"));
      await cfp.connect(accounts[1]).depositGuarantee(accounts[1].address);
      const proposal = gen.next();
      await cfp.connect(accounts[1]).submitProposalWithGuarantee(proposal);
      await networkHelpers.time.increaseTo(closingTime + 1);
      await cfp.finalize([]);
      await expect(
        cfp.connect(accounts[1]).claimRefund()
      ).to.be.revertedWith("No tienes derecho a devolución");
    });

    it("debe revertir claimRefund si ya fue reclamado", async function () {
      await cfpToken.connect(accounts[1]).buy({ value: ethers.parseEther("1") });
      await cfpToken.connect(accounts[1]).approve(await cfp.getAddress(), ethers.parseEther("5"));
      await cfp.connect(accounts[1]).depositGuarantee(accounts[1].address);
      const proposal = gen.next();
      await cfp.connect(accounts[1]).submitProposalWithGuarantee(proposal);
      await networkHelpers.time.increaseTo(closingTime + 1);
      await cfp.finalize([accounts[1].address]);
      await cfp.connect(accounts[1]).claimRefund();
      await expect(
        cfp.connect(accounts[1]).claimRefund()
      ).to.be.revertedWith("Ya reclamaste la devolución");
    });
  });
});
