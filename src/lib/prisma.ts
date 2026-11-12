import { PrismaClient } from "@prisma/client";

// Un solo cliente en desarrollo (hot reload de Next crea módulos nuevos).
const g = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = g.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") g.prisma = prisma;
