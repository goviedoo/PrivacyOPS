import { prisma } from "@/lib/prisma";
import { buscarConsentimientos } from "@/modules/consentimiento/service";
import { handlerPublico } from "@/modules/consentimiento/publico";

// Titular (público): sus solicitudes de consentimiento. Body: { rut, correo }
export const POST = handlerPublico((body) => buscarConsentimientos(prisma, body));
