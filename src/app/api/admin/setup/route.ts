import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db";

export async function POST() {
  await ensureSchema();
  return NextResponse.json({ ok: true });
}

