# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Estudiantes de cualquier facultad que usa Moodle, **aunque no sepan programar**. Siguen la guía paso a
paso para desplegar su propia instancia y conectarla a **cualquier agente de IA compatible con MCP**
(Claude, ChatGPT, Cursor, VS Code, Gemini CLI, ...). Cada instancia tiene un solo dueño: la pantalla de
aprobación la ve únicamente esa persona, muchas veces desde el celular y en medio del flujo de conexión
de su agente.

## Product Purpose

Servidor MCP de **solo lectura** que le permite a un agente de IA responder sobre las entregas, cuestionarios y
calendario del campus Moodle del estudiante: qué vence, qué falta entregar, qué cuestionario abre.
El uso ideal es como **una secretaria que avisa lo pendiente**: combinado con un agente que trabaja por
su cuenta (Claude Duet, tareas programadas de ChatGPT u otros), avisa sin que haya que preguntar.
El éxito es que el estudiante lo despliegue sin ayuda, lo apruebe entendiendo qué está aprobando, y
que nadie más pueda acceder a sus datos.

## Positioning

Una instancia por persona, con su propio token y su propia clave; solo lectura por construcción
(allowlist de 7 funciones); nunca devuelve consignas ni descripciones. Es un **conector no oficial**:
no está afiliado a Moodle ni a ninguna facultad.

## Operating Context

- Instalación: terminal (`npm run token`, `npm run probe`), Vercel y la configuración MCP del agente.
- Aprobación: página HTML del servidor (`/authorize`) que abre el agente; se escribe la clave del dueño.
- Uso diario: dentro de conversaciones con el agente, que llama a 6 herramientas y lee sus respuestas JSON.
- No atarse a un agente: los textos nombran agentes solo como ejemplos.
- Documentación: README.md y SECURITY.md en el repositorio público.

## Capabilities and Constraints

- Herramientas: listar_cursos, proximas_entregas, cuestionarios, estado_entrega, calendario, diagnostico.
- Las páginas del servidor no tienen JavaScript y se sirven con CSP `default-src 'none'`
  (solo `style-src 'unsafe-inline'`): sin fuentes, imágenes ni recursos externos.
- Idioma: español rioplatense.
- Sin base de datos: OAuth sin estado; revocar todo = rotar `OAUTH_SECRET`.

## Brand Commitments

- Nombre: **moodle-mcp**. Textos claros y confiables; la personalidad la pone el fondo naranja de
  curvas de nivel (pedido explícito del dueño del proyecto).
- Moodle es una marca registrada: aclarar que es un conector no oficial y no usar su logo (decisión
  tomada: un logo de Moodle junto a un campo de clave parece un login falso).
- No usar logos ni marcas institucionales de ninguna facultad.
- Páginas del servidor: el orden de una pantalla de autorización conocida dentro de una tarjeta; no
  imitar la estética de ningún agente de IA (una página parecida a la de un agente es lo que
  intentaría un phishing).
- Créditos: «Hecho por sandobaitt» al pie de cada página.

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
