import { NextResponse } from "next/server";
import { deleteMedicalBlob } from "@/lib/blob";
import {
  deleteMedicalFile,
  getMedicalFileById,
  updateMedicalFile,
  ensureSchema,
} from "@/lib/db";
import { updateFileSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<Record<string, string>> }
) {
  await ensureSchema();

  const id = (await context.params).id;
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  const json = await request.json().catch(() => null);
  const parsed = updateFileSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const { title, categoryId } = parsed.data;
  await updateMedicalFile({
    id,
    title: title && title.trim().length ? title.trim() : undefined,
    categoryId,
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<Record<string, string>> }
) {
  await ensureSchema();

  const id = (await context.params).id;
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  // Read before delete so we can delete the blob.
  const existing = await getMedicalFileById(id);
  if (existing?.blob_url) {
    await deleteMedicalBlob(existing.blob_url);
  }

  await deleteMedicalFile(id);
  return NextResponse.json({ ok: true });
}

