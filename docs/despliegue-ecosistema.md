# Conectividad y despliegue del ecosistema Toolbox

Guía de referencia para configurar `CORS_ORIGINS`, upstreams de Nginx y URLs internas entre `cm-toolbox-front` y los microservicios que consume en **Test** y **Producción**.

---

## Arquitectura de tráfico (Navegador vs Servidor-a-Servidor)

```mermaid
flowchart LR
  Navegador[Navegador_del_usuario] -->|Envia_Origin_del_front| FrontNginx[cm_toolbox_front_Nginx]
  FrontNginx -->|Proxy_/access-api/*_con_Origin| AccessMS[cm_toolbox_access_ms]
  FrontNginx -->|Proxy_/docs-api/*_con_Origin| DocsMS[cm_docs_ms]
  FrontNginx -->|Proxy_/logs-api/*_con_Origin| LogsMS[cm_logs_ms]
  FrontNginx -->|Proxy_/migracion/*| ApiInternos[cm_api_internos]
  DocsMS -->|Server_a_server_ACCESS_API_URL_sin_Origin| AccessMS
  LogsMS -->|Server_a_server_ACCESS_API_BASE_URL_sin_Origin| AccessMS
```

### Regla clave: `CORS_ORIGINS` vs URL de destino

| Concepto | Qué controla | Quién lo usa | Qué URL debes poner |
|---|---|---|---|
| `CORS_ORIGINS` | Orígenes de **navegador** autorizados (`Origin` header en CORS/preflight) | Solo peticiones que vienen del navegador vía `cm-toolbox-front` | La **URL pública del front** (`https://toolbox-test...`), **sin** `/` al final y sin path |
| `ACCESS_API_UPSTREAM` / `DOCS_API_UPSTREAM` / `LOGS_API_UPSTREAM` | Upstreams de proxy en Nginx (`nginx/05-validate-env.sh`) | `cm-toolbox-front` (Nginx) | Destino donde corre cada backend en formato **`esquema://host[:puerto]`** (sin path) |
| `DIAGNOSTICO_API_UPSTREAM` | Upstream de `/migracion/*` y `/diagnostico-api/health` en Nginx | `cm-toolbox-front` (Nginx) | URL base de `cm-api-internos` **sin** `/migracion` al final |
| `ACCESS_API_URL` (`cm-docs-ms`) | Destino HTTP server-to-server hacia `cm-toolbox-access-ms` (`GET /me/access`) | `cm-docs-ms` (Node.js) | URL completa con prefijo de `cm-toolbox-access-ms` (ej. `http://cm-toolbox-access-ms:8083/v1`) |
| `ACCESS_API_BASE_URL` (`cm-logs-ms`) | Destino HTTP server-to-server hacia `cm-toolbox-access-ms` (`GET /me/access`) | `cm-logs-ms` (Node.js) | URL completa con prefijo de `cm-toolbox-access-ms` (ej. `http://cm-toolbox-access-ms:8083/v1`) |

- **¿Por qué `CORS_ORIGINS` solo lleva la URL del front?** Porque CORS es una política aplicada únicamente al navegador. Aunque Nginx proxea `/access-api/*`, `/docs-api/*` y `/logs-api/*`, el navegador envía la cabecera `Origin` de la URL desde donde abrió el usuario el front y Nginx la reenvía al backend.
- **¿Por qué `cm-docs-ms` y `cm-logs-ms` no van en `CORS_ORIGINS`?** Sus llamadas Node.js hacia `cm-toolbox-access-ms` no llevan cabecera `Origin`; solo necesitan apuntar a la dirección interna o de red del servicio (`ACCESS_API_URL` / `ACCESS_API_BASE_URL`).
- `cm-api-internos` y `cm-push-tracking-mio` **no** consumen `cm-toolbox-access-ms`.

---

## Variables clave por repositorio y ambiente

### 1. `cm-toolbox-front` (Nginx runtime, validadas en `nginx/05-validate-env.sh`)

| Variable | Formato esperado | Observación |
|---|---|---|
| `ACCESS_API_UPSTREAM` | `http://host[:puerto]` o `https://host` | Sin path (`/v1` lo envía la app según ruta proxy) |
| `DOCS_API_UPSTREAM` | `http://host[:puerto]` o `https://host` | Sin path |
| `LOGS_API_UPSTREAM` | `http://host[:puerto]` o `https://host` | Sin path; soporta WebSocket en `/logs-api/` |
| `DIAGNOSTICO_API_UPSTREAM` | `https://host[/prefijo-servicio]` | Obligatoria; **no** terminar en `/migracion` |
| `KEYCLOAK_UPSTREAM` | Origen HTTPS de Keycloak | Usada en `connect-src` del `Content-Security-Policy` de Nginx |

### 2. `cm-toolbox-access-ms`

| Variable | Test | Producción |
|---|---|---|
| `NODE_ENV` | `production` (o `test`) | `production` (`AUTH_MODE=disabled` bloqueado) |
| `ENV` | `test` | `prod` |
| `AUTH_MODE` | `keycloak` | `keycloak` |
| `CORS_ORIGINS` | `https://<URL_FRONT_TEST>` | `https://<URL_FRONT_PROD>` |
| `KEYCLOAK_AUDIENCE` | `<CLIENT_ID_TEST>` | `<CLIENT_ID_PROD>` |
| `KEYCLOAK_JWT_ALGORITHMS` | `RS256` | `RS256` |

### 3. `cm-docs-ms`

| Variable | Test | Producción |
|---|---|---|
| `NODE_ENV` | `production` (o `test`) | `production` (`AUTH_MODE=disabled` bloqueado) |
| `ENV` | `test` | `prod` |
| `AUTH_MODE` | `keycloak` | `keycloak` |
| `CORS_ORIGINS` | `https://<URL_FRONT_TEST>` | `https://<URL_FRONT_PROD>` |
| `ACCESS_API_URL` | `http://<SERVICIO_ACCESS_MS_TEST>:8083/v1` | `http://<SERVICIO_ACCESS_MS_PROD>:8083/v1` |
| `TRUST_PROXY` | `1` (si Nginx va delante) | `1` |
| `KEYCLOAK_JWT_ALGORITHMS` | `RS256` | `RS256` |

### 4. `cm-logs-ms`

| Variable | Test | Producción |
|---|---|---|
| `NODE_ENV` | `production` (o `test`) | `production` |
| `ENV` | `test` | `prod` |
| `AUTH_MODE` | `keycloak` | `keycloak` |
| `CORS_ORIGINS` | `https://<URL_FRONT_TEST>` | `https://<URL_FRONT_PROD>` |
| `ACCESS_API_BASE_URL` | `http://<SERVICIO_ACCESS_MS_TEST>:8083/v1` | `http://<SERVICIO_ACCESS_MS_PROD>:8083/v1` |
| `TRUST_PROXY` | `1` (si Nginx va delante) | `1` |
| `KEYCLOAK_JWT_ALGORITHMS` | `RS256` | `RS256` |

> Si algún ambiente en `cm-toolbox-access-ms` usa un prefijo distinto de `/v1` (`DOMAIN` + `SERVICE_NAME` → `/<DOMAIN>/<SERVICE_NAME>`), ese mismo prefijo debe incluirse al final de `ACCESS_API_URL` (`cm-docs-ms`) y `ACCESS_API_BASE_URL` (`cm-logs-ms`).

---

## Plantillas rápidas post-despliegue del front

### Test

```dotenv
# cm-toolbox-access-ms
NODE_ENV=production
ENV=test
AUTH_MODE=keycloak
CORS_ORIGINS=https://<URL_FRONT_TEST>
KEYCLOAK_AUDIENCE=<CLIENT_ID_TEST>
KEYCLOAK_JWT_ALGORITHMS=RS256

# cm-docs-ms
CORS_ORIGINS=https://<URL_FRONT_TEST>
ACCESS_API_URL=http://<HOST_ACCESS_MS_TEST>:8083/v1
TRUST_PROXY=1
KEYCLOAK_JWT_ALGORITHMS=RS256

# cm-logs-ms
CORS_ORIGINS=https://<URL_FRONT_TEST>
ACCESS_API_BASE_URL=http://<HOST_ACCESS_MS_TEST>:8083/v1
TRUST_PROXY=1
KEYCLOAK_JWT_ALGORITHMS=RS256
```

### Producción

```dotenv
# cm-toolbox-access-ms
NODE_ENV=production
ENV=prod
AUTH_MODE=keycloak
CORS_ORIGINS=https://<URL_FRONT_PROD>
KEYCLOAK_AUDIENCE=<CLIENT_ID_PROD>
KEYCLOAK_JWT_ALGORITHMS=RS256

# cm-docs-ms
CORS_ORIGINS=https://<URL_FRONT_PROD>
ACCESS_API_URL=http://<HOST_ACCESS_MS_PROD>:8083/v1
TRUST_PROXY=1
KEYCLOAK_JWT_ALGORITHMS=RS256

# cm-logs-ms
CORS_ORIGINS=https://<URL_FRONT_PROD>
ACCESS_API_BASE_URL=http://<HOST_ACCESS_MS_PROD>:8083/v1
TRUST_PROXY=1
KEYCLOAK_JWT_ALGORITHMS=RS256
```

---

## Checklist de verificación al desplegar

1. **Front proxy `/access-api/*`**: validar que `curl -i https://<URL_FRONT>/access-api/health` responde `200`.
2. **Preflight CORS permitido** (debe incluir `Access-Control-Allow-Origin: https://<URL_FRONT>`):
   ```bash
   curl -i -X OPTIONS https://<URL_FRONT>/access-api/v1/me/access \
     -H "Origin: https://<URL_FRONT>" \
     -H "Access-Control-Request-Method: PUT"
   ```
3. **Preflight CORS bloqueado** (no debe devolver `Access-Control-Allow-Origin` para otros orígenes):
   ```bash
   curl -i -X OPTIONS https://<URL_ACCESS_MS>/v1/me/access \
     -H "Origin: https://origen-no-autorizado.example" \
     -H "Access-Control-Request-Method: PUT"
   ```
4. **Permisos server-to-server**: iniciar sesión en el front y abrir `/docs` y `/logs` validando que `cm-docs-ms` y `cm-logs-ms` resuelven permisos contra `cm-toolbox-access-ms` sin `403` ni errores de conexión en logs.
