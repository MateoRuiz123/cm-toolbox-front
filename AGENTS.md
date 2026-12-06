# Regla obligatoria de Context7 MCP

Usa el servidor MCP de Context7 (`resolve-library-id` -> `query-docs`) antes de implementar, migrar, configurar o depurar código que interactúe con librerías, frameworks, SDKs, APIs o herramientas CLI de este proyecto, incluso si ya conoces su API.

## Protocolo de consulta

1. Llama primero a `resolve-library-id` con `libraryName` oficial y una descripción puntual en `query`.
2. Toma el `libraryId` con mejor reputación y cobertura, y llama a `query-docs` pasando siempre el parámetro `version` alineado con `package.json`.
3. Separa consultas por concepto único (ej. una para routing y otra para code-splitting), nunca todo mezclado en una sola query.
4. No incluyas secretos, credenciales, tokens ni URLs internas en los parámetros `query`.
5. Omite Context7 solo en refactors puros de lógica de negocio sin dependencia de librerías externas.

## Versiones fijadas en este repositorio (`package.json`)

| Categoría | Paquete | Versión |
|---|---|---|
| UI | `react`, `react-dom` | `^19.3.1` |
| Enrutamiento | `react-router` | `^8.5.0` |
| Bundler / Dev | `vite` / `@vitejs/plugin-react` | `8.3.5` / `^6.1.2` |
| Estilos | `tailwindcss`, `@tailwindcss/vite` | `^4.3.3` |
| Autenticación | `keycloak-js` | `26.2.4` |
| Animaciones | `motion` | `^14.6.0` |
| Testing / Lint | `vitest`, `@playwright/test`, `oxlint` | `^5.0.5`, `^1.64.1`, `^1.89.0` |
| Lenguaje | `typescript` | `~7.0.2` |
