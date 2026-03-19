
# Resolucion Trabajo Práctico 2

## a) Generador de números pseudoaleatorios de Java
### 1) Planteo de la solucion
* Para completar este desafio debemos obtener un numero aleatorio haciendo un `GET` a la siguiente [URL](https://cripto.iua.edu.ar/blockchain/javarand/email/challenge). Obtendremos un numero con las siguientes caracteristicas:
    * 32 bits
    * con signo
    * expresado en valor decimal
* Sabiendo que los numeros aleatorios de este generador se forman gracias a la siguiente ecuacion:
$$X_i = (25214903917X_{i-1} + 11) \pmod{2^{48}}$$

* Pero al devolver el numero, debido a que los bits menos significativos tienen ciclos mas cortos, se devuelven los 32 bits mas significativos.
* Al obtener el numero aleatorio podemos pensar que ya podemos obtener el `Xi`, debido a que tenemos el `X(i-1)`, pero si prestamos atencion al anterior punto vemos que nos faltan 16 bits. 
* Lo que haremos va a ser obtener 2 numeros y luego iremos probando todas las combinaciones de bits usando el primero hasta descubrir el numero de 48 bits que hizo posible la generacion del segundo numero.
* Con esto obtendremos el segundo numero completo con sus 48 bits y podemos obtener un tercer numero que vendria a ser el siguiente numero aleatorio a producir.
* Una vez obtenido este numero lo enviamos al servidor en el campo `number` mediante el metodo `POST`.

### 2) Observaciones en el codigo
* Debido a que javascript maneja de una manera especial los numeros grandes, debemos tomar ciertos recaudos.
  * Al obtener los 2 numeros de 32 bits debemos transformarlos a un `BigInt`. Esto es ya que los numeros normales en JS son de punto flotante de 64 bits, y sus operadores bit a bit los tratan por *defecto como enteros de 32 bits `con signo`*. Al usar BigInt evitamos conversiones automaticas extranas de JS, y prevenimos perdida de precisión. Hay que tener en cuenta que al usar BigInt nunca desborda, si el numero es grande y le adicionamos un bit mas solamente pasa a ser mas gigante.
  * Tambien debemos aplicarle una mascara y convertirlo a complemento a 2, para prevenir el hecho de que vengan negativos.
```
  seed1 = BigInt(seed1) & 0xFFFFFFFFn;
  seed2 = BigInt(seed2) & 0xFFFFFFFFn;
```
  * Antes de mandarlos al server debemos asegurarnos de truncar el valor a 32 bits, esto lo hacemos mediante la funcion `Int32Array.from([Number(proxNumero)])`
```
  let proxNumero = proximoNumero(seed2Completo) >> 16n;
  proxNumero = Int32Array.from([Number(proxNumero)]);
```

### 3) Codigo
#### Obtener numeros del server
```
const server =
  "https://cripto.iua.edu.ar/blockchain/javarand/jcernik294@alumnos.iua.edu.ar/challenge";
const serverResponse =
  "https://cripto.iua.edu.ar/blockchain/javarand/jcernik294@alumnos.iua.edu.ar/answer";
const FormData = require("form-data");
async function llamarServer() {
  try {
    const response = await axios.get(server);
    console.log(response.data);
    return response.data;
  } catch (error) {
    console.log(error);
  }
}
```
#### Funcion para obtener el proximo numero
```
function proximoNumero(seedAnterior) {
  const a = 0x5deece66dn;
  const b = 0xbn;
  const mascara = (1n << 48n) - 1n;

  return (seedAnterior * a + b) & mascara;
}
```
#### Adivinamos el numero y enviamos al server
```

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
```

### 4) Prueba de funcionamiento
```
joaquincernik@dell:~/Desktop/blockchain/2026/TP/2$ node generador_aleatorio_java.js
-908331819
421259575
===========SEED ENCONTRADO===========
221946542666638n
Proximo seed 27607667509121

 Adivinando el proximo numero ...
Int32Array(1) [ -1590983144 ]
====================================
200
¡Ganaste!

====================================
```

## b) DSA con reutilización de k
### 1) Planteo de la solucion
* La consigna nos dice que el server recibe un mensaje codificado en base 64 y lo firma utilizando DSA pero a menudo utiliza valores repetidos de k.
* Mirando las siguientes ecuaciones vemos que podemos descubrir la clave privada gracias a usar el mismo k para distintos mensajes
$$k = (H(m1) - H(m2))(S_1 - S_2)^{-1} \pmod{q}$$
$$x = r^{-1}(k*S_1 - H(m1)) \pmod{q}$$

* Lo que haremos ahora es buscar dos mensajes que generen el mismo `r` y utilizar sus `s` generados en la formula.
* Para esto antes tenemos que obtener la clave publica y asi utilizar su `q`.

### 2) Observaciones del codigo
* Debido a que estaremos obteniendo numeros grandes desde el server, debemos prevenir que se haga un casteo automatico a Number debido a que perderemos precision. Lo hacemos pasandolo por un filtro de regex que los convierte en strings para que luego lo podamos convertir en un big int sin perder precision.
```

    const response = await axios.get(serverGetClavePublica, {
      transformResponse: [(data) => data], // aca prevenimos el default
    });
    // REGEX TRICK: Wrap large raw numbers in quotes so they become strings
    const fixedJson = response.data.replace(
      /(:\s*)([0-9]+)(\s*[,}])/g,
      '$1"$2"$3',
    );
    const parsed = JSON.parse(fixedJson);
    q = BigInt(parsed.Q);
```
* Debido a que los hashes generados van a participar de las operaciones hay que transforamrlo a un big int, y aclararle a este metodo que estara conviriendo un hexadecimal a big int anteponiendole un 0x adelante del numero a hashear:
```
let Hm1 = BigInt(
      "0x" + crypto.createHash("sha256").update(mensaje1Final).digest("hex"),
    );
    let Hm2 = BigInt(
      "0x" + crypto.createHash("sha256").update(mensaje2Final).digest("hex"),
    );
```
* Para el inverso modular utilizaremos el algoritmo de euclides extendido
```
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
```

### 3) Codigo
#### Obtenemos clave publica
```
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
```
#### Funciones auxiliares
```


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
```
#### Probamos mensajes para obtener el mismo r
```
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
        mensaje1Final = rRecibidos.get(rRecibido)[0];
        mensaje2Final = mensaje;

        break;
      } else {
        rRecibidos.set(rRecibido, dataUtil);
        contador++;
      }
    }
```
#### Descubrimos el x y enviamos al server
```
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
```
### 4) Prueba de funcionamiento
```
joaquincernik@dell:~/Desktop/blockchain/2026/TP/2$ node dsa.js 
74454907275545419004531539894159955090514691269479235598091592181188572397479n
joaquin0
joaquin1
joaquin2
joaquin3
joaquin4
joaquin5
joaquin6
joaquin7

Encontre
R duplicado
49902667817945484293120266531985281542647271667735074089417132303058919697799n

S1
[
  'joaquin2',
  40748340292299081368690731894507205054326886550058767955749567684295858909034n
]

S2
54769179794336863904292193287152314001431643441047845264736117149174553239300n
Mensaje 1

X descrifrada:
66765201976584551618088199160957744972025325851856988470210061513195415943076n
¡Ganaste!

```