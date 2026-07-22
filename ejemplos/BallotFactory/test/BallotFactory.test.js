import { expect } from "chai";
import hre from "hardhat";

const { ethers, networkHelpers } = await hre.network.create();
const { loadFixture } = networkHelpers;

function randint(upperBound) {
  return Math.floor(Math.random() * upperBound);
}

function choice(array) {
  return array[randint(array.length)];
}

async function createBallotAndGetAddress(factory, account, proposal) {
  const tx = await factory.connect(account).create(proposal);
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

describe("BallotFactory", function () {
  const MULTIPLIER = 5;

  async function deployBallotFactoryFixture() {
    const accounts = await ethers.getSigners();
    const BallotFactory = await ethers.getContractFactory("BallotFactory");
    const factory = await BallotFactory.deploy();
    return { factory, accounts };
  }

  async function createBallotsFixture() {
    const { factory, accounts } = await loadFixture(deployBallotFactoryFixture);
    const Ballot = await ethers.getContractFactory("Ballot");
    let ballots = {};
    const ballotCount = MULTIPLIER * accounts.length;
    for (let i = 0; i < ballotCount; i++) {
      const account = choice(accounts);
      const proposal = account.address + i;
      const ballotAddress = await createBallotAndGetAddress(factory, account, proposal);
      const ballot = Ballot.attach(ballotAddress);
      if (ballots[account.address]) {
        ballots[account.address].push(ballot);
      } else {
        ballots[account.address] = [ballot];
      }
    }
    return { factory, accounts, ballots };
  }

  describe("Creación", function () {

    it("debería tener valores iniciales correctos", async function () {
      const { factory } = await loadFixture(deployBallotFactoryFixture);
      expect(await factory.createdCount()).to.equal(0);
      expect(await factory.runningCount()).to.equal(0);
      expect(await factory.endedCount()).to.equal(0);
    });

    it("debería conocer el número de votaciones creadas", async function () {
      const { factory, accounts } = await loadFixture(createBallotsFixture);
      expect(await factory.createdCount()).to.equal(MULTIPLIER * accounts.length);
    });

    it("debería saber cuantas votaciones creó cada cuenta", async function () {
      const { factory, accounts, ballots } = await loadFixture(createBallotsFixture);
      for (const account of accounts) {
        expect(await factory.createdByCount(account.address)).to.equal(ballots[account.address] ? ballots[account.address].length : 0);;
      }
    });

    it("debería saber que votaciones creó cada cuenta", async function () {
      const { factory, accounts, ballots } = await loadFixture(createBallotsFixture);
      for (const account of accounts) {
        if (ballots[account.address]) {
          for (let i = 0; i < ballots[account.address].length; i++) {
            const ballot = ballots[account.address][i];
            const address = await factory.createdBy(account.address, i);
            expect(address).to.equal(ballot);
          }
        }
      }
    });
  });
  describe("Votación", async function () {
    const { factory, accounts, ballots } = await loadFixture(createBallotsFixture);
    const ballotCount = MULTIPLIER * accounts.length;
    let createdCount = ballotCount;
    let runningCount = 0;
    let endedCount = 0;
    let testBallots = 0;
    let testAccount;

    it(`debería haber una cuenta con al menos ${MULTIPLIER} votaciones`, async function () {
      while (testBallots < MULTIPLIER) {
        testAccount = choice(accounts);
        if (ballots[testAccount.address]) {
          testBallots = ballots[testAccount.address].length;
        }
      }
      expect(testBallots).to.be.at.least(MULTIPLIER);
    });

    it("debería reconocer los inicios de votación", async function () {

      for (let i = 0; i < ballots[testAccount.address].length; i++) {
        const ballot = ballots[testAccount.address][i];
        await ballot.connect(testAccount).start();
        createdCount--;
        runningCount++;

        expect(await factory.createdCount()).to.equal(createdCount);
        expect(await factory.runningCount()).to.equal(runningCount);
        expect(await factory.running(i)).to.equal(ballot.target);
      }
    });

    it("debería reconocer los fines de votación", async function () {
  
      for (let i = 0; i < ballots[testAccount.address].length; i++) {
        const ballot = ballots[testAccount.address][i];
        await ballot.connect(testAccount).end();
        runningCount--;
        endedCount++;

        expect(await factory.createdCount()).to.equal(createdCount);
        expect(await factory.runningCount()).to.equal(runningCount);
        expect(await factory.endedCount()).to.equal(endedCount);
        expect(await factory.ended(i)).to.equal(ballot.target);
      }
    });
  });

  describe("Cobertura", function () {
    async function deterministicBallotsFixture() {
      const { factory, accounts } = await loadFixture(deployBallotFactoryFixture);
      const Ballot = await ethers.getContractFactory("Ballot");

      const creatorA = accounts[0];
      const creatorB = accounts[1];
      const creatorWithoutBallots = accounts[2];

      const ballotA1Address = await createBallotAndGetAddress(factory, creatorA, "A1");
      const ballotB1Address = await createBallotAndGetAddress(factory, creatorB, "B1");
      const ballotA2Address = await createBallotAndGetAddress(factory, creatorA, "A2");

      return {
        factory,
        creatorA,
        creatorB,
        creatorWithoutBallots,
        ballotA1: Ballot.attach(ballotA1Address),
        ballotB1: Ballot.attach(ballotB1Address),
        ballotA2: Ballot.attach(ballotA2Address),
      };
    }

    it("debería revertir en lastBy si la cuenta no tiene votaciones", async function () {
      const { factory, creatorWithoutBallots } = await loadFixture(deterministicBallotsFixture);

      await expect(factory.lastBy(creatorWithoutBallots.address)).to.be.revertedWith(
        "No hay votaciones registradas para esa cuenta"
      );
    });

    it("debería devolver la última votación creada por una cuenta", async function () {
      const { factory, creatorA, ballotA2 } = await loadFixture(deterministicBallotsFixture);

      expect(await factory.lastBy(creatorA.address)).to.equal(ballotA2.target);
    });

    it("debería reindexar al iniciar una votación que no está al final de created", async function () {
      const { factory, ballotA1, ballotA2, creatorA } = await loadFixture(deterministicBallotsFixture);

      await ballotA1.connect(creatorA).start();

      expect(await factory.createdCount()).to.equal(2);
      expect(await factory.runningCount()).to.equal(1);
      expect(await factory.created(0)).to.equal(ballotA2.target);
      expect(await factory.running(0)).to.equal(ballotA1.target);
    });

    it("debería reindexar running al finalizar una votación que no está al final", async function () {
      const { factory, ballotA1, ballotB1, creatorA, creatorB } = await loadFixture(deterministicBallotsFixture);

      await ballotA1.connect(creatorA).start();
      await ballotB1.connect(creatorB).start();
      await ballotA1.connect(creatorA).end();

      expect(await factory.runningCount()).to.equal(1);
      expect(await factory.endedCount()).to.equal(1);
      expect(await factory.running(0)).to.equal(ballotB1.target);
      expect(await factory.ended(0)).to.equal(ballotA1.target);
    });
  });
});
