"use client";

import { useEffect, useMemo, useState } from "react";

type Category = { id: string; name: string };

type MedicalFile = {
  id: string;
  title: string;
  category_id: string;
  category_name: string;
  blob_url: string;
  download_url: string | null;
  content_type: string | null;
  original_name: string | null;
  size_bytes: string | number | null;
  created_at: string | Date;
};

function formatDate(value: string | Date) {
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short" });
}

export default function AdminClient() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [setupMsg, setSetupMsg] = useState<string | null>(null);

  const [newCategoryName, setNewCategoryName] = useState<string>("");
  const [categoryBusy, setCategoryBusy] = useState<boolean>(false);

  const [uploadTitle, setUploadTitle] = useState<string>("");
  const [uploadCategoryId, setUploadCategoryId] = useState<string>("");
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadBusy, setUploadBusy] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadOk, setUploadOk] = useState<string | null>(null);

  const [fileCategoryId, setFileCategoryId] = useState<string>("all");
  const [fileSearchInput, setFileSearchInput] = useState<string>("");
  const [fileSearchQuery, setFileSearchQuery] = useState<string>("");
  const [files, setFiles] = useState<MedicalFile[]>([]);
  const [filesTotal, setFilesTotal] = useState<number>(0);
  const [filesBusy, setFilesBusy] = useState<boolean>(false);
  const [filesError, setFilesError] = useState<string | null>(null);

  // Draft edits keyed by file id.
  const [drafts, setDrafts] = useState<
    Record<string, { title: string; categoryId: string }>
  >({});

  const [refreshIndex, setRefreshIndex] = useState<number>(0);

  useEffect(() => {
    const run = async () => {
      const res = await fetch("/api/categories", { cache: "no-store" });
      const json = (await res.json()) as { categories: Category[] };
      setCategories(json.categories ?? []);
      if (!uploadCategoryId && (json.categories?.[0]?.id ?? "")) {
        setUploadCategoryId(json.categories[0].id);
      }
    };
    run().catch(() => null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshIndex]);

  useEffect(() => {
    const t = window.setTimeout(
      () => setFileSearchQuery(fileSearchInput.trim()),
      300
    );
    return () => window.clearTimeout(t);
  }, [fileSearchInput]);

  useEffect(() => {
    const run = async () => {
      setFilesBusy(true);
      setFilesError(null);
      try {
        const params = new URLSearchParams();
        if (fileCategoryId !== "all") params.set("categoryId", fileCategoryId);
        if (fileSearchQuery) params.set("q", fileSearchQuery);
        params.set("limit", "100");
        params.set("offset", "0");

        const res = await fetch(`/api/files?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Failed to load admin file list");
        const json = (await res.json()) as { items: MedicalFile[]; total: number };
        setFiles(json.items ?? []);
        setFilesTotal(Number(json.total ?? 0));

        // Reset drafts for visible items to match server data.
        setDrafts((prev) => {
          const next: typeof prev = { ...prev };
          for (const it of json.items ?? []) {
            next[it.id] = next[it.id] ?? {
              title: it.title,
              categoryId: it.category_id,
            };
          }
          return next;
        });
      } catch (e) {
        setFilesError(e instanceof Error ? e.message : String(e));
      } finally {
        setFilesBusy(false);
      }
    };
    run();
  }, [fileCategoryId, fileSearchQuery, refreshIndex]);

  async function setupDb() {
    setSetupMsg("Setting up schema...");
    try {
      const res = await fetch("/api/admin/setup", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Setup failed");
      setSetupMsg("Schema ready.");
      setRefreshIndex((x) => x + 1);
    } catch (e) {
      setSetupMsg(e instanceof Error ? e.message : String(e));
    }
  }

  async function addCategory() {
    const name = newCategoryName.trim();
    if (!name) return;
    setCategoryBusy(true);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.error ?? "Could not create category");
      }
      setNewCategoryName("");
      setSetupMsg("Category added.");
      setRefreshIndex((x) => x + 1);
    } catch (e) {
      setSetupMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setCategoryBusy(false);
    }
  }

  async function onUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    setUploadBusy(true);
    setUploadError(null);
    setUploadOk(null);

    try {
      if (!uploadCategoryId) throw new Error("Select a category");
      if (!uploadFiles.length) throw new Error("Select at least one file");

      const form = new FormData();
      form.append("categoryId", uploadCategoryId);
      if (uploadTitle.trim()) form.append("title", uploadTitle.trim());
      for (const f of uploadFiles) form.append("files", f);

      const res = await fetch("/api/admin/files/upload", {
        method: "POST",
        credentials: "include",
        body: form,
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.error ?? "Upload failed");
      }
      const json = (await res.json()) as { ok: boolean; uploaded: Array<{ id: string }> };
      setUploadOk(`Uploaded ${json.uploaded?.length ?? 0} file(s).`);
      setUploadTitle("");
      setUploadFiles([]);
      setRefreshIndex((x) => x + 1);
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : String(e));
    } finally {
      setUploadBusy(false);
    }
  }

  async function saveFile(id: string) {
    const d = drafts[id];
    if (!d) return;

    const payload: { title?: string; categoryId?: string } = {};
    payload.title = d.title;
    payload.categoryId = d.categoryId;

    const res = await fetch(`/api/admin/files/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      throw new Error(json?.error ?? "Update failed");
    }
    setRefreshIndex((x) => x + 1);
  }

  async function deleteFile(id: string) {
    const ok = window.confirm("Delete this medical file? This cannot be undone.");
    if (!ok) return;
    const res = await fetch(`/api/admin/files/${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      throw new Error(json?.error ?? "Delete failed");
    }
    setRefreshIndex((x) => x + 1);
  }

  const categoryOptions = useMemo(() => categories.slice().sort((a, b) => a.name.localeCompare(b.name)), [categories]);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-black/5 bg-white p-6 shadow-sm dark:bg-black/20 dark:border-white/10">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
              Admin Panel
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Upload and manage medical files with selectable categories.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={setupDb}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-60"
            >
              Setup DB
            </button>
          </div>
        </div>

        {setupMsg ? (
          <div className="mt-3 text-sm text-zinc-700 dark:text-zinc-200">{setupMsg}</div>
        ) : null}
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-black/5 bg-white p-6 shadow-sm dark:bg-black/20 dark:border-white/10">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
            Categories
          </h3>
          <div className="mt-3 flex flex-col gap-3">
            <div className="flex gap-2">
              <input
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="e.g. Radiology, Lab Reports..."
                className="h-10 flex-1 rounded-xl border border-black/10 bg-white px-3 text-sm outline-none transition focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-black/30 dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={addCategory}
                disabled={categoryBusy || newCategoryName.trim().length < 2}
                className="h-10 rounded-xl bg-zinc-900 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-zinc-100"
              >
                Add
              </button>
            </div>

            <div className="mt-2 flex flex-wrap gap-2">
              {categoryOptions.length ? (
                categoryOptions.map((c) => (
                  <span
                    key={c.id}
                    className="rounded-full border border-black/10 bg-zinc-50 px-3 py-1 text-xs text-zinc-700 dark:border-white/10 dark:bg-black/30 dark:text-zinc-200"
                  >
                    {c.name}
                  </span>
                ))
              ) : (
                <div className="text-sm text-zinc-600 dark:text-zinc-400">
                  No categories yet. Click “Setup DB” then add one.
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-black/5 bg-white p-6 shadow-sm dark:bg-black/20 dark:border-white/10">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
            Upload Medical Files
          </h3>

          <form className="mt-3 flex flex-col gap-3" onSubmit={onUploadSubmit}>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Category
              </label>
              <select
                value={uploadCategoryId}
                onChange={(e) => setUploadCategoryId(e.target.value)}
                className="h-10 rounded-xl border border-black/10 bg-white px-3 text-sm outline-none transition focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-black/30 dark:text-zinc-100"
              >
                <option value="">Select category</option>
                {categoryOptions.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Title (optional)
              </label>
              <input
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="Same title for all files, or leave blank to use filename"
                className="h-10 rounded-xl border border-black/10 bg-white px-3 text-sm outline-none transition focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-black/30 dark:text-zinc-100"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Files
              </label>
              <input
                type="file"
                multiple
                onChange={(e) => {
                  const list = e.target.files ? Array.from(e.target.files) : [];
                  setUploadFiles(list);
                }}
                className="text-sm text-zinc-700 file:mr-4 file:rounded-xl file:border-0 file:bg-indigo-600 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-indigo-500 dark:text-zinc-200"
              />
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                Selected: {uploadFiles.length}
              </div>
            </div>

            {uploadError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
                {uploadError}
              </div>
            ) : null}

            {uploadOk ? (
              <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700 dark:border-green-900/50 dark:bg-green-950/30 dark:text-green-200">
                {uploadOk}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={uploadBusy || !uploadFiles.length || !uploadCategoryId}
              className="h-10 rounded-xl bg-zinc-900 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-zinc-100"
            >
              {uploadBusy ? "Uploading..." : "Upload"}
            </button>
          </form>
        </div>
      </section>

      <section className="rounded-2xl border border-black/5 bg-white p-6 shadow-sm dark:bg-black/20 dark:border-white/10">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
              Manage Files
            </h3>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Update title/category or delete files.
            </p>
          </div>

          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Category
              </label>
              <select
                value={fileCategoryId}
                onChange={(e) => setFileCategoryId(e.target.value)}
                className="h-10 w-56 rounded-xl border border-black/10 bg-white px-3 text-sm outline-none transition focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-black/30 dark:text-zinc-100"
              >
                <option value="all">All</option>
                {categoryOptions.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Search
              </label>
              <input
                value={fileSearchInput}
                onChange={(e) => setFileSearchInput(e.target.value)}
                placeholder="Filter by title/original name..."
                className="h-10 w-72 rounded-xl border border-black/10 bg-white px-3 text-sm outline-none transition focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-black/30 dark:text-zinc-100"
              />
            </div>
          </div>
        </div>

        {filesError ? (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
            {filesError}
          </div>
        ) : null}

        <div className="mt-4 overflow-x-auto">
          {filesBusy ? (
            <div className="py-8 text-sm text-zinc-600 dark:text-zinc-400">
              Loading...
            </div>
          ) : files.length === 0 ? (
            <div className="py-8 text-sm text-zinc-600 dark:text-zinc-400">
              No files found.
            </div>
          ) : (
            <table className="min-w-[820px] w-full border-separate border-spacing-0">
              <thead>
                <tr className="text-left text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  <th className="w-[220px] px-3 py-2">Title</th>
                  <th className="w-[240px] px-3 py-2">Category</th>
                  <th className="px-3 py-2">Original</th>
                  <th className="w-[120px] px-3 py-2">Date</th>
                  <th className="w-[190px] px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {files.map((f) => {
                  const d = drafts[f.id] ?? { title: f.title, categoryId: f.category_id };
                  return (
                    <tr
                      key={f.id}
                      className="border-t border-black/5 dark:border-white/10"
                    >
                      <td className="px-3 py-3 align-top">
                        <input
                          value={d.title}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [f.id]: { ...d, title: e.target.value },
                            }))
                          }
                          className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none transition focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-black/30 dark:text-zinc-100"
                        />
                      </td>
                      <td className="px-3 py-3 align-top">
                        <select
                          value={d.categoryId}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [f.id]: { ...d, categoryId: e.target.value },
                            }))
                          }
                          className="h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none transition focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-black/30 dark:text-zinc-100"
                        >
                          {categoryOptions.map((c) => (
                            <option value={c.id} key={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <div className="max-w-[260px] truncate text-sm text-zinc-700 dark:text-zinc-200">
                          {f.original_name ?? "—"}
                        </div>
                        <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                          {f.content_type ?? "unknown"}
                        </div>
                      </td>
                      <td className="px-3 py-3 align-top text-sm text-zinc-600 dark:text-zinc-400">
                        {formatDate(f.created_at)}
                      </td>
                      <td className="px-3 py-3 align-top text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await saveFile(f.id);
                              } catch (e) {
                                window.alert(
                                  e instanceof Error ? e.message : String(e)
                                );
                              }
                            }}
                            className="rounded-xl border border-black/10 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 shadow-sm transition hover:bg-zinc-50 dark:border-white/10 dark:bg-black/30 dark:text-zinc-200 dark:hover:bg-black/20"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteFile(f.id);
                              } catch (e) {
                                window.alert(
                                  e instanceof Error ? e.message : String(e)
                                );
                              }
                            }}
                            className="rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-red-500"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
          Showing up to 100 results. Total: {filesTotal}
        </div>
      </section>
    </div>
  );
}

