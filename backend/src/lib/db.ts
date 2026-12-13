import { PrismaClient, type Prisma } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// QUERY_LOG=1 makes the client report every query. The load test uses it.
const log: Array<Prisma.LogLevel | Prisma.LogDefinition> =
  process.env.QUERY_LOG === "1"
    ? [{ emit: "event", level: "query" }, "error"]
    : process.env.NODE_ENV === "development"
      ? ["warn", "error"]
      : ["error"];

export const db = globalForPrisma.prisma ?? new PrismaClient({ log });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;