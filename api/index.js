// Punto de entrada para Vercel (Node.js runtime, handler web estándar).
// La configuración se lee de las variables de entorno del proyecto; si es inválida, responde 500.
import { handlerFromEnv } from "../dist/remote.js";

const handler = handlerFromEnv(process.env);

export default {
  fetch(request) {
    return handler(request);
  },
};
