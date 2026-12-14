---
version: 1
slug: "src-oauth-ts"
primary_target: "src/oauth.ts"
related_targets: ["src/remote.ts"]
---

# Páginas del servidor remoto (aprobación OAuth, errores, inicio)

Modo: operate. Audiencia: el dueño de la instancia, estudiante sin experiencia técnica, a menudo en el celular, en medio del flujo de conexión de su agente MCP (Claude, ChatGPT, Cursor, ...). Tarea: decidir con seguridad si autoriza; o entender un error y volver a empezar. Restricciones: sin JS; CSP default-src 'none' + style-src 'unsafe-inline'; SVG inline permitido; tipografía del sistema; claro y oscuro según el sistema.

## Direction contract

THESIS: la pantalla de autorización estándar (GitHub, Google) ejecutada con cuidado: se entiende en cinco segundos quién pide, qué puede y qué no, a dónde vuelve. Rechaza imitar a Claude o a Moodle.

OWN-WORLD: fondo neutro levemente frío, tarjeta blanca (gris grafito en oscuro) con borde de 1 px y sombra suave; un azul de acción; ámbar solo para la advertencia; íconos SVG de trazo 1.75 redondeado; tipografía del sistema con dos pesos.

STORY: el dueño ve el pedido, confirma que vuelve a claude.ai, lee que es solo lectura, recuerda que debe haber tocado «Conectar» y escribe su clave (el gestor de contraseñas puede completarla).

FIRST VIEWPORT: marca moodle-mcp + insignia «Solo lectura»; título con el nombre del cliente (no verificado); lista de permisos con ✓ y uno con ✕; fila de destino; advertencia ámbar; campo de clave; Rechazar y Autorizar lado a lado, Autorizar como primario. Todo entra en 390 × 844.

FORM: canon (pantalla OAuth estándar), elegida por el usuario como salida estándar. seed:8397a0b04305c6e5

SIGNATURE: la fila de destino «Al aprobar volvés a claude.ai» con el host resaltado, que es el dato que frena un phishing.

## Cambio de dirección (2026-12-14)

El dueño del proyecto pidió más personalidad y eligió el fondo: degradé naranja → lámpara de lava →
**mapa naranja de curvas de nivel** (vigente). La tarjeta conserva el orden de la pantalla estándar.
DESIGN.md describe el diseño actual. El destino ahora muestra host + nombre del cliente conocido.
