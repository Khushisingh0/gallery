import { NextResponse } from "next/server";
import { ensureSchema, listCategories } from "@/lib/db";

export async function GET() {
  await ensureSchema();
  const categories = await listCategories();
  return NextResponse.json({ categories });
}

