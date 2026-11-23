import { FormularioLogin } from "./_components/formulario-login";

// Página de acceso. Lee ?motivo= (p. ej. sesion-finalizada, al caducar la sesión) y lo pasa al formulario.
export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const motivo = (await searchParams).motivo;
  return <FormularioLogin motivo={Array.isArray(motivo) ? motivo[0] : motivo} />;
}
