import { expect } from "chai";
import hre from "hardhat";
import { namehash, keccak256, toUtf8Bytes, ZeroHash } from "ethers";

const { ethers, networkHelpers } = await hre.network.create();
const { loadFixture } = networkHelpers;

function labelHash(label) {
  return keccak256(toUtf8Bytes(label));
}

const ZERO_ADDR = "0x0000000000000000000000000000000000000000";

// ─── Fixtures ─────────────────────────────────────────────────────────────────

async function deployENSFixture() {
  const [owner, alice, bob, carol] = await ethers.getSigners();

  const registry         = await (await ethers.getContractFactory("ENSRegistry")).deploy();
  const registrar        = await (await ethers.getContractFactory("FIFSRegistrar")).deploy(registry.target, namehash("test"));
  const reverseRegistrar = await (await ethers.getContractFactory("ReverseRegistrar")).deploy(registry.target);
  const resolver         = await (await ethers.getContractFactory("PublicResolver")).deploy(registry.target);
  const demo             = await (await ethers.getContractFactory("ENSDemo")).deploy(registry.target);

  // TLD .test → FIFSRegistrar
  await registry.setSubnodeOwner(ZeroHash, labelHash("test"), registrar.target);

  // root → "reverse" (owner) → "addr.reverse" (ReverseRegistrar)
  await registry.setSubnodeOwner(ZeroHash, labelHash("reverse"), owner.address);
  await registry.setSubnodeOwner(namehash("reverse"), labelHash("addr"), reverseRegistrar.target);

  // Resolutor por defecto del ReverseRegistrar
  await reverseRegistrar.setDefaultResolver(resolver.target);

  return { registry, resolver, registrar, reverseRegistrar, demo, owner, alice, bob, carol };
}

async function deployWithAliceFixture() {
  const ctx = await loadFixture(deployENSFixture);
  const { registry, resolver, registrar, reverseRegistrar, alice } = ctx;

  const aliceNode = namehash("alice.test");
  await registrar.register(labelHash("alice"), alice.address);
  await registry.connect(alice).setResolver(aliceNode, resolver.target);
  await resolver.connect(alice).setAddr(aliceNode, alice.address);
  await resolver.connect(alice).setText(aliceNode, "url", "https://alice.example.com");
  await reverseRegistrar.connect(alice).setName("alice.test");

  return { ...ctx, aliceNode };
}

// ─── ENSRegistry ─────────────────────────────────────────────────────────────

describe("ENSRegistry", function () {

  it("el nodo raíz pertenece al deployer", async function () {
    const { registry, owner } = await loadFixture(deployENSFixture);
    expect(await registry.owner(ZeroHash)).to.equal(owner.address);
  });

  it("setSubnodeOwner asigna la propiedad de un subdominio", async function () {
    const { registry, registrar } = await loadFixture(deployENSFixture);
    expect(await registry.owner(namehash("test"))).to.equal(registrar.target);
  });

  it("sólo el propietario puede modificar un nodo", async function () {
    const { registry, alice } = await loadFixture(deployENSFixture);
    await expect(
      registry.connect(alice).setSubnodeOwner(ZeroHash, labelHash("test"), alice.address)
    ).to.be.revertedWith("ENS: no autorizado");
  });

  it("un operador aprobado puede modificar nodos del propietario", async function () {
    const { registry, owner, alice } = await loadFixture(deployENSFixture);
    await registry.setApprovalForAll(alice.address, true);
    await registry.connect(alice).setSubnodeOwner(ZeroHash, labelHash("nuevo"), alice.address);
    expect(await registry.owner(namehash("nuevo"))).to.equal(alice.address);
  });

  it("setResolver configura el resolutor de un nodo", async function () {
    const { registry, resolver, registrar, alice } = await loadFixture(deployENSFixture);
    const aliceNode = namehash("alice.test");
    await registrar.register(labelHash("alice"), alice.address);
    await registry.connect(alice).setResolver(aliceNode, resolver.target);
    expect(await registry.resolver(aliceNode)).to.equal(resolver.target);
  });

  it("setTTL configura el TTL de un nodo", async function () {
    const { registry, registrar, alice } = await loadFixture(deployENSFixture);
    const aliceNode = namehash("alice.test");
    await registrar.register(labelHash("alice"), alice.address);
    await registry.connect(alice).setTTL(aliceNode, 3600n);
    expect(await registry.ttl(aliceNode)).to.equal(3600n);
  });

  it("recordExists retorna false para nodos no registrados", async function () {
    const { registry } = await loadFixture(deployENSFixture);
    expect(await registry.recordExists(namehash("nobody.test"))).to.equal(false);
  });

});

// ─── FIFSRegistrar ────────────────────────────────────────────────────────────

describe("FIFSRegistrar", function () {

  it("register asigna el subdominio al propietario indicado", async function () {
    const { registry, registrar, alice } = await loadFixture(deployENSFixture);
    await registrar.register(labelHash("alice"), alice.address);
    expect(await registry.owner(namehash("alice.test"))).to.equal(alice.address);
  });

  it("el primero en registrar obtiene el nombre (FIFS)", async function () {
    const { registrar, alice, bob } = await loadFixture(deployENSFixture);
    await registrar.register(labelHash("alice"), alice.address);
    await expect(
      registrar.register(labelHash("alice"), bob.address)
    ).to.be.revertedWith("FIFSRegistrar: nombre ya registrado");
  });

  it("el propietario puede transferir su propio nombre volviendo a registrar", async function () {
    const { registry, registrar, alice, bob } = await loadFixture(deployENSFixture);
    await registrar.register(labelHash("alice"), alice.address);
    await registrar.connect(alice).register(labelHash("alice"), bob.address);
    expect(await registry.owner(namehash("alice.test"))).to.equal(bob.address);
  });

  it("se pueden registrar múltiples nombres distintos", async function () {
    const { registry, registrar, alice, bob } = await loadFixture(deployENSFixture);
    await registrar.register(labelHash("alice"), alice.address);
    await registrar.register(labelHash("bob"), bob.address);
    expect(await registry.owner(namehash("alice.test"))).to.equal(alice.address);
    expect(await registry.owner(namehash("bob.test"))).to.equal(bob.address);
  });

});

// ─── PublicResolver ───────────────────────────────────────────────────────────

describe("PublicResolver", function () {

  it("addr() retorna la dirección registrada", async function () {
    const { resolver, aliceNode, alice } = await loadFixture(deployWithAliceFixture);
    expect(await resolver.addr(aliceNode)).to.equal(alice.address);
  });

  it("addr() retorna address(0) si no hay registro", async function () {
    const { resolver } = await loadFixture(deployWithAliceFixture);
    expect(await resolver.addr(namehash("nobody.test"))).to.equal(ZERO_ADDR);
  });

  it("text() retorna el registro de texto", async function () {
    const { resolver, aliceNode } = await loadFixture(deployWithAliceFixture);
    expect(await resolver.text(aliceNode, "url")).to.equal("https://alice.example.com");
  });

  it("text() retorna cadena vacía si la clave no existe", async function () {
    const { resolver, aliceNode } = await loadFixture(deployWithAliceFixture);
    expect(await resolver.text(aliceNode, "twitter")).to.equal("");
  });

  it("sólo el propietario del nodo puede modificar registros", async function () {
    const { resolver, aliceNode, bob } = await loadFixture(deployWithAliceFixture);
    await expect(
      resolver.connect(bob).setAddr(aliceNode, bob.address)
    ).to.be.revertedWith("PublicResolver: no autorizado");
  });

  it("un operador aprobado puede modificar registros del propietario", async function () {
    const { resolver, aliceNode, alice, carol } = await loadFixture(deployWithAliceFixture);
    await resolver.connect(alice).setApprovalForAll(carol.address, true);
    await resolver.connect(carol).setAddr(aliceNode, carol.address);
    expect(await resolver.addr(aliceNode)).to.equal(carol.address);
  });

});

// ─── ReverseRegistrar ────────────────────────────────────────────────────────

describe("ReverseRegistrar", function () {

  it("el nodo addr.reverse pertenece al ReverseRegistrar", async function () {
    const { registry, reverseRegistrar } = await loadFixture(deployENSFixture);
    expect(await registry.owner(namehash("addr.reverse"))).to.equal(reverseRegistrar.target);
  });

  it("setName crea el nodo inverso para la dirección del llamante", async function () {
    const { registry, reverseRegistrar, alice } = await loadFixture(deployENSFixture);
    await reverseRegistrar.connect(alice).setName("alice.test");
    const reverseNode = namehash(alice.address.slice(2).toLowerCase() + ".addr.reverse");
    expect(await registry.resolver(reverseNode)).to.not.equal(ZERO_ADDR);
  });

  it("el nombre inverso queda registrado en el resolutor", async function () {
    const { registry, resolver, reverseRegistrar, alice } = await loadFixture(deployENSFixture);
    await reverseRegistrar.connect(alice).setName("alice.test");
    const reverseNode = namehash(alice.address.slice(2).toLowerCase() + ".addr.reverse");
    expect(await resolver.name(reverseNode)).to.equal("alice.test");
  });

  it("falla si no hay resolutor por defecto configurado", async function () {
    const [, , , , carol] = await ethers.getSigners();
    const registry2         = await (await ethers.getContractFactory("ENSRegistry")).deploy();
    const reverseRegistrar2 = await (await ethers.getContractFactory("ReverseRegistrar")).deploy(registry2.target);
    await registry2.setSubnodeOwner(ZeroHash, labelHash("reverse"), (await ethers.getSigners())[0].address);
    await registry2.setSubnodeOwner(namehash("reverse"), labelHash("addr"), reverseRegistrar2.target);
    await expect(
      reverseRegistrar2.connect(carol).setName("carol.test")
    ).to.be.revertedWith("ReverseRegistrar: sin resolutor");
  });

});

// ─── ENSDemo (consumo de ENS desde un contrato) ───────────────────────────────

describe("ENSDemo", function () {

  it("resolve() retorna la dirección de alice.test", async function () {
    const { demo, aliceNode, alice } = await loadFixture(deployWithAliceFixture);
    expect(await demo.resolve(aliceNode)).to.equal(alice.address);
  });

  it("resolve() retorna address(0) para un nombre sin resolutor", async function () {
    const { demo } = await loadFixture(deployWithAliceFixture);
    expect(await demo.resolve(namehash("nobody.test"))).to.equal(ZERO_ADDR);
  });

  it("ownerOf() retorna el propietario de alice.test", async function () {
    const { demo, aliceNode, alice } = await loadFixture(deployWithAliceFixture);
    expect(await demo.ownerOf(aliceNode)).to.equal(alice.address);
  });

  it("ownerOf() retorna address(0) para un nodo no registrado", async function () {
    const { demo } = await loadFixture(deployWithAliceFixture);
    expect(await demo.ownerOf(namehash("nobody.test"))).to.equal(ZERO_ADDR);
  });

});

// ─── namehash (propiedades del algoritmo) ─────────────────────────────────────

describe("namehash", function () {

  it("el nodo raíz es ZeroHash", function () {
    expect(ZeroHash).to.equal("0x0000000000000000000000000000000000000000000000000000000000000000");
  });

  it("nombres distintos producen nodos distintos", function () {
    expect(namehash("alice.test")).to.not.equal(namehash("bob.test"));
  });

  it("namehash es determinístico", function () {
    expect(namehash("alice.test")).to.equal(namehash("alice.test"));
  });

  it("los subnombres no colisionan con el padre", function () {
    expect(namehash("alice.test")).to.not.equal(namehash("test"));
  });

});
