import { parseBibleFile, parseGetBible, decodeBibleBytes, type ParsedBible, type RawBook } from "./bibleImport";

export type BibleVersionInfo = {
  id: string;
  label: string;
  name: string;
  loading: string;
  error: string;
  builtin: boolean;
};

export type ApiBible = {
  id: string;
  name: string;
  language: string;
  license: string;
};

const CATALOG_KEY = "sanctuary:bible-catalog";
const DB_NAME = "gracecast-bibles";
const STORE = "bibles";
const GETBIBLE = "https://api.getbible.net/v2";

const BUILTIN: BibleVersionInfo[] = [
  { id: "kjv", label: "KJV", name: "King James Version", loading: "Loading King James Version…", error: "The KJV text could not be loaded.", builtin: true },
  { id: "asv", label: "ASV", name: "American Standard Version", loading: "Loading American Standard Version…", error: "The ASV text could not be loaded.", builtin: true },
];

const FREE_LICENSE = /public domain|creative commons|gpl|gfdl|freely distributable/i;

let imported: BibleVersionInfo[] = readCatalog();
const listeners = new Set<() => void>();

export function builtinBibles() {
  return BUILTIN;
}

export function listBibleVersions() {
  return [...BUILTIN, ...imported];
}

export function bibleVersionInfo(id: string) {
  return listBibleVersions().find((entry) => entry.id === id) || BUILTIN[0];
}

export function subscribeBibleVersions(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function isBuiltinBible(id: string) {
  return id === "kjv" || id === "asv";
}

export async function readImportedBible(id: string): Promise<RawBook[] | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).get(id);
    request.onsuccess = () => resolve((request.result as RawBook[] | undefined) || null);
    request.onerror = () => reject(request.error);
  });
}

export async function importBibleFile(file: File) {
  const buffer = await file.arrayBuffer();
  return saveParsedBible(parseBibleFile(file.name, decodeBibleBytes(buffer)), `local:${slug(file.name)}`);
}

export async function importBibleText(filename: string, text: string) {
  return saveParsedBible(parseBibleFile(filename, text), `local:${slug(filename)}`);
}

export async function listApiBibles(): Promise<ApiBible[]> {
  const response = await fetch(`${GETBIBLE}/translations.json`);
  if (!response.ok) throw new Error("The Bible list could not be downloaded.");
  const data = await response.json() as Record<string, { translation?: string; abbreviation?: string; language?: string; lang?: string; distribution_license?: string }>;
  return Object.values(data)
    .filter((entry) => entry.abbreviation && FREE_LICENSE.test(entry.distribution_license || ""))
    .map((entry) => ({
      id: String(entry.abbreviation),
      name: entry.translation || String(entry.abbreviation),
      language: entry.language || entry.lang || "",
      license: entry.distribution_license || "",
    }))
    .sort((a, b) => {
      const english = Number(b.language === "English") - Number(a.language === "English");
      return english || a.name.localeCompare(b.name);
    });
}

export async function importApiBible(id: string) {
  const response = await fetch(`${GETBIBLE}/${encodeURIComponent(id)}.json`);
  if (!response.ok) throw new Error("That Bible could not be downloaded.");
  const parsed = parseGetBible(await response.json());
  return saveParsedBible(parsed, `api:${id}`);
}

export async function removeImportedBible(id: string) {
  if (isBuiltinBible(id)) return;
  imported = imported.filter((entry) => entry.id !== id);
  writeCatalog(imported);
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
  notify();
}

async function saveParsedBible(parsed: ParsedBible, id: string) {
  const info: BibleVersionInfo = {
    id,
    label: parsed.label,
    name: parsed.name,
    loading: `Loading ${parsed.name}…`,
    error: `${parsed.name} could not be loaded.`,
    builtin: false,
  };
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).put(parsed.books, id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
  imported = [...imported.filter((entry) => entry.id !== id), info];
  writeCatalog(imported);
  notify();
  return { ...info, format: parsed.format };
}

function readCatalog(): BibleVersionInfo[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CATALOG_KEY) || "[]") as BibleVersionInfo[];
    return Array.isArray(raw) ? raw.filter((entry) => entry?.id && entry.label && !isBuiltinBible(entry.id)).map((entry) => ({
      ...entry,
      builtin: false,
      loading: entry.loading || `Loading ${entry.name || entry.label}…`,
      error: entry.error || `${entry.name || entry.label} could not be loaded.`,
    })) : [];
  } catch {
    return [];
  }
}

function writeCatalog(entries: BibleVersionInfo[]) {
  localStorage.setItem(CATALOG_KEY, JSON.stringify(entries));
}

function notify() {
  listeners.forEach((listener) => listener());
}

function slug(value: string) {
  return value.toLowerCase().replace(/\.[^.]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "bible";
}

function openDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
