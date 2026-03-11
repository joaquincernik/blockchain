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
* Para la validacion de que el hash este en el mapa almacenado lo hice de la siguiente manera.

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
## b) Prueba de trabajo en una red blockchain
* El desafio consta de publicar un bloque en una red simulada mediante la siguiente url `https://cripto.iua.edu.ar/blockchain/pow/jcernik294@alumnos.iua.edu.ar/blocks`
* Para ello tenemos que obtener el ultimo bloque y procesar su contenido para luego poder crear su siguiente bloque.
  * Obtenemos el ultimo bloque que esta en `base 64` y lo transformamos a bytes para guardarlo en un Buffer de 96 bytes.
    ```
    let nuevoBloque = Buffer.alloc(96);
    ```
  * Los 96 bytes corresponden a lo siguiente:
    * `Numero de bloque:` 8 bytes.
    * `Timestamp:` 8 bytes.
    * `Target`(primeros 64 bits): 8 bytes.
    * `Nonce:` 8 bytes.
    * `Hash del bloque anterior:` 32 bytes.
    * `Hash del mail del minero:` 32 bytes.

* Primero se ejecutara la funcion `llamarUltimoBloque()`, en la cual obtenemos el ultimo bloque y lo guardamos en formato bytes en el buffer. A su vez, tambien lo hasheamos y almacenamos este hash en una variable global llamada `hashBloqueAnterior`. 
  ```
    const response = await axios.get(server + "/latest");  
    let bloqueAnteriorCrudo = Buffer.from(response.data, "base64");
  ```

* Hora de que extraigamos la informacion que nos interesa del bloque, lo haremos mediante la funcion `decodificarBloqueAnterior(bloqueAnteriorCrudo)`.
  * A la hora de escribir los bytes, utilizaremos la funcion del buffer `readBigUInt64BE`, el cual va leer un unsigned big int de 64 bits (8 bytes) de manera big Endian, tal como lo especifica la consigna.
    ```
    bloqueAnterior.numeroBloque = bloque.readBigUInt64BE(0);
    console.log("Numero de bloque anterior: " + bloqueAnterior.numeroBloque);
    ```
    * Lo que esperariamos ver en la consola es un decimal, por ejemplo, como en la siguiente salida.
    ```
    Numero de bloque anterior: 65
    ```
  * Ahora nos interesa saber el target objetivo. El cual obtendremos los primeros 8 bytes extrayendo los bytes 16:24 y debido a que los siguientes 192 bits son 0, le aplicamos un corrimiento a la derecha de 192 veces. Para asegurarnos de que la representacion hexadecimal tenga 64 caracteres, esto debido a que javascript al realizar toString(16) elimina los 0 a la izquierda, le aplicamos la funcion `padStart(64,"0")`, la cual rellena con 0 a la izquierda.
    ```
    let target = bloque.readBigUInt64BE(16);
    bloqueAnterior.target = target;
    targetCompleto = target << 192n; //completamos conlos 0 que le faltan

    targetCompleto = targetCompleto.toString(16); //lo pasamos a hexadecimal
    bloqueAnterior.targetCompleto = targetCompleto.padStart(64, "0");
    console.log("Target en hexa: " + bloqueAnterior.targetCompleto);
    ```
    * Ejemplo de una salida:
    ```
    Target en hexa: 0000010000000000000000000000000000000000000000000000000000000000
    ```
    * Aqui uso dos targets, uno asignado a un atributo del objeto de `bloqueAnterior` llamado `target`, y el segundo vendria a ser el `targetCompleto` con el que vamos a comprarar en cada iteracion el hash del bloque actual que queremos agregar.
  
  * Ahora ya tenemos todos los datos necesarios para el nuevo bloque, solo queda crear el bloque objetivo.
    * Para el `nuevo numero de bloque` incrementamos el anterior, extrayendolo del objeto que ya habiamos creado con la precaucion de saber que es un long, por esto se agega el n al final. Tambien usamos la funcion `writeBigUInt64BE`(bloque Nuevo, posicion en la que empezamos a escribir).
    ```
    let numeroNuevoBloque = bloqueAnterior.numeroBloque + 1n;
    console.log("Numero de nuevo bloque: " + numeroNuevoBloque);
    nuevoBloque.writeBigUInt64BE(numeroNuevoBloque, 0);
    ```
    * Para el `timestamp` usamos la funcion de Date y redondeamos para pasarlo a un big int. 
    ```
    let nuevoTimestamp = BigInt(Math.floor(Date.now() / 1000));
    console.log("Timestamp: " + nuevoTimestamp);
    nuevoBloque.writeBigUInt64BE(nuevoTimestamp, 8);
    ```
    * Para el `target` solamente tomamos al atributo del objeto del bloqueAnterior.
    ```
     nuevoBloque.writeBigUInt64BE(bloqueAnterior.target, 16);
    ```
    * A la hora de escribir el `hash del bloque anterior` usaremos el atributo copy(lugarDestino, posicion en bytes), ya que para numeros de 32 bytes no podemos seguir usando la funcion anterior, ya que esta pensada para numeros de 8 bytes.
    ```
    hashBloqueAnterior.copy(nuevoBloque, 32);
    ```
    * Lo mismo con el `hash del minero`.
    ```
    const hashEmailMinero = crypto
      .createHash("sha256")
      .update(emailMinero)
      .digest();
    console.log(
    "Hash del email del minero en hexa: " + hashEmailMinero.toString("hex"),
    );
    hashEmailMinero.copy(nuevoBloque, 64);
    ```
    * Pasamos al unico parametro que nosotros como mineros podemos manipular, que es el nonce. La idea es ir incremetnando el nonce hasta que llegemos al punto de producir un hash menos al target objetivo.
      * Primero probamos con un nonce = 0.
      ```
      let nonce = 0n; //primero probamos con el nonce en 0
      nuevoBloque.writeBigUInt64BE(nonce, 24);
      let hashNuevoBloque = crypto
      .createHash("sha256")
      .update(nuevoBloque)
      .digest();
      hashNuevoBloque = hashNuevoBloque.toString("hex");
      ```
      * Chequeamos que sea menor al target objetivo, si no lo es entra a la funcion hasta que lo sea.
      ```
      while (hashNuevoBloque >= bloqueAnterior.targetCompleto) {
      nonce++;
      nuevoBloque.writeBigUInt64BE(nonce, 24);
      hashNuevoBloque = crypto.createHash("sha256").update(nuevoBloque).digest();
      hashNuevoBloque = hashNuevoBloque.toString("hex");

      if (nonce % 500000n == 0n) {
        console.log("nonce: " + nonce);
      }
      }
      ```
      * Si sale del bucle es porque encontramos el bloque exitosamente y lo publicamos en el servidor.
      ```
      console.log("\n====================================");
      console.log("GANASTE, hash encontrado: ", hashNuevoBloque);
      console.log("Nonce:" + nonce);
      console.log("====================================");
      publicaBloque();
      ``` 
      * Donde publicar bloque es lo siguiente.
      ```
      async function publicaBloque() {
      const encodedBlock = nuevoBloque.toString("base64");
      const form = new FormData();
      form.append("block", encodedBlock);
      try {
        console.log("Enviando bloque al servidor...");
        const response = await axios.post(server, form, {
          headers: {
          ...form.getHeaders(), 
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
    ```
  * Veamos una salida de ejemplo:
  ```
  Numero de bloque anterior: 65
  Timestamp: 1773167130, fecha(Tue Mar 10 2026 15:25:30 GMT-0300 (Argentina Standard Time))
  Target en hexa: 0000010000000000000000000000000000000000000000000000000000000000
  Nonce: 949584
  ====================================
  Creando nuevo bloque
  ====================================
  Numero de nuevo bloque: 66
  Timestamp: 1773184043
  Hash del bloque anterior en hexa: 000000430d78cde38a2178333861b7cacad3fe3dbbd13e904259166a4f417065
  Longitud en bits del hash del bloque anterior: 32
  Hash del email del minero en hexa: fe6ecbf29e77f585cfba9cdfbec9f281ce340d734b3f209eef208e12fb1f15c8

  ====================================
  TARGET OBJETIVO: 0000010000000000000000000000000000000000000000000000000000000000
  ====================================

  nonce: 500000
  nonce: 1000000
  nonce: 1500000
  nonce: 2000000
  nonce: 2500000
  nonce: 3000000
  nonce: 3500000
  nonce: 4000000
  nonce: 4500000
  nonce: 5000000
  nonce: 5500000
  nonce: 6000000

  ====================================
  GANASTE, hash encontrado:  00000052ebffb617530d95af3a52b3ae3b183796e1a459e44390a70b36a12e88
  Nonce:6026411
  ====================================
  Enviando bloque al servidor...

  ====================================
  Respusta del server
  200
  ¡Ganaste!

  ====================================
  ```
