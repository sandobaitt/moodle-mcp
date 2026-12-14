---
name: moodle-mcp
description: Páginas del servidor (aprobación OAuth, errores, inicio) sobre un mapa naranja de curvas de nivel.
colors:
  bg-1: "#fff4ea"
  bg-2: "#ffe9d6"
  bg-3: "#ffdcc0"
  topo-line: "#f07a28"
  card: "#ffffff"
  text: "#1d191a"
  muted: "#5d5456"
  line: "#ddd3d4"
  field: "#8a7f81"
  button: "#151213"
  button-hover: "#2e292a"
  link: "#ab3d0c"
  ok: "#1b7a43"
  chip: "#e6f2ea"
  no: "#b42318"
  note: "#fde8c6"
  note-text: "#5a3200"
  err-bg: "#fbe1de"
  err-text: "#8a1c12"
  dark-bg-1: "#1d110b"
  dark-bg-3: "#0c0705"
  dark-topo-line: "#ff8a3a"
  dark-card: "#1d191a"
  dark-text: "#f3ecec"
  dark-muted: "#b5aaac"
  dark-button: "#f6eeea"
  dark-link: "#ffab79"
  dark-ring: "#ffb27a"
typography:
  heading:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 650
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  body:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  small:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  code:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.9375rem"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  panel: "12px"
  note: "14px"
  card: "22px"
  pill: "999px"
spacing:
  xs: "0.5rem"
  sm: "0.75rem"
  md: "1rem"
  lg: "1.4rem"
  xl: "2rem"
components:
  button-primary:
    backgroundColor: "{colors.button}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
    padding: "0.85rem 1.25rem"
  button-primary-hover:
    backgroundColor: "{colors.button-hover}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    rounded: "{rounded.pill}"
    padding: "0.85rem 1.25rem"
  input-password:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    rounded: "0"
    padding: "0.55rem 0.1rem 0.45rem"
  card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.card}"
    padding: "2rem 1.75rem 1.4rem"
  avatar:
    backgroundColor: "{colors.button}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
    size: "64px"
  chip-readonly:
    backgroundColor: "{colors.chip}"
    textColor: "{colors.ok}"
    rounded: "{rounded.pill}"
    padding: "0.18rem 0.55rem"
---

# Design System: moodle-mcp

## Overview

Las páginas que sirve el servidor remoto (pantalla de aprobación OAuth, errores, bloqueo e inicio) son
**una tarjeta clara sobre un mapa naranja de curvas de nivel**. El fondo le da identidad propia; la
tarjeta mantiene el orden de una pantalla de autorización conocida: quién pide acceso, qué puede y qué
no, a dónde vuelve, la clave y dos botones. Lo que se aprueba se tiene que entender en cinco segundos.

El servidor sirve a **cualquier agente compatible con MCP** (Claude, ChatGPT, Cursor, VS Code, ...): los
textos nunca nombran un agente en particular salvo como ejemplo, y el nombre de quien pide acceso sale
del registro del cliente, marcado como no verificado.

Restricciones duras: sin JavaScript, sin recursos externos (CSP `default-src 'none'`, solo estilos
inline), fondo e íconos en SVG inline, tipografía del sistema, modo claro y oscuro según el sistema
operativo. Fuente: `src/pages.ts`; curvas generadas por `scripts/gen-topo.mjs` en `src/topo.ts`.
El banner del README (`docs/assets/banner-*.svg`, de `scripts/gen-banner.mjs`) usa las mismas curvas y colores.

## Colors

### Fondo
- **Degradé durazno** `#fff4ea → #ffe9d6 → #ffdcc0` (oscuro: `#1d110b → #0c0705`, casi negro cálido).
- **Curvas de nivel** `#f07a28` (oscuro `#ff8a3a`): finas al 55 % de opacidad, una de cada cinco gruesa
  y casi opaca, como las curvas maestras de un mapa.

### Tarjeta
- **card `#ffffff`** / oscuro `#1d191a`; **text `#1d191a`**, **muted `#5d5456`**, **line `#ddd3d4`**.
- **button `#151213`**: botón principal y círculo del ícono, negros. En oscuro se invierten a `#f6eeea`.
- **link `#ab3d0c`** (oscuro `#ffab79`): enlaces en naranja quemado, legible sobre blanco.

### Estados
- **ok `#1b7a43`** sobre **chip `#e6f2ea`**: permisos concedidos e insignia «Solo lectura».
- **no `#b42318`**: lo que la app no puede hacer y el campo con error.
- **note** (`#fde8c6`, texto `#5a3200`): solo la advertencia contra links ajenos y avisos de espera.
- **err** (`#fbe1de`, texto `#8a1c12`): mensajes de error.

### Named Rules
- **El naranja es del fondo.** Dentro de la tarjeta el naranja solo aparece en enlaces; la acción es negra.
- **AA o nada.** Todo texto ≥4,5:1, también en hover y en oscuro.

## Typography

Pila del sistema para todo (es una superficie de trabajo; no se cargan fuentes). Monoespaciada solo para
la dirección del servidor MCP.

- **Título** 1.5rem/650 (1.35rem en celular), centrado, `text-wrap: balance`.
- **Cuerpo** 1rem/400.
- **Secundario** 0.8125–0.9375rem en `muted`: ayudas, nota de nombre no verificado, pie.
- **Destino** 1.125rem/700: a dónde vuelve la aprobación.

## Layout

Tarjeta única de 27rem centrada sobre el fondo. Arriba, centrados: círculo negro con el ícono, el nombre
«moodle-mcp · conector para Moodle» y la insignia «Solo lectura». Después la tarea de la página y, al
pie de la tarjeta, el aviso de conector no oficial y los créditos («Hecho por sandobaitt»). Debajo de
30rem se compacta el espaciado. Los botones van apilados a todo el ancho, Autorizar arriba.

## Elevation & Depth

La tarjeta flota sobre el mapa con una sombra cálida en dos capas
(`0 2px 4px rgba(120,40,0,.08), 0 24px 60px rgba(160,60,10,.22)`). El botón principal tiene una sombra
corta propia. Nada más flota.

## Motion

Solo el fondo se mueve, y solo con `transform`/`opacity` (lo resuelve la GPU):
- **Relieve:** al cargar, el mapa aparece y se asienta en 1,8 s (`cubic-bezier(.16,1,.3,1)`).
- **Deriva:** después se desplaza, gira y escala muy poco, 70 s de ida y vuelta.
- Con `prefers-reduced-motion: reduce` el mapa queda quieto y los botones no animan.

## Shapes

Radios: 22 px tarjeta (18 px en celular), 14 px avisos, 12 px caja de la dirección, píldora para botones
e insignia. Íconos de trazo 1.75 con extremos redondeados, 20 px; el ícono principal (birrete) va en un
círculo de 64 px.

## Components

### Buttons
Píldoras a todo el ancho. Primario negro relleno con sombra corta; secundario transparente con borde de
1.5 px. Se achican a 98 % al presionarlos. Foco visible de 2.5 px.

### Inputs / Fields
Campo de clave subrayado (sin caja), con etiqueta arriba y ayuda abajo; `autocomplete="current-password"`.
Con error: `aria-invalid`, subrayado `no`, aviso arriba con `role="alert"` y foco automático.

### Destino (componente propio)
Fila «Al aprobar volvés a» con el destino en negrita: el host real y, si es un cliente conocido, su
nombre (`claude.ai (Claude)`, `chatgpt.com (ChatGPT)`, «una app en esta computadora (localhost:…)»).
Es el dato que frena un phishing: siempre visible y nunca truncado.

## Do's and Don'ts

### Do:
- Decir siempre qué **no** puede hacer la app, además de lo que puede.
- Explicar cada error con su causa y el paso siguiente («Volvé a tu agente de IA y conectá de nuevo»).
- Escapar todo texto que venga del cliente o del pedido.

### Don't:
- Usar el logo de Moodle o de una facultad, o imitar la estética de un agente de IA en particular.
- Agregar JavaScript, fuentes o imágenes externas (rompe la CSP).
- Animar algo que no sea el fondo, o animar propiedades que obliguen a repintar.
- Dar foco automático al campo de clave en la primera carga: en el celular abre el teclado y tapa lo que
  hay que leer antes de aprobar.
