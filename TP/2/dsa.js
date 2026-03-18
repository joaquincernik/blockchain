const axios = require("axios");
const crypto = require("crypto");

const FormData = require("form-data");

const serverGetFirma =
  "https://cripto.iua.edu.ar/blockchain/dsa/jcernik294@alumnos.iua.edu.ar/sign";
const serverGetClavePublica =
  "https://cripto.iua.edu.ar/blockchain/dsa/jcernik294@alumnos.iua.edu.ar/public-key";
const serverRespuesta =
  "https://cripto.iua.edu.ar/blockchain/dsa/jcernik294@alumnos.iua.edu.ar/answer";
let q;
async function getClavePublica() {
  try {
    const response = await axios.get(serverGetClavePublica, {
      transformResponse: [(data) => data],
    });
    // REGEX TRICK: Wrap large raw numbers in quotes so they become strings
    const fixedJson = response.data.replace(
      /(:\s*)([0-9]+)(\s*[,}])/g,
      '$1"$2"$3',
    );
    const parsed = JSON.parse(fixedJson);
    q = BigInt(parsed.Q);
    console.log(q);

    firmarMensajes();
  } catch (error) {
    console.log(error);
  }
}

async function firmarMensajes() {
  /*let mensaje1 = "hola";
  let mensaje1B64 = btoa(mensaje1);*/
  let mensaje1Final, mensaje2Final, s1, s2, rDuplicado;

  /*  const form = new FormData();
  form.append("message", mensaje1B64);
*/
  let rRecibidos = new Map();
  /*try {
    const response = await axios.post(serverGetFirma, form, {
      headers: form.getHeaders(),
      transformResponse: [(data) => data],
    });
    // REGEX TRICK: Wrap large raw numbers in quotes so they become strings
    const fixedJson = response.data.replace(
      /(:\s*)([0-9]+)(\s*[,}])/g,
      '$1"$2"$3',
    );
    const parsed = JSON.parse(fixedJson);
    console.log(parsed);
    rRecibidos.set(BigInt(parsed.r), BigInt(parsed.s));
    console.log(BigInt(parsed.r));
  } catch (error) {
    console.log(error);
  }*/
  let contador = 0;
  try {
    while (true) {
      const formLoop = new FormData();
      let mensaje = "joaquin" + contador;
      let m = btoa(mensaje);
      console.log(mensaje);

      formLoop.append("message", m);
      let response2 = await axios.post(serverGetFirma, formLoop, {
        headers: formLoop.getHeaders(),
        transformResponse: [(data) => data],
      });
      // REGEX TRICK: Wrap large raw numbers in quotes so they become strings
      const fixedJson = response2.data.replace(
        /(:\s*)([0-9]+)(\s*[,}])/g,
        '$1"$2"$3',
      );
      const parsed2 = JSON.parse(fixedJson);

      let rRecibido = BigInt(parsed2.r);
      let sRecibido = BigInt(parsed2.s);


      let dataUtil = []; //necesito saber el s y el mensaje que guarde
      dataUtil[0] = mensaje;
      dataUtil[1] = sRecibido;
      if (rRecibidos.has(rRecibido)) {
        console.log("\nEncontre");
        console.log("R duplicado");
        console.log(rRecibido);
        rDuplicado = rRecibido;

        console.log("\nS1");
        console.log(rRecibidos.get(rRecibido));
        s1 = rRecibidos.get(rRecibido)[1];

        console.log("\nS2");
        console.log(sRecibido);
        s2 = sRecibido;

        console.log("Mensaje 1");
        mensaje1Final = rRecibidos.get(rRecibido)[0]
        mensaje2Final = mensaje;

        break;
      } else {
        rRecibidos.set(rRecibido, dataUtil);
        contador++;
      }
    }

    //a descubrir x ahora
    let Hm1 = BigInt(
      "0x" + crypto.createHash("sha256").update(mensaje1Final).digest("hex"),
    );
    let Hm2 = BigInt(
      "0x" + crypto.createHash("sha256").update(mensaje2Final).digest("hex"),
    );
    let k = calcularK(Hm1, Hm2, s1, s2, q);
    let x = calcularX(rDuplicado, k, s1, BigInt(Hm1), q);

    console.log("\nX descrifrada:");
    console.log(x);

    const formRespuesta = new FormData();
    formRespuesta.append("private-key", x.toString(10));
    const responseAnswer = await axios.post(serverRespuesta, formRespuesta, {
      headers: formRespuesta.getHeaders(),
    });
    console.log(responseAnswer.data);
  } catch (error) {
    console.log(error);
  }
}

// 1. Módulo matemático real que soporta números negativos
function mod(n, p) {
  return ((n % p) + p) % p;
}

// 2. Inverso modular usando el Algoritmo de Euclides Extendido
// Calcula (a^-1) mod m
function modInverse(a, m) {
  let [m0, x0, x1] = [m, 0n, 1n];
  if (m === 1n) return 0n;

  // Asegurarnos de que 'a' sea positivo antes de empezar
  a = mod(a, m);

  while (a > 1n) {
    let q = a / m;
    let t = m;

    m = a % m;
    a = t;
    t = x0;

    x0 = x1 - q * x0;
    x1 = t;
  }

  // Si x1 es negativo, hacerlo positivo
  if (x1 < 0n) x1 += m0;

  return x1;
}

function calcularK(Hm1, Hm2, s1, s2, q) {
  const numerador = mod(Hm1 - Hm2, q);
  const denominador = mod(s1 - s2, q);
  const invDenominador = modInverse(denominador, q);
  return mod(numerador * invDenominador, q);
}

function calcularX(r, k, s1, Hm1, q) {
  // 1. Inverso modular de r: r^-1 mod q
  const invR = modInverse(r, q);

  // 2. Término interno: (k * s1) - H(m1)
  const terminoInterno = k * s1 - Hm1;

  // 3. Multiplicar y aplicar el módulo final
  return mod(invR * terminoInterno, q);
}

getClavePublica();
