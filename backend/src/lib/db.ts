import "dotenv/config";
import { PrismaClient, type Prisma } from "@prisma/client";
import { neonHttpsAdapter } from "./neon-https";
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
// QUERY_LOG=1 makes the client report every query. The load test uses it.
const log: Array<Prisma.LogLevel | Prisma.LogDefinition> =
  process.env.QUERY_LOG === "1"
    ? [{ emit: "event", level: "query" }, "error"]
    : process.env.NODE_ENV === "development"
      ? ["warn", "error"]
      : ["error"];
// DB_OVER_HTTPS=true reaches Neon through port 443. It needs Node 22 or later.
const adapter =
  process.env.DB_OVER_HTTPS === "true" ? neonHttpsAdapter(process.env.DATABASE_URL) : null;
export const db = globalForPrisma.prisma ?? new PrismaClient({ log, adapter });
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;