import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db";
import { uploadMedicalBlob } from "@/lib/blob";
import { createMedicalFile } from "@/lib/db";

export async function POST(request: Request) {
  await ensureSchema();

  const formData = await request.formData();
  const categoryId = formData.get("categoryId");
  const title = formData.get("title");
  const files = formData.getAll("files");

  if (typeof categoryId !== "string" || !categoryId) {
    return NextResponse.json({ error: "Missing categoryId" }, { status: 400 });
  }

  const normalizedTitle = typeof title === "string" ? title.trim() : "";

  const uploaded: Array<{ id: string; blobUrl: string; title: string }> = [];

  if (!files?.length) {
    return NextResponse.json({ error: "No files uploaded" }, { status: 400 });
  }

  for (const file of files) {
    // Next provides `File` instances from multipart form-data, but guard defensively.
    const raw = file as unknown;
    const maybe = raw as {
      name?: unknown;
      type?: unknown;
      size?: unknown;
      arrayBuffer?: unknown;
    };
    if (
      !maybe ||
      typeof maybe.arrayBuffer !== "function" ||
      typeof maybe.name !== "string"
    ) {
      continue;
    }
    const f = raw as unknown as File;
    const blob = await uploadMedicalBlob({ file: f, categoryId });

    const fileTitle = normalizedTitle || f.name;

    const result = await createMedicalFile({
      title: fileTitle,
      categoryId,
      blobUrl: blob.blobUrl,
      downloadUrl: blob.downloadUrl,
      contentType: blob.contentType,
      originalName: f.name,
      sizeBytes: Math.max(0, f.size ?? 0),
    });

    uploaded.push({ id: result.id, blobUrl: blob.blobUrl, title: fileTitle });
  }

  return NextResponse.json({ ok: true, uploaded });
}

