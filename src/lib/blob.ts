import { del, put } from "@vercel/blob";
import path from "path";
import fs from "fs/promises";

function sanitizePathSegment(input: string) {
  return input
    .trim()
    .replaceAll("\\", "/")
    .replace(/[^a-zA-Z0-9._-]+/g, "-");
}

export type UploadedBlob = {
  blobUrl: string;
  downloadUrl: string;
  pathname: string;
  contentType: string;
};

export async function uploadMedicalBlob(params: {
  file: File;
  categoryId: string;
}): Promise<UploadedBlob> {
  const useLocal =
    !process.env.BLOB_READ_WRITE_TOKEN &&
    !process.env.VERCEL_BLOB_READ_WRITE_TOKEN; // just in case

  const random = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now());
  const original = params.file.name || "file";
  const fileName = `${random}-${sanitizePathSegment(original)}`;

  if (useLocal) {
    const diskDir = path.join(process.cwd(), "public", "uploads", "medical", params.categoryId);
    const diskPath = path.join(diskDir, fileName);
    await fs.mkdir(diskDir, { recursive: true });

    const bytes = Buffer.from(await params.file.arrayBuffer());
    await fs.writeFile(diskPath, bytes);

    const publicUrl = `/uploads/medical/${params.categoryId}/${fileName}`;
    return {
      blobUrl: publicUrl,
      downloadUrl: publicUrl,
      pathname: publicUrl,
      contentType: params.file.type || "application/octet-stream",
    };
  }

  const pathname = `medical/${params.categoryId}/${fileName}`;
  const blob = await put(pathname, params.file, {
    access: "public",
    contentType: params.file.type || undefined,
    addRandomSuffix: false,
  });

  return {
    blobUrl: blob.url,
    downloadUrl: blob.downloadUrl,
    pathname: blob.pathname,
    contentType: blob.contentType,
  };
}

export async function deleteMedicalBlob(blobUrl: string) {
  const useLocal =
    !process.env.BLOB_READ_WRITE_TOKEN &&
    !process.env.VERCEL_BLOB_READ_WRITE_TOKEN;

  if (useLocal) {
    if (blobUrl.startsWith("/uploads/")) {
      const diskPath = path.join(process.cwd(), "public", blobUrl.replace(/^\/+/, ""));
      await fs.unlink(diskPath).catch(() => null);
    }
    return;
  }

  await del(blobUrl);
}

