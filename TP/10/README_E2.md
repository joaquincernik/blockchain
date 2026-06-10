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

### Sicncronizacion con base de datos (`api`)

Debido a los problemas planteados en clase considere util y aprovechando el polling que ya estabamos haciendo, detectar que una vez la red sea terminada, se borre el archivo de la base de datos. Esto soluciona el hecho de las inconsistencias entre los datos de la blockchain y la base de datos, ya que podria haber estado guardando datos anteriores.

* Esto se realizo simplemente al hacer el catch del error en `api.js` cuando se cae la red, llamar a una funcion que iguale la instancia de la bd a null y luego borre el archivo de sqlite.

### Interfaz para el usuario (`web`)

Se ocultan las funciones que el usuario en su rol actual no pueda ejecutar, por ejemplo si el usuario es alguien que no es admin no le va a aparecer el boton para ir a la vista de administrador.

### Lista de creadores

Luego de consultar con el profesor, tenia erroneamente asociado el concepto de *creadores* a personas que han sido autorizadas y luego han creado contratos. Se corrigio entonces la lista de creadores que se muestra, ahora trae todas las personas han sido *autorizadas* y estan en condiciones de crear llamados.
