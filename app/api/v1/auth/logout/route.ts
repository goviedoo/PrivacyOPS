import { COOKIE, cookieOpciones } from "@/lib/auth";
import { json } from "@/lib/api";

export async function POST() {
  const res = json({ ok: true });
  res.cookies.set(COOKIE, "", cookieOpciones(0));
  return res;
}
