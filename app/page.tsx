import { redirect } from "next/navigation";
import { sesionActual } from "@/lib/auth";

// La raíz no tiene contenido propio: con sesión válida va al panel; sin sesión, al login.
export default async function Home() {
  redirect((await sesionActual()) ? "/panel" : "/login");
}
