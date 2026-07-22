import { expect } from "chai";
import hre from "hardhat";

const { ethers, networkHelpers } = await hre.network.create();
const { loadFixture } = networkHelpers;

function voters(accounts) {
  return accounts.filter((_, i) => i % 2 === 1);
}

function nonVoters(accounts) {
  return accounts.filter((_, i) => i % 2 === 0);
}

async function createBallotAndGetAddress(factory, proposal) {
  const tx = await factory.create(proposal);
  const receipt = await tx.wait();

  for (const log of receipt.logs) {
    try {
      const parsed = factory.interface.parseLog(log);
      if (parsed?.name === "BallotCreated") {
        return parsed.args.ballot;
      }
    } catch {
      // Ignore logs from other contracts or unknown topics.
    }
  }

  throw new Error("BallotCreated event not found");
}

describe("Ballot", function () {
   const proposal = "Asado el domingo";

  async function deployBallotFixture() {
    const accounts = await ethers.getSigners();
    const BallotFactory = await ethers.getContractFactory("BallotFactory");
    const Ballot = await ethers.getContractFactory("Ballot");
    const factory = await BallotFactory.deploy();
    const ballotAddress = await createBallotAndGetAddress(factory, proposal);
    const ballot = Ballot.attach(ballotAddress);
    return { ballot, accounts };
  }

  async function readyToStartVotingFixture() {
    const { ballot, accounts } = await loadFixture(deployBallotFixture);
    for (const voter of voters(accounts)) {
      await ballot.connect(voter).register();
      await ballot.giveRightToVote(voter.address);
    }
    return { ballot, accounts };
  }

  async function votingStartedFixture() {
    const { ballot, accounts } = await loadFixture(readyToStartVotingFixture);
    await ballot.start();
    return { ballot, accounts };
  }

  describe("Inicialización", function () {
    it(`debería devolver la propuesta correcta`, async function () {
      const { ballot } = await loadFixture(deployBallotFixture);
      expect(await ballot.proposal()).to.equal(proposal);
    });

    it("debería tener valores iniciales correctos", async function () {
      const { ballot } = await loadFixture(deployBallotFixture);
      expect(await ballot.started()).to.be.false;
      expect(await ballot.ended()).to.be.false;
      expect(await ballot.numVoters()).to.equal(0);
    });

    it("ambas opciones deberían tener cero votos", async function () {
      const { ballot } = await loadFixture(deployBallotFixture);
      const [yes, no] = await ballot.result();
      expect(yes).to.equal(0);
      expect(no).to.equal(0);
    });
  });

  describe("Antes de comenzar", function () {

    it("Solo el organizador puede dar derecho a votar", async function () {
      const { ballot, accounts } = await loadFixture(deployBallotFixture);
      await expect(
        ballot.connect(accounts[1]).giveRightToVote(accounts[0].address)
      ).to.be.revertedWith("Solo el organizador puede realizar esta acción");
    });

    it('solo se puede dar derecho a votar a votantes registrados', async function () {
      const { ballot, accounts } = await loadFixture(deployBallotFixture);
      for (const account of accounts) {
        await expect(
          ballot.giveRightToVote(account.address)
        ).to.be.revertedWith("El votante no se ha registrado");
      }
    });

    it('debería permitir registrarse', async function () {
      const { ballot, accounts } = await loadFixture(deployBallotFixture);
      let index = 0;
      for (const account of accounts) {
        await ballot.connect(account).register();
        expect(await ballot.isRegistered(account.address)).to.be.true;
        expect(await ballot.requests(index)).to.equal(account.address);
        expect(await ballot.numPending()).to.equal(index + 1);
        index++;
      }
      expect(await ballot.numPending()).to.equal(accounts.length);
    });

    it('debería asignar el derecho a votar correctamente', async function () {
      const { ballot, accounts } = await loadFixture(deployBallotFixture);
      for (const account of accounts) {
        await ballot.connect(account).register();
      }
      let index = 0;
      let pending = accounts.length;
      for (const account of voters(accounts)) {
        expect(await ballot.canVote(account.address)).to.be.false;
        await ballot.giveRightToVote(account.address);
        expect(await ballot.canVote(account.address)).to.be.true;
        expect(await ballot.voterAddress(index)).to.equal(account.address);
        expect(await ballot.numVoters()).to.equal(index + 1);
        expect(await ballot.numPending()).to.equal(--pending);
        index++;
      }
      expect(await ballot.numVoters()).to.equal(voters(accounts).length);
    });

    it('no debería permitir votar antes del comienzo', async function () {
      const { ballot, accounts } = await loadFixture(readyToStartVotingFixture);
      // Intentar votar antes de que la votación comience
      for (const voter of voters(accounts)) {
        await expect(
          ballot.connect(voter).vote(true)
        ).to.be.revertedWith("La votación no ha comenzado");
      }
    });

    it('no debería permitir terminar antes del inicio', async function () {
      const { ballot } = await loadFixture(deployBallotFixture);
      // Intentar terminar antes de que la votación comience
      await expect(ballot.end()).to.be.revertedWith("La votación no ha comenzado");
    });

    it('Solo el organizador puede comenzar la votación', async function () {
      const { ballot, accounts } = await loadFixture(deployBallotFixture);
      // Intentar comenzar la votación desde una cuenta que no es el organizador
      await expect(
        ballot.connect(accounts[1]).start()
      ).to.be.revertedWith("Solo el organizador puede realizar esta acción");
    });

    it("debe emitir el evento VotingStarted al comenzar", async function () {
      const { ballot } = await loadFixture(readyToStartVotingFixture);
      await expect(ballot.start())
        .to.emit(ballot, "VotingStarted")
    });

    it("el evento VotingStarted debería tener los argumentos correctos", async function () {
      const { ballot } = await loadFixture(readyToStartVotingFixture);
      const numVoters = await ballot.numVoters();
      const tx = await ballot.start();
      // Extraer el bloque del evento
      const receipt = await tx.wait();
      const blockNumber = receipt.blockNumber;
      await expect(tx)
        .to.emit(ballot, "VotingStarted")
        .withArgs(blockNumber, numVoters);
    });
  });

  describe("Votación", function () {

    it(`debería devolver la propuesta correcta`, async function () {
      const { ballot } = await loadFixture(votingStartedFixture);
      expect(await ballot.proposal()).to.equal(proposal);
    });

    it("debería tener valores iniciales correctos", async function () {
      const { ballot, accounts } = await loadFixture(votingStartedFixture);
      expect(await ballot.started()).to.be.true;
      expect(await ballot.ended()).to.be.false;
      expect(await ballot.numVoters()).to.equal(voters(accounts).length);
    });

    it("ambas opciones deberían tener cero votos", async function () {
      const { ballot } = await loadFixture(votingStartedFixture);
      const [yes, no] = await ballot.result();
      expect(yes).to.equal(0);
      expect(no).to.equal(0);
    });

    it('no debería permitir comenzar nuevamente', async function () {
      const { ballot } = await loadFixture(votingStartedFixture);
      await expect(ballot.start()).to.be.revertedWith("La votación ya ha comenzado");
    });

    it("no debería permitir agregar votantes", async function () {
      const { ballot, accounts } = await loadFixture(votingStartedFixture);
      // Intentar agregar un votante después de que la votación ha comenzado
      await expect(
        ballot.giveRightToVote(nonVoters(accounts)[0].address)
      ).to.be.revertedWith("La votación ya ha comenzado");
      expect(await ballot.numVoters()).to.equal(voters(accounts).length);
    });

    it("debería informar adecuadamente quienes pueden votar", async function () {
      const { ballot, accounts } = await loadFixture(votingStartedFixture);
      for (const voter of voters(accounts)) {
        expect(await ballot.canVote(voter.address)).to.equal(true);
      }
      for (const account of nonVoters(accounts)) {
        expect(await ballot.canVote(account.address)).to.equal(false);
      }
    });

    it("debería rechazar votos de cuentas no registradas", async function () {
      const { ballot, accounts } = await loadFixture(votingStartedFixture);
      for (const nonVoter of nonVoters(accounts)) {
        await expect(
          ballot.connect(nonVoter).vote(true)
        ).to.be.revertedWith("No tiene derecho a votar");
      }
    });

    it('debería registrar el voto correctamente', async function () {
      const { ballot, accounts } = await loadFixture(votingStartedFixture);
      // Votar alternando entre las dos opciones
      // y verificar que se registren correctamente
      // y que se actualicen los contadores de votos
      // y que se actualice el estado de votación
      let option = false;
      const votes = { true: 0, false: 0 };
      const authorizedVoters = voters(accounts);
      for (const voter of authorizedVoters) {
        await ballot.connect(voter).vote(option);
        votes[option] += 1;
        expect(await ballot.votedFor(voter.address)).to.equal(option);
        expect(await ballot.hasVoted(voter.address)).to.be.true;
        const [yes, no] = await ballot.result();
        expect(yes).to.equal(votes[true]);
        expect(no).to.equal(votes[false]);
        option = !option; // Alternar la opción para el siguiente voto
      }
    });


    it('debería rechazar el doble voto', async function () {
      const { ballot, accounts } = await loadFixture(votingStartedFixture);
      // Intentar votar nuevamente con la misma cuenta
      for (const voter of voters(accounts)) {
        await ballot.connect(voter).vote(true);
        await expect(
          ballot.connect(voter).vote(true)
        ).to.be.revertedWith("El votante ya votó");
      }
    });

    it('no debería devolver el voto de quienes no han votado', async function () {
      const { ballot, accounts } = await loadFixture(votingStartedFixture);
      // Intentar obtener el voto de quienes no han votado
      // y verificar que se rechace la consulta
      for (const voter of nonVoters(accounts)) {
        await expect(
          ballot.votedFor(voter.address)
        ).to.be.revertedWith("El votante aún no ha votado");
      }
    });

    it("debería informar adecuadamente quienes han votado", async function () {
      const { ballot, accounts } = await loadFixture(votingStartedFixture);

      for (const voter of voters(accounts)) {
        expect(await ballot.hasVoted(voter.address)).to.equal(false);
        await ballot.connect(voter).vote(true);
        expect(await ballot.hasVoted(voter.address)).to.equal(true);
      }
    });

    it('Solo el organizador puede terminar la votación', async function () {
      const { ballot, accounts } = await loadFixture(votingStartedFixture);
      // Intentar terminar la votación desde una cuenta que no es el organizador  
      await expect(
        ballot.connect(accounts[1]).end()
      ).to.be.revertedWith("Solo el organizador puede realizar esta acción");
    });

    it("debe emitir el evento VotingEnded al terminar", async function () {
      const { ballot } = await loadFixture(votingStartedFixture);
      const [yes, no] = await ballot.result();
      const tx = await ballot.end();
      const receipt = await tx.wait();
      const blockNumber = receipt.blockNumber;
      await expect(tx)
        .to.emit(ballot, "VotingEnded")
        .withArgs(blockNumber, yes, no);
    });
  });

  describe("Después de finalizar", function () {

    it('no debería permitir comenzar de nuevo', async function () {
      const { ballot } = await loadFixture(votingStartedFixture);
      await ballot.end();
      await expect(ballot.start()).to.be.revert(ethers);
    });

    it('no debería permitir terminar de nuevo', async function () {
      const { ballot } = await loadFixture(votingStartedFixture);
      await ballot.end();
      await expect(ballot.end()).to.be.revertedWith("La votación ya ha terminado");
    });

    it("no debería permitir agregar votantes", async function () {
      const { ballot, accounts } = await loadFixture(votingStartedFixture);
      await ballot.end();
      for (const nonVoter of nonVoters(accounts)) {
        await expect(
          ballot.giveRightToVote(nonVoter.address)
        ).to.be.revertedWith(/La votación ya ha (comenzado|terminado)/);
      }
      expect(await ballot.numVoters()).to.equal(voters(accounts).length);
    });

    it('no debería permitir votar después de terminar', async function () {
      const { ballot, accounts } = await loadFixture(votingStartedFixture);
      await ballot.end();
      for (const voter of voters(accounts)) {
        await expect(
          ballot.connect(voter).vote(true)
        ).to.be.revertedWith("La votación ya ha terminado");
      }
    });
  });
});
