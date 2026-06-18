# Consideraciones

Para este trabajo a medida que se van planteando las soluciones van surgiendo problematicas las cuales se pueden abordar de distintas maneras. En este documento se plantean ejes centrales de como se abordaran distintos tipos de soluciones ante ellos, guiandonos a lo largo del proyecto con dicha filosofia para mantener una coherencia.

## Sincronizacion con la base de datos

Tenemos dos fuentes de datos, la `blockchain` y la base de datos de la api, que si bien esta sincronizada escuchando los eventos de la blockchain no podemos estar seguros de su informacion, por lo tanto se sostiene que siempre **la fuente de verdad es la blockchain**.

Por esto se realizo lo siguiente:

### 1-Borrado de la base de datos una vez caida la red hardhat

La api, quien ya estaba implementando la estrategia de polling a la red, cuando esta se cae, recibe un error en el catch. Lo que hacemos es, una vez recibido este error, se borra el archivo `.db` y se hace un exit de la api. Por lo tanto si la red blockchain esta caida, no hay conexion con la api. 


### 2-Combinacion datos blockchain-bd en API

La interfaz web solo usa metamask para realizar transacciones como **registro** de creador, **creacion** de llamados, entre otros. Por lo tanto para traer informacion de distinto tipo de la blockchain, se llama a la api. Esta sera la encargada de hacer el llamado a la `blockchain` y combinar la informacion con la que tiene almacenado en la base de datos.

Se utilizo esta premisa pra separar las funcionalidades, de este modo no sobrecargamos mucho el lado del cliente.

### 3-Orden de transaccion del lado del cliente

Cuando un usuario usa la aplicacion web y quiere registrarse como creador por ejemplo, va a presionar el boton de registrarse, por lo tanto pasara este flujo:

`Usuario confirma la transaccion con la blockchain -> Usuario confirma firmar los datos adicionales como el nombre para enviar a la api`

Ante esto surge la problematica de que pasa si el usuario acepta el primer paso pero rechaza el segundo. Ante esto se opto por la siguiente solucion:

* Transacciones como creacion de llamados y registro como creador emiten eventos que son escuchados por la api

* La api escucha este evento y lo guarda en la base de datos

* Cuando el usuario acepta o deniega la firma y envio a la api, el registro ya esta en la base de datos de la api, solamente sin sus datos adicionales. Por lo tanto ocurre lo siguiente:
    * **Usuario aprueba la firma**: se actualiza en la base de datos `con los datos adicionales`
    * **Usuario deniega la firma**: se deja el registro de la base de datos como esta, sin los datos adicionales

Se opto por dicha solucion considerando que nuestra interfaz web es solamente una de las maneras de que se esta interactuando con la blockchain, tenemos que tener en cuenta que puede haber personas que estan interactuando directamente con la blockchain, y deben estar reflejadas tambien tanto en la interfaz web como en la api.

## Formato de recibos

Se definen dos tipos de recibos JSON que se descargan/transfieren como prueba de una accion registrada en la blockchain.

### Recibo de presentacion de propuesta

Generado por el frontend (`SubmitProposal.vue`) al finalizar el registro de una propuesta. Contiene los datos originales, el hash de la transaccion y todas las pruebas Merkle devueltas por la API.

```jsonc
{
  "version": "1",
  "timestamp": "2026-06-18T12:00:00.000Z",
  "callId": "0xabcd...",          // bytes32 del llamado
  "proposalId": "0x1234...",      // bytes32 de la propuesta
  "txHash": "0xffff...",          // hash de la transaccion on-chain
  "blockNumber": 42,              // bloque donde se minteo
  "data": {
    "title": "Mi propuesta",
    "description": "Descripcion",
    "files": [
      { "name": "documento.pdf", "hash": "0xaaaa..." }
    ]
  },
  "proof": {
    "0xbbbb...": {                // key = hash de la hoja (leaf)
      "posicion": 0,              // posicion en el arbol Merkle
      "prueba": ["0xcccc..."]     // siblings para reconstruir la raiz
    }
    // ... una entrada por cada leaf (callId, title, desc, cada file)
  }
}
```

- `proof` contiene **todas** las pruebas Merkle (callId, titleHash, descHash y el hash de cada archivo), no solo las de los archivos.
- Sirve para verificar posteriormente que los datos presentados coinciden con los registrados on-chain, usando el endpoint `POST /verify-proof`.

### Recibo de recepcion de entrega post-cierre

Generado por la API (`cfpController.deliverPostClose`) al finalizar la entrega de archivos post-cierre. Se devuelve en la respuesta del `POST /deliver/:callId`.

```jsonc
{
  "version": "1",
  "timestamp": "2026-06-18T14:00:00.000Z",
  "callId": "0xabcd...",
  "proposalId": "0x1234...",
  "txHash": "0xffff...",
  "blockNumber": 43,
  "files": [
    {
      "name": "documento.pdf",
      "size": 204800,
      "hash": "0xaaaa..."
    }
  ]
}
```

- Incluye el hash de cada archivo entregado, calculado por la API al recibirlo.
- Sirve como comprobante de que los archivos fueron recibidos y registrados on-chain por el sistema.