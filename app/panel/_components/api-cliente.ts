// Llamadas JSON a la API desde componentes cliente (H2). Nunca lanza: la red caída se devuelve como ok=false, status=0.
// Uso: setEnviando(true); try { const r = await enviarJson(...) } finally { setEnviando(false) }, así el botón siempre se desbloquea.

export type RespuestaApi = { ok: boolean; status: number; data: unknown };

// Forma habitual de error de la API: { error, errors? } (errors = mensaje por campo).
export type ErroresApi = { error?: string; errors?: Record<string, string> };

export type MetodoApi = "POST" | "PUT" | "PATCH" | "DELETE";

export async function enviarJson(url: string, metodo: MetodoApi, cuerpo?: unknown): Promise<RespuestaApi> {
  const conCuerpo = cuerpo !== undefined;
  try {
    const r = await fetch(url, {
      method: metodo,
      headers: conCuerpo ? { "content-type": "application/json" } : undefined,
      body: conCuerpo ? JSON.stringify(cuerpo) : undefined,
    });
    // Respuesta que no es JSON (p. ej. un 500 HTML): data null.
    const data: unknown = await r.json().catch(() => null);
    return { ok: r.ok, status: r.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Sin conexión. Inténtalo de nuevo." } satisfies ErroresApi };
  }
}

// Lee el cuerpo de error con forma segura (cualquier otra cosa → objeto vacío).
export function erroresDe(data: unknown): ErroresApi {
  return data && typeof data === "object" ? (data as ErroresApi) : {};
}
