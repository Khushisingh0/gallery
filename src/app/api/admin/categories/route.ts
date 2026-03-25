import { NextResponse } from "next/server";
import { createCategory } from "@/lib/db";
import { createCategorySchema } from "@/lib/validation";

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = createCategorySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid category name" }, { status: 400 });
  }

  const category = await createCategory(parsed.data.name.trim());
  return NextResponse.json({ category });
}

