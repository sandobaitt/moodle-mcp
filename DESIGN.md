---
name: moodle-mcp
description: Páginas del servidor (aprobación OAuth, errores, inicio) con el patrón estándar de autorización.
colors:
  bg: "#f2f4f7"
  card: "#ffffff"
  text: "#18202b"
  muted: "#556070"
  line: "#d9dee5"
  soft: "#f6f8fa"
  accent: "#1d5fc4"
  accent-hover: "#174fa6"
  ok: "#1b7a43"
  no: "#b42318"
  warn-bg: "#fff7e1"
  warn-line: "#ecc36a"
  warn-text: "#5a3c00"
  err-bg: "#fdecea"
  err-line: "#f1b0a8"
  err-text: "#8a1c12"
  dark-bg: "#0e1217"
  dark-card: "#161b22"
  dark-text: "#e6eaef"
  dark-muted: "#9ba6b4"
  dark-line: "#2b333e"
  dark-accent: "#2f6fd6"
  dark-accent-hover: "#285fba"
  dark-ring: "#6aa2ff"
typography:
  heading:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 650
    lineHeight: 1.3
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
  control: "8px"
  panel: "10px"
  card: "14px"
  pill: "999px"
spacing:
  xs: "0.5rem"
  sm: "0.75rem"
  md: "1rem"
  lg: "1.25rem"
  xl: "1.5rem"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.card}"
    rounded: "{rounded.control}"
    padding: "0.72rem 1rem"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "0.72rem 1rem"
  input-password:
    backgroundColor: "{colors.card}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "0.7rem 0.8rem"
  card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.card}"
    padding: "1.5rem"
  badge-readonly:
    textColor: "{colors.ok}"
    rounded: "{rounded.pill}"
    padding: "0.2rem 0.55rem"
---

# Design System: moodle-mcp

## Overview

Las páginas que sirve el servidor remoto (pantalla de aprobación OAuth, errores, bloqueo e inicio) siguen
el **patrón estándar de autorización** que la gente ya conoce de GitHub o Google, hecho con cuidado. Lo
importante es que se entienda en cinco segundos quién pide acceso, qué puede y qué no, y a dónde vuelve.
No se imita la estética de Claude ni la de Moodle: una página de aprobación parecida a Claude es lo que
intentaría un phishing.

Restricciones duras: sin JavaScript, sin recursos externos (CSP `default-src 'none'`, solo estilos
inline), íconos SVG inline, tipografía del sistema, modo claro y oscuro según el sistema operativo.
Fuente: `src/pages.ts`.

## Colors

### Primary
- **accent `#1d5fc4`** (oscuro `#2f6fd6`): el único color de acción. Botón Autorizar, marca y enlaces.

### Neutral
- **bg `#f2f4f7`** / oscuro `#0e1217`: fondo neutro levemente frío.
- **card `#ffffff`** / oscuro `#161b22`: la tarjeta que contiene la tarea.
- **text `#18202b`**, **muted `#556070`**, **line `#d9dee5`**, **soft `#f6f8fa`**.

### Estados
- **ok `#1b7a43`**: permisos concedidos e insignia «Solo lectura».
- **no `#b42318`**: lo que la app no puede hacer y el campo con error.
- **warn** (fondo `#fff7e1`, borde `#ecc36a`, texto `#5a3c00`): solo la advertencia contra links ajenos
  y el aviso de bloqueo.
- **err** (fondo `#fdecea`, borde `#f1b0a8`, texto `#8a1c12`): mensajes de error.

### Named Rules
- **Una sola acción en color.** Solo Autorizar lleva el color de acción; Rechazar va contorneado.
- **El ámbar es para advertir.** No se usa como decoración.
- **AA o nada.** Todo texto ≥4,5:1, también en hover y en oscuro.

## Typography

Pila del sistema para todo (es una superficie de trabajo; no se cargan fuentes). Monoespaciada solo para
la URL del conector.

### Hierarchy
- **Título** 1.375rem/650 (1.3rem en celular), `text-wrap: balance`.
- **Cuerpo** 1rem/400.
- **Secundario** 0.875–0.9375rem en `muted`: ayudas, nota de nombre no verificado, pie.
- **Destino** 1.125rem/700: el host al que se vuelve.

## Layout

Columna única de 27rem centrada. Marca + insignia arriba, una tarjeta con la tarea y un pie con el aviso
de conector no oficial. Debajo de 30rem se compacta el espaciado para que la pantalla de aprobación entre
en 390 × 844. Los botones se apilan (Autorizar arriba) hasta 26rem; desde ahí van lado a lado con Rechazar
a la izquierda (`row-reverse`, así Enter sigue enviando Autorizar).

## Elevation & Depth

Una sola elevación: la tarjeta, con borde de 1 px y sombra suave en dos capas
(`0 1px 2px rgba(16,24,40,.06), 0 8px 24px rgba(16,24,40,.08)`). Nada más flota.

## Shapes

Radios: 8 px controles, 10 px paneles internos (destino, avisos), 14 px tarjeta, píldora para la insignia.
Íconos de trazo 1.75 con extremos redondeados, 20 px.

## Components

### Buttons
Primario relleno con `accent`, secundario transparente con borde. Ambos 1rem/600, foco visible de 2 px.

### Cards / Containers
Una tarjeta por página. Dentro: lista de permisos con separadores de 1 px, panel de destino en `soft`,
avisos con fondo tintado y borde de 1 px (nunca una franja lateral gruesa).

### Inputs / Fields
Campo de clave con etiqueta, ayuda en una línea y `autocomplete="current-password"`. Con error:
`aria-invalid`, borde `no`, aviso arriba con `role="alert"` y foco automático.

### Destino (componente propio)
Panel con flecha, etiqueta «Al aprobar volvés a» y el host en grande debajo. Es el dato que frena un
phishing: siempre visible y nunca truncado (corta por cualquier carácter si hace falta).

## Do's and Don'ts

### Do:
- Decir siempre qué **no** puede hacer la app, además de lo que puede.
- Explicar cada error con su causa y el paso siguiente («Volvé a Claude y tocá «Conectar» de nuevo»).
- Escapar todo texto que venga del cliente o del pedido.

### Don't:
- Imitar la estética de Claude, de Moodle o de una facultad.
- Agregar JavaScript, fuentes o imágenes externas (rompe la CSP).
- Dar foco automático al campo de clave en la primera carga: en el celular abre el teclado y tapa lo que
  hay que leer antes de aprobar.
