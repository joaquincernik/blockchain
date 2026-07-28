import { expect } from "chai";
import hre from "hardhat";
import { namehash as ensNamehash, keccak256, toUtf8Bytes, ZeroHash } from "ethers";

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
  const registrar        = await (await ethers.getContractFactory("FIFSRegistrar")).deploy(registry.target, ensNamehash("cfp"));
  const reverseRegistrar = await (await ethers.getContractFactory("ReverseRegistrar")).deploy(registry.target);
  const resolver         = await (await ethers.getContractFactory("PublicResolver")).deploy(registry.target);

  // TLD .cfp → FIFSRegistrar
  await registry.setSubnodeOwner(ZeroHash, labelHash("cfp"), registrar.target);

  // root → "reverse" (owner) → "addr.reverse" (ReverseRegistrar)
  await registry.setSubnodeOwner(ZeroHash, labelHash("reverse"), owner.address);
  await registry.setSubnodeOwner(ensNamehash("reverse"), labelHash("addr"), reverseRegistrar.target);

  // Resolutor por defecto del ReverseRegistrar
  await reverseRegistrar.setDefaultResolver(resolver.target);

  return { registry, resolver, registrar, reverseRegistrar, owner, alice, bob, carol };
}

async function deployWithAliceFixture() {
  const ctx = await loadFixture(deployENSFixture);
  const { registry, resolver, registrar, reverseRegistrar, alice } = ctx;

  const aliceNode = ensNamehash("alice.cfp");
  await registrar.register(labelHash("alice"), alice.address);
  await registry.connect(alice).setResolver(aliceNode, resolver.target);
  await resolver.connect(alice).setAddr(aliceNode, alice.address);
  await resolver.connect(alice).setText(aliceNode, "url", "https://alice.example.com");
  await resolver.connect(alice).setName(aliceNode, "alice.cfp");
  await reverseRegistrar.connect(alice).setName("alice.cfp");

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
    expect(await registry.owner(ensNamehash("cfp"))).to.equal(registrar.target);
  });

  it("sólo el propietario puede modificar un nodo", async function () {
    const { registry, alice } = await loadFixture(deployENSFixture);
    await expect(
      registry.connect(alice).setSubnodeOwner(ZeroHash, labelHash("cfp"), alice.address)
    ).to.be.revertedWith("ENS: no autorizado");
  });

  it("un operador aprobado puede modificar nodos del propietario", async function () {
    const { registry, owner, alice } = await loadFixture(deployENSFixture);
    await registry.setApprovalForAll(alice.address, true);
    await registry.connect(alice).setSubnodeOwner(ZeroHash, labelHash("nuevo"), alice.address);
    expect(await registry.owner(ensNamehash("nuevo"))).to.equal(alice.address);
  });

  it("setResolver configura el resolutor de un nodo", async function () {
    const { registry, resolver, registrar, alice } = await loadFixture(deployENSFixture);
    const aliceNode = ensNamehash("alice.cfp");
    await registrar.register(labelHash("alice"), alice.address);
    await registry.connect(alice).setResolver(aliceNode, resolver.target);
    expect(await registry.resolver(aliceNode)).to.equal(resolver.target);
  });

  it("setTTL configura el TTL de un nodo", async function () {
    const { registry, registrar, alice } = await loadFixture(deployENSFixture);
    const aliceNode = ensNamehash("alice.cfp");
    await registrar.register(labelHash("alice"), alice.address);
    await registry.connect(alice).setTTL(aliceNode, 3600n);
    expect(await registry.ttl(aliceNode)).to.equal(3600n);
  });

  it("recordExists retorna false para nodos no registrados", async function () {
    const { registry } = await loadFixture(deployENSFixture);
    expect(await registry.recordExists(ensNamehash("nobody.cfp"))).to.equal(false);
  });

  it("setSubnodeRecord crea un subnodo con owner, resolver y TTL", async function () {
    const { registry, resolver, alice } = await loadFixture(deployENSFixture);
    const label = labelHash("subrecord");
    const subnode = ethers.keccak256(ethers.concat([ZeroHash, label]));
    await registry.setSubnodeRecord(ZeroHash, label, alice.address, resolver.target, 3600);

    expect(await registry.owner(subnode)).to.equal(alice.address);
    expect(await registry.resolver(subnode)).to.equal(resolver.target);
    expect(await registry.ttl(subnode)).to.equal(3600n);
  });

});

// ─── FIFSRegistrar ────────────────────────────────────────────────────────────

describe("FIFSRegistrar", function () {

  it("register asigna el subdominio al propietario indicado", async function () {
    const { registry, registrar, alice } = await loadFixture(deployENSFixture);
    await registrar.register(labelHash("alice"), alice.address);
    expect(await registry.owner(ensNamehash("alice.cfp"))).to.equal(alice.address);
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
    expect(await registry.owner(ensNamehash("alice.cfp"))).to.equal(bob.address);
  });

  it("se pueden registrar múltiples nombres distintos", async function () {
    const { registry, registrar, alice, bob } = await loadFixture(deployENSFixture);
    await registrar.register(labelHash("alice"), alice.address);
    await registrar.register(labelHash("bob"), bob.address);
    expect(await registry.owner(ensNamehash("alice.cfp"))).to.equal(alice.address);
    expect(await registry.owner(ensNamehash("bob.cfp"))).to.equal(bob.address);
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
    expect(await resolver.addr(ensNamehash("nobody.cfp"))).to.equal(ZERO_ADDR);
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

  it("setName() registra el nombre canónico", async function () {
    const { resolver, aliceNode } = await loadFixture(deployWithAliceFixture);
    expect(await resolver.name(aliceNode)).to.equal("alice.cfp");
  });

});

// ─── ReverseRegistrar ────────────────────────────────────────────────────────

describe("ReverseRegistrar", function () {

  it("el nodo addr.reverse pertenece al ReverseRegistrar", async function () {
    const { registry, reverseRegistrar } = await loadFixture(deployENSFixture);
    expect(await registry.owner(ensNamehash("addr.reverse"))).to.equal(reverseRegistrar.target);
  });

  it("setName crea el nodo inverso para la dirección del llamante", async function () {
    const { registry, resolver, registrar, reverseRegistrar, alice } = await loadFixture(deployENSFixture);
    const aliceNode = ensNamehash("alice.cfp");
    await registrar.register(labelHash("alice"), alice.address);
    await registry.connect(alice).setResolver(aliceNode, resolver.target);
    await resolver.connect(alice).setAddr(aliceNode, alice.address);
    await reverseRegistrar.connect(alice).setName("alice.cfp");
    const reverseNode = ensNamehash(alice.address.slice(2).toLowerCase() + ".addr.reverse");
    expect(await registry.resolver(reverseNode)).to.not.equal(ZERO_ADDR);
  });

  it("el nombre inverso queda registrado en el resolutor", async function () {
    const { registry, resolver, registrar, reverseRegistrar, alice } = await loadFixture(deployENSFixture);
    const aliceNode = ensNamehash("alice.cfp");
    await registrar.register(labelHash("alice"), alice.address);
    await registry.connect(alice).setResolver(aliceNode, resolver.target);
    await resolver.connect(alice).setAddr(aliceNode, alice.address);
    await reverseRegistrar.connect(alice).setName("alice.cfp");
    const reverseNode = ensNamehash(alice.address.slice(2).toLowerCase() + ".addr.reverse");
    expect(await resolver.name(reverseNode)).to.equal("alice.cfp");
  });

  it("setNameFor registra el nombre para una address arbitraria", async function () {
    const { registry, resolver, registrar, reverseRegistrar, bob } = await loadFixture(deployENSFixture);
    const customNode = ensNamehash("custom.cfp");
    await registrar.register(labelHash("custom"), bob.address);
    await registry.connect(bob).setResolver(customNode, resolver.target);
    await resolver.connect(bob).setAddr(customNode, bob.address);
    await reverseRegistrar.connect(bob).setNameFor(bob.address, "custom.cfp");
    const reverseNode = ensNamehash(bob.address.slice(2).toLowerCase() + ".addr.reverse");
    expect(await resolver.name(reverseNode)).to.equal("custom.cfp");
  });

  it("setName falla si el nombre no resuelve a la dirección del llamante", async function () {
    const { registry, resolver, registrar, reverseRegistrar, alice } = await loadFixture(deployENSFixture);
    const aliceNode = ensNamehash("alice.cfp");
    await registrar.register(labelHash("alice"), alice.address);
    await registry.connect(alice).setResolver(aliceNode, resolver.target);
    await resolver.connect(alice).setAddr(aliceNode, alice.address);
    await expect(
      reverseRegistrar.connect(alice).setName("bob.cfp")
    ).to.be.revertedWith("ReverseRegistrar: nombre sin resolutor");
  });

  it("setNameFor falla si el nombre no resuelve a la dirección objetivo", async function () {
    const { registry, resolver, registrar, reverseRegistrar, alice, bob } = await loadFixture(deployENSFixture);
    const aliceNode = ensNamehash("alice.cfp");
    await registrar.register(labelHash("alice"), alice.address);
    await registry.connect(alice).setResolver(aliceNode, resolver.target);
    await resolver.connect(alice).setAddr(aliceNode, alice.address);
    await expect(
      reverseRegistrar.connect(bob).setNameFor(bob.address, "alice.cfp")
    ).to.be.revertedWith("ReverseRegistrar: nombre no apunta a la direccion");
  });

  it("falla si no hay resolutor por defecto configurado", async function () {
    const [, , , , carol] = await ethers.getSigners();
    const registry2         = await (await ethers.getContractFactory("ENSRegistry")).deploy();
    const reverseRegistrar2 = await (await ethers.getContractFactory("ReverseRegistrar")).deploy(registry2.target);
    await registry2.setSubnodeOwner(ZeroHash, labelHash("reverse"), (await ethers.getSigners())[0].address);
    await registry2.setSubnodeOwner(ensNamehash("reverse"), labelHash("addr"), reverseRegistrar2.target);
    await expect(
      reverseRegistrar2.connect(carol).setName("carol.cfp")
    ).to.be.revertedWith("ReverseRegistrar: sin resolutor");
  });

  it("node() calcula el nodo inverso correctamente", async function () {
    const { reverseRegistrar, alice } = await loadFixture(deployENSFixture);
    const expected = ethers.keccak256(
      ethers.concat([
        ensNamehash("addr.reverse"),
        keccak256(toUtf8Bytes(alice.address.slice(2).toLowerCase())),
      ])
    );
    expect(await reverseRegistrar.node(alice.address)).to.equal(expected);
  });

});

// ─── Flujo completo ENS ──────────────────────────────────────────────────────

describe("Flujo completo ENS", function () {

  it("debe resolver nombre hacia dirección y dirección hacia nombre", async function () {
    const ctx = await loadFixture(deployENSFixture);
    const { registry, resolver, registrar, reverseRegistrar, alice } = ctx;

    // 1. Registrar "alice.cfp" via FIFS
    const aliceLabel = labelHash("alice");
    await registrar.register(aliceLabel, alice.address);
    const aliceNode = ensNamehash("alice.cfp");

    // 2. Set resolver para alice.cfp
    await registry.connect(alice).setResolver(aliceNode, resolver.target);

    // 3. Set addr en resolver (resolución directa)
    await resolver.connect(alice).setAddr(aliceNode, alice.address);
    expect(await resolver.addr(aliceNode)).to.equal(alice.address);

    // 4. Set nombre inverso (resolución inversa)
    await reverseRegistrar.connect(alice).setName("alice.cfp");

    // 5. Verificar resolución inversa
    const reverseNode = await reverseRegistrar.node(alice.address);
    expect(await resolver.name(reverseNode)).to.equal("alice.cfp");
  });

});

// ─── namehash (propiedades del algoritmo) ─────────────────────────────────────

describe("namehash", function () {

  it("el nodo raíz es ZeroHash", function () {
    expect(ZeroHash).to.equal("0x0000000000000000000000000000000000000000000000000000000000000000");
  });

  it("nombres distintos producen nodos distintos", function () {
    expect(ensNamehash("alice.cfp")).to.not.equal(ensNamehash("bob.cfp"));
  });

  it("namehash es determinístico", function () {
    expect(ensNamehash("alice.cfp")).to.equal(ensNamehash("alice.cfp"));
  });

  it("los subnombres no colisionan con el padre", function () {
    expect(ensNamehash("alice.cfp")).to.not.equal(ensNamehash("cfp"));
  });

});
