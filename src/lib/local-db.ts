import path from "path";
import fs from "fs/promises";

export type LocalCategory = {
  id: string;
  name: string;
  created_at: string; // ISO
};

export type LocalMedicalFile = {
  id: string;
  title: string;
  category_id: string;
  category_name: string; // denormalized for UI convenience
  blob_url: string;
  download_url: string | null;
  content_type: string | null;
  original_name: string | null;
  size_bytes: number | null;
  created_at: string; // ISO
};

export type LocalMedicalFileView = {
  id: string;
  title: string;
  category_id: string;
  category_name: string;
  blob_url: string;
  download_url: string | null;
  content_type: string | null;
  original_name: string | null;
  size_bytes: number | null;
  created_at: Date;
};

type LocalState = {
  categories: LocalCategory[];
  medical_files: LocalMedicalFile[];
};

function getDataFilePath() {
  const root = process.cwd();
  return path.join(root, "data", "medical-gallery.local.json");
}

async function fileExists(p: string) {
  try {
    await fs.stat(p);
    return true;
  } catch {
    return false;
  }
}

async function readState(): Promise<LocalState> {
  const p = getDataFilePath();
  if (!(await fileExists(p))) {
    return { categories: [], medical_files: [] };
  }
  const raw = await fs.readFile(p, "utf8");
  const parsed = JSON.parse(raw) as LocalState;
  return {
    categories: parsed.categories ?? [],
    medical_files: parsed.medical_files ?? [],
  };
}

async function writeState(state: LocalState) {
  const p = getDataFilePath();
  const dir = path.dirname(p);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(p, JSON.stringify(state, null, 2), "utf8");
}

export async function ensureLocalSchema() {
  // Create state file if missing.
  const p = getDataFilePath();
  if (!(await fileExists(p))) {
    await writeState({ categories: [], medical_files: [] });
  }
}

export async function localListCategories(): Promise<
  Array<{ id: string; name: string; created_at: Date }>
> {
  const state = await readState();
  return state.categories
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => ({ id: c.id, name: c.name, created_at: new Date(c.created_at) }));
}

export async function localCreateCategory(name: string): Promise<
  { id: string; name: string; created_at: Date }
> {
  const state = await readState();
  const existing = state.categories.find((c) => c.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    return { id: existing.id, name: existing.name, created_at: new Date(existing.created_at) };
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const rec: LocalCategory = { id, name, created_at: now };
  state.categories.push(rec);
  await writeState(state);

  return { id: rec.id, name: rec.name, created_at: new Date(rec.created_at) };
}

export async function localListMedicalFiles(params: {
  categoryId?: string;
  q?: string;
  limit?: number;
  offset?: number;
}): Promise<{ items: LocalMedicalFileView[]; total: number }> {
  const state = await readState();
  const limit = params.limit ?? 24;
  const offset = params.offset ?? 0;

  const q = params.q?.trim()?.toLowerCase() ?? "";
  const filterByCategory =
    params.categoryId && params.categoryId !== "all" ? params.categoryId : null;

  let items = state.medical_files.slice();
  if (filterByCategory) {
    items = items.filter((f) => f.category_id === filterByCategory);
  }
  if (q) {
    items = items.filter((f) => {
      const t = f.title?.toLowerCase() ?? "";
      const o = f.original_name?.toLowerCase() ?? "";
      return t.includes(q) || o.includes(q);
    });
  }

  items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const total = items.length;
  const slice = items.slice(offset, offset + limit);

  return {
    total,
    items: slice.map((f) => ({
      id: f.id,
      title: f.title,
      category_id: f.category_id,
      category_name: f.category_name,
      blob_url: f.blob_url,
      download_url: f.download_url,
      content_type: f.content_type,
      original_name: f.original_name,
      size_bytes: f.size_bytes,
      created_at: new Date(f.created_at),
    })),
  };
}

export async function localGetMedicalFileById(id: string): Promise<LocalMedicalFileView | null> {
  const state = await readState();
  const f = state.medical_files.find((x) => x.id === id);
  if (!f) return null;
  return {
    id: f.id,
    title: f.title,
    category_id: f.category_id,
    category_name: f.category_name,
    blob_url: f.blob_url,
    download_url: f.download_url,
    content_type: f.content_type,
    original_name: f.original_name,
    size_bytes: f.size_bytes,
    created_at: new Date(f.created_at),
  };
}

export async function localUpdateMedicalFile(params: {
  id: string;
  title?: string;
  categoryId?: string;
}): Promise<void> {
  const state = await readState();
  const idx = state.medical_files.findIndex((x) => x.id === params.id);
  if (idx === -1) return;

  const file = state.medical_files[idx];
  if (typeof params.title === "string") file.title = params.title;
  if (typeof params.categoryId === "string") {
    file.category_id = params.categoryId;
    const cat = state.categories.find((c) => c.id === params.categoryId);
    file.category_name = cat?.name ?? file.category_name;
  }

  state.medical_files[idx] = file;
  await writeState(state);
}

export async function localDeleteMedicalFile(id: string): Promise<{ blobUrl: string }> {
  const state = await readState();
  const idx = state.medical_files.findIndex((x) => x.id === id);
  if (idx === -1) throw new Error("File not found");
  const file = state.medical_files[idx];
  state.medical_files.splice(idx, 1);
  await writeState(state);
  return { blobUrl: file.blob_url };
}

export async function localCreateMedicalFile(params: {
  title: string;
  categoryId: string;
  blobUrl: string;
  downloadUrl: string | null;
  contentType: string | null;
  originalName: string | null;
  sizeBytes: number | null;
}): Promise<{ id: string }> {
  const state = await readState();
  const cat = state.categories.find((c) => c.id === params.categoryId);
  if (!cat) throw new Error("Category not found");

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const rec: LocalMedicalFile = {
    id,
    title: params.title,
    category_id: params.categoryId,
    category_name: cat.name,
    blob_url: params.blobUrl,
    download_url: params.downloadUrl,
    content_type: params.contentType,
    original_name: params.originalName,
    size_bytes: params.sizeBytes,
    created_at: now,
  };

  state.medical_files.push(rec);
  await writeState(state);
  return { id };
}

