const crypto = require("crypto");
const axios = require("axios");
const FormData = require("form-data");

//const base = "jcernik294@alumnos.iua.edu.ar";
const base = "abidone525@alumnos.iua.edu.ar";
const hashes = new Map();
let i = 0;
const server =
  `https://cripto.iua.edu.ar/blockchain/collision/${base}/answer`;

async function comprobarServer(mensaje1, mensaje2) {
  const formData = new FormData();

  formData.append("message1", mensaje1);
  formData.append("message2", mensaje2);
  try {
    const response = await axios.post(server, formData, {
      headers: formData.getHeaders(),
    });

    console.log(response.status);
    console.log(response.data);
  } catch (error) {
    console.log(error);
  }
}

while (true) {
 // let randomSuffix = crypto.randomBytes(3).toString("base64");
  let randomSuffix = i.toString(10);
 /* console.log('====================================');
  console.log(randomSuffix);
  console.log('====================================');
  */
 //console.log(randomSuffix);

  let mailPrueba = base + randomSuffix; //ejemplo joaquicernik@gmail.com!!!#2

  //hasheamos
  let hash = crypto
    .createHash("sha256")
    .update(mailPrueba)
    .digest("hex")
    .substring(0, 12);

  //create hash crea la instancia
  //update le pasa la palabra a hashear
  //digest lo devuelve en hexa
  //substring cortamos los bits que nos interesa, 48bits = 12 digitos
  if (hashes.has(hash)) {
    if (randomSuffix !== hashes.get(hash)) {
      //hashes.has() es una propiedad del map
      let mensaje1 = base + hashes.get(hash);
      let mensaje2 = base + randomSuffix;

      console.log("¡COLISIÓN ENCONTRADA!");
      console.log("Mensaje 1:", mensaje1);
      console.log("Mensaje 2:", mensaje2);
      console.log("Hash común:", hash);
      console.log("Intento numero " + i);

      comprobarServer(mensaje1, mensaje2);
      break;
    }
  }

  //appendemos al mapa
  hashes.set(hash, randomSuffix);
  i++;

  if(i%500000 == 0 ){
    console.log("Intento numero " + i);

  }
}
