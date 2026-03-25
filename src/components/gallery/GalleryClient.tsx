"use client";

import { useEffect, useMemo, useState } from "react";

type Category = {
  id: string;
  name: string;
};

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

function isImage(contentType: string | null) {
  return !!contentType && contentType.startsWith("image/");
}

function isPdf(contentType: string | null, url: string) {
  if (contentType === "application/pdf") return true;
  return url.toLowerCase().includes(".pdf");
}

export default function GalleryClient() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [searchInput, setSearchInput] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [items, setItems] = useState<MedicalFile[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [active, setActive] = useState<MedicalFile | null>(null);

  useEffect(() => {
    const run = async () => {
      setError(null);
      try {
        const res = await fetch("/api/categories", { cache: "no-store" });
        if (!res.ok) throw new Error("Failed to load categories");
        const json = (await res.json()) as { categories: Category[] };
        setCategories(json.categories ?? []);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    };
    run();
  }, []);

  // Tiny debounce for search input.
  useEffect(() => {
    const t = window.setTimeout(() => setSearchQuery(searchInput.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (selectedCategoryId !== "all") params.set("categoryId", selectedCategoryId);
        if (searchQuery) params.set("q", searchQuery);
        params.set("limit", "30");
        params.set("offset", "0");

        const res = await fetch(`/api/files?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Failed to load files");
        const json = (await res.json()) as { items: MedicalFile[]; total: number };
        setItems(json.items ?? []);
        setTotal(Number(json.total ?? 0));
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
      }
    };

    run();
  }, [selectedCategoryId, searchQuery]);

  const categoryCounts = useMemo(() => {
    // Optional: UI only; we compute from currently loaded list.
    const m = new Map<string, number>();
    for (const it of items) {
      m.set(it.category_id, (m.get(it.category_id) ?? 0) + 1);
    }
    return m;
  }, [items]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6">
      <section className="rounded-2xl border border-black/5 bg-gradient-to-b from-white to-zinc-50 p-6 shadow-sm dark:from-black/30 dark:to-black/10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-balance text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              Medical File Gallery
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            </p>
          </div>

          <div className="flex flex-col gap-2 md:w-72">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Search
            </label>
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="e.g. MRI, blood, report..."
              className="h-10 rounded-xl border border-black/10 bg-white px-3 text-sm outline-none transition focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/10 dark:bg-black/30 dark:text-zinc-100"
            />
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategoryId("all")}
            className={[
              "rounded-full border px-4 py-2 text-xs font-medium transition",
              selectedCategoryId === "all"
                ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                : "border-black/10 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-white/10 dark:bg-black/20 dark:text-zinc-200 dark:hover:bg-black/10",
            ].join(" ")}
          >
            All
          </button>
          {categories.map((c) => {
            const count = categoryCounts.get(c.id) ?? 0;
            const active = selectedCategoryId === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCategoryId(c.id)}
                className={[
                  "rounded-full border px-4 py-2 text-xs font-medium transition",
                  active
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                    : "border-black/10 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-white/10 dark:bg-black/20 dark:text-zinc-200 dark:hover:bg-black/10",
                ].join(" ")}
              >
                {c.name} <span className="ml-1 opacity-70">({count})</span>
              </button>
            );
          })}
        </div>
      </section>

      {error ? (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      ) : null}

      <section className="mt-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="text-sm text-zinc-600 dark:text-zinc-400">
            {loading ? "Loading..." : `${total} file(s)`}
          </div>
         
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 9 }).map((_, idx) => (
              <div
                key={idx}
                className="animate-pulse rounded-2xl border border-black/5 bg-white p-4"
              >
                <div className="h-40 w-full rounded-xl bg-zinc-100 dark:bg-white/10" />
                <div className="mt-3 h-4 w-2/3 rounded bg-zinc-100 dark:bg-white/10" />
                <div className="mt-2 h-3 w-1/2 rounded bg-zinc-100 dark:bg-white/10" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-black/5 bg-white p-8 text-center text-sm text-zinc-600 dark:bg-black/20 dark:text-zinc-300">
            No medical files found. Try changing the category or search.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((f) => {
              const image = isImage(f.content_type);
              const pdf = isPdf(f.content_type, f.blob_url);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActive(f)}
                  className="group text-left"
                >
                  <div className="h-full rounded-2xl border border-black/5 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:bg-white hover:border-indigo-500/30 hover:shadow-md dark:bg-black/20 dark:hover:bg-white dark:border-white/10">
                    <div className="relative overflow-hidden rounded-xl bg-zinc-50 dark:bg-white/5">
                      {image ? (
                        <img
                          src={f.blob_url}
                          alt={f.title}
                          className="h-44 w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-44 w-full flex-col items-center justify-center gap-2 p-4">
                          <div className="text-3xl">
                            {pdf ? "PDF" : "FILE"}
                          </div>
                          <div className="text-center text-xs font-medium text-zinc-600 dark:text-zinc-300 group-hover:text-zinc-700 dark:group-hover:text-zinc-700">
                            {pdf ? "PDF preview" : "Document"}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-3">
                      <div className="line-clamp-2 text-sm font-semibold text-zinc-900 dark:text-zinc-50 group-hover:text-zinc-900 dark:group-hover:text-zinc-900">
                        {f.title}
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-3 text-xs text-zinc-600 dark:text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-700">
                        <span className="truncate">{f.category_name}</span>
                        <span className="whitespace-nowrap">{formatDate(f.created_at)}</span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {active ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setActive(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl overflow-hidden rounded-2xl border border-white/10 bg-white dark:bg-black"
          >
            <div className="flex items-center justify-between gap-3 border-b border-black/10 bg-white px-4 py-3 dark:border-white/10 dark:bg-black">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                  {active.title}
                </div>
                <div className="text-xs text-zinc-600 dark:text-zinc-400">
                  {active.category_name} {active.content_type ? `• ${active.content_type}` : ""}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActive(null)}
                className="rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-white/10 dark:bg-black/20 dark:text-zinc-200"
              >
                Close
              </button>
            </div>

            <div className="max-h-[70vh] overflow-auto bg-zinc-50 p-4 dark:bg-white/5">
              {isImage(active.content_type) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={active.blob_url}
                  alt={active.title}
                  className="mx-auto max-h-[60vh] w-auto rounded-xl object-contain"
                />
              ) : isPdf(active.content_type, active.blob_url) ? (
                <iframe
                  src={active.blob_url}
                  className="h-[60vh] w-full rounded-xl bg-white"
                  title="PDF preview"
                />
              ) : (
                <div className="rounded-xl border border-black/10 bg-white p-6 text-sm text-zinc-700 dark:border-white/10 dark:bg-black/20 dark:text-zinc-200">
                  Preview not available for this file type.{" "}
                  <a
                    className="font-medium text-indigo-700 hover:underline dark:text-indigo-300"
                    href={active.download_url ?? active.blob_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open file
                  </a>
                </div>
              )}

              <div className="mt-4 flex items-center justify-between gap-3 text-xs text-zinc-600 dark:text-zinc-400">
                <div className="truncate">
                  Original: {active.original_name ?? "—"}
                </div>
                <a
                  className="rounded-lg border border-black/10 bg-white px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50 dark:border-white/10 dark:bg-black/20 dark:text-zinc-200"
                  href={active.download_url ?? active.blob_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Download / Open
                </a>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

