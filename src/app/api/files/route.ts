import { NextResponse } from "next/server";
import { ensureSchema, listMedicalFiles } from "@/lib/db";

export async function GET(request: Request) {
  await ensureSchema();

  const { searchParams } = new URL(request.url);
  const categoryId = searchParams.get("categoryId") ?? undefined;
  const q = searchParams.get("q") ?? undefined;

  const limitRaw = searchParams.get("limit");
  const offsetRaw = searchParams.get("offset");

  const limit = limitRaw ? Number(limitRaw) : undefined;
  const offset = offsetRaw ? Number(offsetRaw) : undefined;

  const result = await listMedicalFiles({ categoryId, q, limit, offset });

  return NextResponse.json(result);
}

