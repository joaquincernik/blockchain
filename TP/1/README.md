# Enunciado Trabajo Práctico 1

* En [este documento](https://cripto.iua.edu.ar/blockchain/doc/) se describen un conjunto de desafíos criptográficos. Resuelva los siguientes:
  * [Búsqueda de una colisión en una función de hash](https://cripto.iua.edu.ar/blockchain/doc/collision.html)
  * [Prueba de trabajo en una red blockchain ficticia](https://cripto.iua.edu.ar/blockchain/doc/blockchain.html)
* Suba el código utilizado a la carpeta `TP/1` de su repositorio personal, tal como se describe en el [README](../README.md) del repositorio de la materia.
* Describa la tarea realizada en el archivo `README.md` de la carpeta `TP/1` de su repositorio personal.


# Resolucion Trabajo Práctico 1

## a) Colisiones hash
* El lenguaje de programacion elegido fue javascript.
* El desafio consiste en encontrar dos mensajes que produzcan el mismo hash de 48 bits. La idea central para resolverlo es crear un mapa donde se almacenara el hash junto con el conjunto de caracteres random que se concateno a la base. Iremos generando caracteres random y concatenandolo al email base. Luego le realizaremos el hash y lo almacenamos en el mapa. Haremos esto hasta que detectemos que el hash que queremos guardar ya esta almacenado en el mapa, entonces habremos descubierto una colision. 
* Para realizar el hash, aplicamos SHA-256 y tomamos los primeros 48 bits.
    ```
  let hash = crypto
    .createHash("sha256")
    .update(mailPrueba)
    .digest("hex") -> Nos da el resultado en hexa
    .substring(0, 12); -> Aqui tomamos los primeros 12 caracteres (12 * 4 = 48bits)
    ```
* Donde _mailPrueba_ es el email base concatenado al sufijo random que vamos a ir generando.
* Para generar este sufijo random inicialmente me habia decantado por usar la siguiente funcion:
    ```
    let randomSuffix = crypto.randomBytes(3).toString("base64");
    ```
    * Esto usaba una funcion de la libreria crypto que devuelve una cantidad random de bytes que luego la convertiamos en caracteres imprimibles.
    * Funciona perfecto, pero debido a que mi computadora no tiene un poder de computo tan fuerte, la generacion de estos valores random realentizaba mucho el codigo, por lo tanto opte por la siguiente alternativa.
    ```
    let randomSuffix = i.toString(16);
    ```
    * Donde _i_ es un contador que se incrementa en cada ciclo que no encuentra una colision. El parametro que lleva toString es la base numerica a que queremos convertir este numero. Puede ser 2(binario), 8(octal), 10(decimal), 16(hexa), 32(0-9, a-z).
* Para la validacion de que el hash este en el mapa almacenado lo hice de la siguiente manera:
    ```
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
        break; -> Sale del bucle
      }
    }
   ```
  * Cabe destacar que es necesario tambien que chequeemos que el hash generado no provenga de los mismos caracteres que ya ha producido el hash almacenado, esto se busca con la segunda linea.
  * Finalmente enviamos mediante un `POST` al servidor:
    ```
      async function comprobarServer(mensaje1, mensaje2) {
        const formData = new FormData();

      formData.append("message1", mensaje1);
      formData.append("message2", mensaje2);
      try {
        const response = await axios.post(server, formData, {
        headers: formData.getHeaders()});
        console.log(response.status);
        console.log(response.data);
          } 
      catch (error) {
        console.log(error);
          }
      }  
    ```