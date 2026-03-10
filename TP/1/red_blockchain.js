const axios = require("axios");
const crypto = require("crypto");
const FormData = require("form-data");

const email = "jcernik294@alumnos.iua.edu.ar";
const server = `https://cripto.iua.edu.ar/blockchain/pow/${email}/blocks`;
let bloqueAnterior = {};
let nuevoBloque = Buffer.alloc(96);
let hashBloqueAnterior;

async function publicaBloque() {
  const encodedBlock = nuevoBloque.toString("base64");
  const form = new FormData();
  form.append("block", encodedBlock);
  try {
    console.log("Enviando bloque al servidor...");
    const response = await axios.post(server, form, {
      headers: {
        ...form.getHeaders(), // Esto configura el Content-Type correctamente
      },
    });
    console.log('\n====================================');
    console.log("Respusta del server");
    console.log(response.status);
    console.log(response.data);
    console.log('====================================');
  } catch (error) {
    console.log(error);
  }
}
async function llamarUltimoBloque() {
  try {
    const response = await axios.get(server + "/latest");
    let bloqueAnteriorCrudo = Buffer.from(response.data, "base64"); //aca ya lo tenemos en bytes
    console.log(bloqueAnteriorCrudo); //para confirmar que tenga 96 bytes

    hashBloqueAnterior = crypto
      .createHash("sha256")
      .update(bloqueAnteriorCrudo) // los 96 bytes del bloque anterior
      .digest();
    //ahora vamos a ir destripando el bloque anterior
    decodificarBloque(bloqueAnteriorCrudo);
    crearNuevoBloque();
  } catch (error) {
    console.log(error);
  }
}

function decodificarBloque(bloque) {
  //primeros 8 bytes son del numero bloque anterior
  bloqueAnterior.numeroBloque = bloque.readBigUInt64BE(0);
  console.log("Numero de bloque anterior: " + bloqueAnterior.numeroBloque);

  //timestamp
  bloqueAnterior.timestamp = bloque.readBigUInt64BE(8);
  const fecha = new Date(Number(bloqueAnterior.timestamp) * 1000);
  console.log(
    "Timestamp: " + bloqueAnterior.timestamp + ", fecha(" + fecha + ")",
  );

  //target
  let target = bloque.readBigUInt64BE(16);
  bloqueAnterior.target = target;
  targetCompleto = target << 192n; //completamos conlos 0 que le faltan

  targetCompleto = targetCompleto.toString(16); //lo pasamos a hexadecimal
  bloqueAnterior.targetCompleto = targetCompleto.padStart(64, "0");
  console.log("Target en hexa: " + bloqueAnterior.targetCompleto);

  bloqueAnterior.nonce = bloque.readBigUInt64BE(24);
  console.log("Nonce: " + bloqueAnterior.nonce);
}

function crearNuevoBloque() {
  /*
  El número del nuevo bloque, que debe ser el número del último bloque incrementado en uno.
Un timestamp válido, que corresponda a la hora en la que generamos el bloque, ya que el servidor rechazará un valor que difiera en más de 30 segundos de la hora actual.
El mismo valor objetivo que el bloque anterior
Un nonce
El hash del bloque anterior
El hash del correo electrónico del minero.
  */
  console.log("====================================");
  console.log("Creando nuevo bloque");
  console.log("====================================");

  let numeroNuevoBloque = bloqueAnterior.numeroBloque + 1n;
  console.log("Numero de nuevo bloque: " + numeroNuevoBloque);
  nuevoBloque.writeBigUInt64BE(numeroNuevoBloque, 0);

  let nuevoTimestamp = BigInt(Math.floor(Date.now() / 1000));
  console.log("Timestamp: " + nuevoTimestamp);
  nuevoBloque.writeBigUInt64BE(nuevoTimestamp, 8);

  nuevoBloque.writeBigUInt64BE(bloqueAnterior.target, 16); //copiamos el target del bloque anterior

  //nonce es loq ue vamos a probar

  //como no es un entero se copia mediante copy

  console.log(
    "Hash del bloque anterior en hexa: " + hashBloqueAnterior.toString("hex"),
  );
  console.log(
    "Longitud en bits del hash del bloque anterior: " +
      hashBloqueAnterior.length,
  );
  hashBloqueAnterior.copy(nuevoBloque, 32);

  const emailMinero = email;
  const hashEmailMinero = crypto
    .createHash("sha256")
    .update(emailMinero)
    .digest();
  console.log(
    "Hash del email del minero en hexa: " + hashEmailMinero.toString("hex"),
  );
  hashEmailMinero.copy(nuevoBloque, 64);

  //ahora jugamos con el nonce
  console.log("\n====================================");
  console.log("TARGET OBJETIVO: " + bloqueAnterior.targetCompleto);
  console.log("====================================\n");

  let nonce = 0n; //primero probamos con el nonce en 0
  nuevoBloque.writeBigUInt64BE(nonce, 24);
  let hashNuevoBloque = crypto
    .createHash("sha256")
    .update(nuevoBloque)
    .digest();
  hashNuevoBloque = hashNuevoBloque.toString("hex");

  while (hashNuevoBloque >= bloqueAnterior.targetCompleto) {
    nonce++;
    nuevoBloque.writeBigUInt64BE(nonce, 24);
    hashNuevoBloque = crypto.createHash("sha256").update(nuevoBloque).digest();
    hashNuevoBloque = hashNuevoBloque.toString("hex");

    if (nonce % 500000n == 0n) {
      console.log("nonce: " + nonce);
    }
  }

  console.log("\n====================================");
  console.log("GANASTE, hash encontrado: ", hashNuevoBloque);
  console.log("Nonce:" + nonce);
  console.log("====================================");
  publicaBloque();


}

//estructura del bloque, todo es big endian
// numero de bloque             -> 64 bits
// timestamp                    -> 64 bits
// primeros 64 bits de target   -> 64 bits 192 bits restantes son 0
// nonce arbitrario             -> 64 bits tiene que lograr que el hash del bloque sea menor al objetivo
// hash de bloque anterior      -> 256 bits
// hash de mail                 -> 256 bits

llamarUltimoBloque();
