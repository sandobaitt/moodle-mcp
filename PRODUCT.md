# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Estudiantes de cualquier facultad que usa Moodle, **aunque no sepan programar**. Siguen la guía paso a
paso para desplegar su propia instancia y conectarla a Claude (web, escritorio, celular o Duet).
Cada instancia tiene un solo dueño: la pantalla de aprobación la ve únicamente esa persona, muchas
veces desde el celular y en medio del flujo de "Conectar" de Claude.

## Product Purpose

Conector MCP de **solo lectura** que le permite a Claude responder sobre las entregas, cuestionarios y
calendario del campus Moodle del estudiante: qué vence, qué falta entregar, qué cuestionario abre.
El éxito es que el estudiante lo despliegue sin ayuda, lo apruebe entendiendo qué está aprobando, y
que nadie más pueda acceder a sus datos.

## Positioning

Una instancia por persona, con su propio token y su propia clave; solo lectura por construcción
(allowlist de 7 funciones); nunca devuelve consignas ni descripciones. Es un **conector no oficial**:
no está afiliado a Moodle ni a ninguna facultad.

## Operating Context

- Instalación: terminal (`npm run token`, `npm run probe`), Vercel y el panel de conectores de Claude.
- Aprobación: página HTML del servidor (`/authorize`) que abre Claude; se escribe la clave del dueño.
- Uso diario: dentro de conversaciones con Claude, que llama a 6 herramientas y lee sus respuestas JSON.
- Documentación: README.md y SECURITY.md en el repositorio público.

## Capabilities and Constraints

- Herramientas: listar_cursos, proximas_entregas, cuestionarios, estado_entrega, calendario, diagnostico.
- Las páginas del servidor no tienen JavaScript y se sirven con CSP `default-src 'none'`
  (solo `style-src 'unsafe-inline'`): sin fuentes, imágenes ni recursos externos.
- Idioma: español rioplatense.
- Sin base de datos: OAuth sin estado; revocar todo = rotar `OAUTH_SECRET`.

## Brand Commitments

- Nombre: **moodle-mcp**. Tono sobrio, claro y confiable, sin personalidad marcada.
- Moodle es una marca registrada: aclarar que es un conector no oficial; no usar su logo ni su color.
- No usar logos ni marcas institucionales de ninguna facultad.
- Páginas del servidor: patrón estándar de autorización OAuth (vara: GitHub y Google), bien
  ejecutado. No imitar la estética de Claude/Anthropic: una página que se parezca a Claude es lo que
  intentaría un phishing.

## Evidence on Hand

No hay capturas, testimonios ni métricas de uso. No inventarlos.

## Product Principles

1. Que se entienda qué se aprueba: claridad antes que estética.
2. Sin jerga: cada término técnico inevitable viene explicado en palabras simples.
3. Seguro por defecto: los textos guían hacia la decisión segura (rechazar ante la duda).
4. Solo lectura, y decirlo.
5. Funciona igual de bien en el celular.

## Accessibility & Inclusion

Uso frecuente en celular y con modo oscuro del sistema; contraste AA como mínimo; sin depender de color
para comunicar estados.
