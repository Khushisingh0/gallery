import { sql } from "@vercel/postgres";
import {
  ensureLocalSchema,
  localCreateCategory,
  localCreateMedicalFile,
  localDeleteMedicalFile,
  localGetMedicalFileById,
  localListCategories,
  localListMedicalFiles,
  localUpdateMedicalFile,
} from "@/lib/local-db";

export type CategoryRow = {
  id: string;
  name: string;
  created_at: Date;
};

export type MedicalFileRow = {
  id: string;
  title: string;
  category_id: string;
  category_name: string;
  blob_url: string;
  download_url: string | null;
  content_type: string | null;
  original_name: string | null;
  size_bytes: string | number | null;
  created_at: Date;
};

function shouldUseLocalFallback() {
  // @vercel/postgres expects POSTGRES_URL (or similar). If missing, we fallback for local dev.
  return !process.env.POSTGRES_URL && !process.env.POSTGRES_URL_NON_POOLING && !process.env.DATABASE_URL;
}

export async function ensureSchema() {
  if (shouldUseLocalFallback()) {
    await ensureLocalSchema();
    return;
  }

  // Note: uses Postgres uuid + gen_random_uuid (pgcrypto).
  // If gen_random_uuid isn't available in your database, create the extension.
  await sql`
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS categories (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name text UNIQUE NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS medical_files (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      title text NOT NULL,
      category_id uuid NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
      blob_url text NOT NULL,
      download_url text,
      content_type text,
      original_name text,
      size_bytes bigint,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `;
}

export async function listCategories(): Promise<CategoryRow[]> {
  if (shouldUseLocalFallback()) return localListCategories();
  const result = await sql<CategoryRow>`
    SELECT id, name, created_at
    FROM categories
    ORDER BY name ASC;
  `;
  return result.rows;
}

export async function createCategory(name: string): Promise<CategoryRow> {
  if (shouldUseLocalFallback()) return localCreateCategory(name);
  const result = await sql<CategoryRow>`
    INSERT INTO categories (name)
    VALUES (${name})
    ON CONFLICT (name) DO NOTHING
    RETURNING id, name, created_at;
  `;

  // When ON CONFLICT DO NOTHING happens, RETURNING returns no rows.
  if (result.rowCount === 1 && result.rows[0]) return result.rows[0];

  const existing = await sql<CategoryRow>`
    SELECT id, name, created_at
    FROM categories
    WHERE name = ${name}
    LIMIT 1;
  `;
  if (!existing.rows[0]) {
    throw new Error("Could not create or find category");
  }
  return existing.rows[0];
}

export async function listMedicalFiles(params: {
  categoryId?: string;
  q?: string;
  limit?: number;
  offset?: number;
}): Promise<{ items: MedicalFileRow[]; total: number }> {
  if (shouldUseLocalFallback()) {
    const result = await localListMedicalFiles(params);
    return { items: result.items, total: result.total };
  }

  const limit = params.limit ?? 24;
  const offset = params.offset ?? 0;

  const categoryId =
    params.categoryId && params.categoryId !== "all" ? params.categoryId : null;
  const search = params.q && params.q.trim().length > 0 ? `%${params.q.trim()}%` : null;

  const totalResult = await sql<{ total: string }>`
    SELECT COUNT(*) AS total
    FROM medical_files mf
    INNER JOIN categories c ON c.id = mf.category_id
    WHERE
      (${categoryId}::uuid IS NULL OR mf.category_id = ${categoryId}::uuid)
      AND (${search}::text IS NULL OR mf.title ILIKE ${search} OR mf.original_name ILIKE ${search});
  `;

  const total = Number(totalResult.rows[0]?.total ?? 0);

  const itemsQuery = await sql<MedicalFileRow>`
    SELECT
      mf.id,
      mf.title,
      mf.category_id,
      c.name AS category_name,
      mf.blob_url,
      mf.download_url,
      mf.content_type,
      mf.original_name,
      mf.size_bytes,
      mf.created_at
    FROM medical_files mf
    INNER JOIN categories c ON c.id = mf.category_id
    WHERE
      (${categoryId}::uuid IS NULL OR mf.category_id = ${categoryId}::uuid)
      AND (${search}::text IS NULL OR mf.title ILIKE ${search} OR mf.original_name ILIKE ${search})
    ORDER BY mf.created_at DESC
    LIMIT ${limit}
    OFFSET ${offset};
  `;

  return { items: itemsQuery.rows, total };
}

export async function getMedicalFileById(id: string): Promise<MedicalFileRow | null> {
  if (shouldUseLocalFallback()) return (await localGetMedicalFileById(id)) as MedicalFileRow | null;
  const result = await sql<MedicalFileRow>`
    SELECT
      mf.id,
      mf.title,
      mf.category_id,
      c.name AS category_name,
      mf.blob_url,
      mf.download_url,
      mf.content_type,
      mf.original_name,
      mf.size_bytes,
      mf.created_at
    FROM medical_files mf
    INNER JOIN categories c ON c.id = mf.category_id
    WHERE mf.id = ${id}
    LIMIT 1;
  `;
  return result.rows[0] ?? null;
}

export async function updateMedicalFile(params: {
  id: string;
  title?: string;
  categoryId?: string;
}): Promise<void> {
  if (shouldUseLocalFallback()) {
    await localUpdateMedicalFile(params);
    return;
  }

  if (typeof params.title === "string" && typeof params.categoryId === "string") {
    await sql`
      UPDATE medical_files
      SET title = ${params.title},
          category_id = ${params.categoryId}
      WHERE id = ${params.id};
    `;
    return;
  }

  if (typeof params.title === "string") {
    await sql`
      UPDATE medical_files
      SET title = ${params.title}
      WHERE id = ${params.id};
    `;
    return;
  }

  if (typeof params.categoryId === "string") {
    await sql`
      UPDATE medical_files
      SET category_id = ${params.categoryId}
      WHERE id = ${params.id};
    `;
    return;
  }
}

export async function deleteMedicalFile(id: string): Promise<{ blobUrl: string }> {
  if (shouldUseLocalFallback()) return localDeleteMedicalFile(id);
  const existing = await sql<{ blob_url: string }>`
    SELECT blob_url
    FROM medical_files
    WHERE id = ${id}
    LIMIT 1;
  `;
  const blobUrl = existing.rows[0]?.blob_url;
  if (!blobUrl) throw new Error("File not found");

  await sql`
    DELETE FROM medical_files
    WHERE id = ${id};
  `;

  return { blobUrl };
}

export async function createMedicalFile(params: {
  title: string;
  categoryId: string;
  blobUrl: string;
  downloadUrl: string | null;
  contentType: string | null;
  originalName: string | null;
  sizeBytes: number | null;
}): Promise<{ id: string }> {
  if (shouldUseLocalFallback()) {
    return localCreateMedicalFile(params);
  }

  const result = await sql<{ id: string }>`
    INSERT INTO medical_files (
      title,
      category_id,
      blob_url,
      download_url,
      content_type,
      original_name,
      size_bytes
    )
    VALUES (
      ${params.title},
      ${params.categoryId},
      ${params.blobUrl},
      ${params.downloadUrl},
      ${params.contentType},
      ${params.originalName},
      ${params.sizeBytes}
    )
    RETURNING id;
  `;

  return { id: result.rows[0]?.id };
}

