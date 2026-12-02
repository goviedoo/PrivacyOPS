import { prisma } from "@/lib/prisma";
import { revocarConsentimiento } from "@/modules/consentimiento/service";
import { handlerPublico } from "@/modules/consentimiento/publico";

type Ctx = { params: Promise<{ id: string }> };

// Titular (público): retira un consentimiento otorgado. Body: { rut, correo, motivo? }
export const POST = handlerPublico<Ctx>(async (body, { params }) => revocarConsentimiento(prisma, (await params).id, body));
