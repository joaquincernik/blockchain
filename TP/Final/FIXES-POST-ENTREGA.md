# Fixes post entrega

Luego de haber subido la entrega hace 7 dias, fui encontrando distintos bugs y errores los cuales considere necesario corregir, aclarando que fueron solucionados luego del plazo definido por el profesor.

## Pruebas de la api `api/tests`
Al momento habia errores en la ejecucion de ciertos tests que fueron solucionados usando un fixture 

## Estados transitorios si el usuario cancela una transaccion `api`
Al igual que cuando pasaba con el registro como creador y demas situaciones de la anterior entrega, utilice la base de datos como almacenamiento del estado en el cual el usuario dejo la transaccion. Todo esto para que si este le da cancelar a uno de estos pasos, pueda continuar con el proceso que estaba ejerciendo y no dejarlo en un estado inconcluso

## Distincion de rutas por funcionalidad `api`
Todas las rutas de la api se encontraban en un mismo archivo `api.js`, lo que hacia dificil de entender el codigo. Lo que se hizo fue distribuir estas rutas en una carpeta de `routes/` y distinguirlos por que tipos de rutas manejan.

## SupportsInterface() en resolver `contracts`
Me di cuenta que en la consigna hacia referencia a implementar la interfaz de supportsInterface la cual no estaba realizada

## Check anti-spoofing en ReverseRegister `contracts`
Una de las cosas repetidas en clase por el profe fue de que a la hora de hacer el registrar, debemos chequear el "ida" y "vuelta", para prevenir ataqeues de spoofing. Al estudiar mi codigo me di cuenta que al hacer el reverse register no se hacia el check de que el dominio a registrar apunte a la direccion que se esta queriendo asociar.

## Registro publico y ENS con mayusculas `web`
A la hora de presentar propuestas sin garantias la interfaz bloqueaba a las personas que no tenian descargado metamask, lo cual era incorrecto. Tambien se presentaban errores cuadno se enviaba nombres ens con mayusculas, lo quen se hizo fue pasarlos a minusculas.

## Reverse register asociaba al address del CFP como owner `contracts`
Desde la web se llama a CFPFactory.configureENS() quien llama a `setNameFor, antes esta funcion no aceptaba como parametro un owner y simplemente asociaba al address enviado como owner. Ahora toma a msg.sender como owner del registro.

# Features post entrega

Considere de utilidad, a pesar de que feu fuera del plazo estimado, seguir trabajando con features que considere que agregarian valor al trabajo. Debido a que fue fuera de plazo y no lo caracterizo necesariamente como un FIX, decidi ralizar estos cambios en una rama aparte llamada `features-ens-pane`.

En esta rama realice los siguientes features:

## Panel avanzado ENS (avatar,mail, etc)
## Devolucion de tokens si el usuario no llego a presentar propuesta
## Devolucion de tokens si el usuario no pudo presentar la propuesta antes del closing time