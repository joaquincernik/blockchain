# Etapa 2

## Cambios con respecto a lo realizado en la etapa 1

Debido a lo revisado en clases, considere necesario replantear ciertas cosas de lo desarrollado en la etapa 1. Para mantener la traza de la evolucion del proyecto sostengo que es util ir documentando como a medida que se van descubriendo vulnerabilidades o inconsistencias entre las entregas son cubiertas en el desarrollo posterior. 

### Fondeo de cuentas

En la etapa 1 esto se cubrio desarrollando un endpoint el cual la interfaz web apuntaba cuando se detectaba un inicio de sesion en la account del usuario. Considero que es una mejor idea la planteada en la consigna, la cual consiste de ejecutar un script previamente y no tiene los problemas de seguridad que claramente tiene la implementacion elegida previamente

Se elimino lo siguiente:

* Funcion que se ejecutaba al detectar nuevo usuario en metamask en `web/src/App.vue`

* Endpoint de `fonder/:address` en `api/api.js`

* Tests que probaban el fondeo de usuarios en `api/python_tests/test_api_new_endpoints`

### Deploy del contrato (`contracts`)

Gracias al script anterior ahora no hace falta transferirle ethers al admin automaticamente al deployar el contrato, ahora lo haremos ejecutandolo. Por lo tanto quite la funcion que transferia ethers al admin y tambien deje de generar mnemonic randoms para el admin, ya que luego con la cantidad de pruebas y al haber tantas cuentas en metamask, cada una con una cuenta de admin distinta para la red actual se volvia problematica. Ahora el admin sera siempre el mismo ya que esta hardcodeado en el `deploy.js`, aunque tambien admite que le pasemos como variable de entorno si tenemos un mnemonic del cual queremos derivar el admin. El nombre de esta variable de entorno es `CFP_MNEMONIC_ADMIN`, mismo nombre que luego este script devuelve para que trabajemos luego con estas variables.

### Hardhat config (`contracts/hardhat.config.js`)

Se redujo la cantidad de cuentas generadas (`count: 20` a `count: 10`) y se agrego `accountsBalance` para que todas las cuentas tengan fondos suficientes desde el inicio.

### Sincronizacion con base de datos (`api`)

Debido a los problemas planteados en clase considere util y aprovechando el polling que ya estabamos haciendo, detectar que una vez la red sea terminada, se borre el archivo de la base de datos. Esto soluciona el hecho de las inconsistencias entre los datos de la blockchain y la base de datos, ya que podria haber estado guardando datos anteriores.

* Esto se realizo simplemente al hacer el catch del error en `api.js` cuando se cae la red, llamar a una funcion que iguale la instancia de la bd a null y luego borre el archivo de sqlite.
* Se agrego `process.exit(1)` despues de borrar la base de datos para que el servidor se reinicie con un provider fresco al levantarse de nuevo.
* Se agrego `closeDb()` en `database.js` para cerrar la conexion SQLite antes de borrar el archivo.

### Interfaz para el usuario (`web`)

Se ocultan las funciones que el usuario en su rol actual no pueda ejecutar, por ejemplo si el usuario es alguien que no es admin no le va a aparecer el boton para ir a la vista de administrador.

### Lista de creadores (`contrato`)

Luego de consultar con el profesor, tenia erroneamente asociado el concepto de *creadores* a personas que han sido autorizadas y luego han creado contratos. Se corrigio entonces la lista de creadores que se muestra, ahora trae todas las personas han sido *autorizadas* y estan en condiciones de crear llamados.

Por lo tanto se modifico del contrato lo siguiente

* Se cambio la propiedad **pendingIndex** a **index** de la struct `accountInfo`, ya que esta almacenara tanto su posicion en el array de `pendingList` cuando esta account este en estado `registered`, y cuando pase a estado `authorized` esta valor sera su posicion en la lista de `creatorsList`.

* La funcion `unauthorize()` solo verificaba el estado `Pending` (ahora `Registered`) pero no el estado `Authorized`, por lo que no eliminaba correctamente del array `creatorsList` al desautorizar un creador ya autorizado.

### Nuevo endpoint: `GET /admin/pending-creators` (`api`)

Dado que `getAllPending()` en el contrato tiene el modificador `onlyFactoryCreator` (solo el owner puede llamarlo), no se puede invocar desde el frontend. Se creo un endpoint en la API que usa la wallet del owner (`CFP_MNEMONIC`) para llamar a `getAllPending()` y devolver la lista al frontend.

### Correccion de nonces en registro (`api`)

El event listener inserta usuarios en la base de datos con `nonce: 1` cuando escucha `CreatorRegistered`. Pero el frontend firma el EIP-712 con `nonce: 0` para la primera registracion. Esto provocaba un mismatch en la verificacion de la firma cuando el usuario llegaba a `POST /register` con nonce 0 pero la base de datos tenia nonce 1.


### Panel de Administracion renovado (`web/src/views/AdminPanel.vue`)

Se reescribio completamente el panel de administracion:

* **Dos tablas separadas**: creadores pendientes de autorizar (con botones Autorizar y Desautorizar) y creadores ya autorizados (solo Desautorizar).
* **Lectura directa del contrato**: los creadores autorizados se leen de `creatorsList` via el provider del frontend (EIP-1193 / JsonRpcProvider).
* **Creadores pendientes via API**: se obtienen del nuevo endpoint `/admin/pending-creators` y se filtran los que ya estan en `creatorsList`.
* **Seccion de Base de Datos**: boton "Mostrar mas informacion de la base de datos" que trae todas las registraciones de la API con badges de color segun estado (verde=Autorizado, amarillo=Registrado, gris=Pendiente).
* **Sin modal**: al hacer clic en Autorizar o Desautorizar, la accion se ejecuta directamente (sin dialogo de confirmacion intermedio). Se firma EIP-712 via MetaMask y se envia a la API.
* **Estados**: `loading`/`error`/`success` simplificados.

### Flujo de registro simplificado (`web/src/views/RegisterPage.vue`)

Se reordeno el flujo de registro para que coincida con lo requerido en la consigna:

1. **On-chain**: se llama a `contract.register()` primero (transaccion MetaMask).
2. **Firma EIP-712**: se firma el mensaje con `signRegisterRequest()`.
3. **API**: se envia `POST /register` con direccion, firma y nombre.
4. **Redireccion**: al dashboard.

Se elimino el polling, `txHash`, `finalStatus` y `RegistrationStatus`. Ahora el nonce se obtiene dinamicamente de la API (`GET /registrations/:address`) en lugar de estar hardcodeado a 0.
