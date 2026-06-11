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