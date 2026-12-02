// Límite de intentos fallidos por clave (IP) en una ventana de tiempo. Frena que un script pruebe RUT y correos
// en los endpoints públicos de consentimiento.
// shortcut: memoria del proceso; se reinicia al reiniciar y no se comparte entre instancias. Si la app corre en
// varias instancias, moverlo a la BD o a Redis.
export function crearLimiteIntentos(maxFallos: number, ventanaMs: number) {
  const fallos = new Map<string, number[]>();
  const recientes = (clave: string, ahora: number) => (fallos.get(clave) ?? []).filter((t) => ahora - t < ventanaMs);
  return {
    bloqueado(clave: string, ahora = Date.now()) {
      return recientes(clave, ahora).length >= maxFallos;
    },
    fallo(clave: string, ahora = Date.now()) {
      const lista = recientes(clave, ahora);
      lista.push(ahora);
      fallos.set(clave, lista);
      // Sin crecer sin límite: se descartan las claves cuya ventana ya venció.
      if (fallos.size > 10_000) for (const [k, v] of fallos) if (!v.some((t) => ahora - t < ventanaMs)) fallos.delete(k);
    },
  };
}

// IP del cliente detrás de proxy o túnel (primera de X-Forwarded-For); sin cabecera, una clave común.
export function ipDe(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}
