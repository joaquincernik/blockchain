# Cambios Etapa 2 — python_tests

## test_apiserver.py
- Se corrigieron 6 aserciones para que coincidan con la lógica actual de la API:
  - Ajustes por el nuevo estado `Registered` (antes `Pending`)
  - Ajustes por cambios en la validación de firmas y nonces
- Ver `README_E2.md` para detalle de cada corrección

## test_api_new_endpoints.py (nuevo)
- Tests para endpoints nuevos del TP10:
  - `GET /contract-abi` — verifica estructura del ABI
  - `GET /admin/address` — verifica dirección del admin
  - `GET /registrations` — verifica listado de registraciones

## test_etapa_2.py (nuevo)
- Tests específicos para los endpoints públicos creados en la etapa 2:
  - `GET /calls` (4 tests): estructura, inclusión de llamados creados, formato closingTime, enriquecimiento title/description
  - `GET /creators` (3 tests): estructura, inclusión de autorizados, enriquecimiento name+nonce
  - `GET /admin/creators` (4 tests): estructura, authorized matches, pending, enriquecimiento

## README_E2.md (nuevo)
- Documenta las 6 correcciones de aserciones en `test_apiserver.py`
