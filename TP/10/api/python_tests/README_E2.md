# Etapa 2

## Correcciones de la etapa 1

Dado a las correcciones sobre el contrato y la api, se modificaron los tests para adaptarse a estos cambios.

### 1. Estados al registrarse

El contrato ahora pasa directamente a `Registered` (sin pasar por `Pending`). Tests actualizados:
- `test_register_pending`: espera `"registered"` en vez de `"pending"`
- `test_register_transition`: se invierte el orden — primero `contract.register()` on-chain, luego `POST /register` vía API (ya no hay transición desde pending)

### 2. Desautorización limpia el nombre

La API ahora llama a `syncNameRegistrationsDb(db, null, address)` al desautorizar, seteando `name = null`. Tests actualizados:
- `test_api_unauthorize`: `assert reg.json()["name"] is None` (antes `== "API Unauth User"`)
- `test_api_unauthorize_with_calls`: `assert reg.json()["name"] is None` (antes `== "Archived Creator"`)
- `test_reregister_after_unauthorize`: `assert reg.json()["name"] is None` y `nonce == 1` (el event listener inserta con nonce 1)

### 3. Validación de firmas

- Se eliminó el test de firmas con cuenta distinta a la dirección (la API ya no verifica que el firmante coincida con la dirección enviada). Se eliminaron también las iteraciones con `authorized_accounts[0]`.

* Esto de no verificar que el account a autorizar sea el mismo que el que firma se hizo ya que existia un a falla de logica en esto. Si el account a autorizar seria el mismo que el que firma la cuenta significaria que se estaria autorizando a si mismo.
