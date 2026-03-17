const axios = require("axios");
const server =
  "https://cripto.iua.edu.ar/blockchain/javarand/jcernik294@alumnos.iua.edu.ar/challenge";
const serverResponse =
  "https://cripto.iua.edu.ar/blockchain/javarand/jcernik294@alumnos.iua.edu.ar/answer";
const FormData = require("form-data");
async function llamarServer() {
  try {
    const response = await axios.get(server);
    console.log(response.data); //para confirmar que tenga 96 bytes
    return response.data;
  } catch (error) {
    console.log(error);
  }
}

async function adivinarProximoNumero() {
  let seed1 = await llamarServer();
  let seed2 = await llamarServer();

  seed1 = BigInt(seed1) & 0xFFFFFFFFn;
  seed2 = BigInt(seed2) & 0xFFFFFFFFn;

  for (let agregados = 0n; agregados < (1n << 16n); agregados++) {
    let pruebaSeed1 = (seed1 << 16n) | agregados;
    seed2Completo = proximoNumero(pruebaSeed1);
    let seed2Fraccionado = seed2Completo >> 16n;

    if (seed2Fraccionado === seed2) {
      console.log("===========SEED ENCONTRADO===========");
      console.log(pruebaSeed1);
      console.log("Proximo seed " + seed2Completo);
      break
    }
  }

  console.log("\n Adivinando el proximo numero ...");
  let proxNumero = proximoNumero(seed2Completo) >> 16n;
  proxNumero = Int32Array.from([Number(proxNumero)]);
  console.log(proxNumero);
  
  const form = new FormData();
  form.append("number", proxNumero.toString());

  const responsePredicted = await axios.post(serverResponse, form, {
    headers: form.getHeaders(),
  });

  console.log('====================================');
  console.log(responsePredicted.status);
  console.log(responsePredicted.data);
  
  console.log('====================================');
}

function proximoNumero(seedAnterior) {
  const a = 0x5deece66dn;
  const b = 0xbn;
  const mascara = (1n << 48n) - 1n;

  return (seedAnterior * a + b) & mascara;
}

adivinarProximoNumero();
