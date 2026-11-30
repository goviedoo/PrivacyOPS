import { prisma } from "@/lib/prisma";
import { responderConsentimiento } from "@/modules/consentimiento/service";
import { handlerPublico } from "@/modules/consentimiento/publico";

type Ctx = { params: Promise<{ id: string }> };

// Titular (público): acepta o rechaza una solicitud pendiente. Body: { rut, correo, decision: "ACEPTAR" | "RECHAZAR" }
export const POST = handlerPublico<Ctx>(async (body, { params }) => responderConsentimiento(prisma, (await params).id, body));
