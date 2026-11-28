import { connection } from "next/server";
import { db } from "@/lib/db";

// Proves the app can reach Neon through Prisma. Returns no data beyond server time.
export async function GET() {
  await connection(); // always run at request time, never prerendered at build
  try {
    const [row] = await db.$queryRaw<{ now: Date; db: string }[]>`SELECT now() AS now, current_database()::text AS db`;
    return Response.json({ ok: true, database: row.db, serverTime: row.now });
  } catch (error) {
    console.error("db health check failed", error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
