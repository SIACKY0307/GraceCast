import { bibleVersionInfo, isBuiltinBible, listBibleVersions, readImportedBible } from "./bibleLibrary";

export type VerseHit = {
  book: string;
  chapter: number;
  verse: number;
  text: string;
};

export type BibleTranslation = string;

export { listBibleVersions, subscribeBibleVersions, bibleVersionInfo } from "./bibleLibrary";
export type { BibleVersionInfo } from "./bibleLibrary";

const STORAGE_KEY = "sanctuary:bible-version";

type RawBook = { abbrev: string; name: string; chapters: string[][] };

type Book = RawBook & { aliases: string[] };

type Alias = { alias: string; bookIndex: number };

type BibleState = { books: Book[]; aliases: Alias[] };

const cache: Partial<Record<BibleTranslation, BibleState>> = {};
const loading: Partial<Record<BibleTranslation, Promise<void>>> = {};

function normalizeVersion(value?: string | null): BibleTranslation {
  if (value && listBibleVersions().some((entry) => entry.id === value)) return value;
  return "kjv";
}

export function getBibleVersion(): BibleTranslation {
  try {
    return normalizeVersion(localStorage.getItem(STORAGE_KEY));
  } catch {
    return "kjv";
  }
}

export function setBibleVersion(version: BibleTranslation) {
  try {
    localStorage.setItem(STORAGE_KEY, version);
  } catch {
    /* ignore */
  }
}

export function bibleReferenceLabel(version?: BibleTranslation) {
  return bibleVersionInfo(normalizeVersion(version)).label;
}

export function forgetBible(version: BibleTranslation) {
  delete cache[version];
  delete loading[version];
}

function versionOf(explicit?: BibleTranslation) {
  return explicit ?? getBibleVersion();
}

function ready(version: BibleTranslation) {
  const state = cache[version];
  if (!state) throw new Error("Bible not loaded");
  return state;
}

function strip(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9:\-\s]/g, "").replace(/\s+/g, " ").trim();
}

const EXTRA: Record<string, string[]> = {
  Genesis: ["gen", "ge"],
  Exodus: ["exo", "ex"],
  Leviticus: ["lev", "le"],
  Numbers: ["num", "nu"],
  Deuteronomy: ["deut", "deu", "dt"],
  Joshua: ["josh", "jos"],
  Judges: ["judg", "jdg", "jg"],
  Ruth: ["rut", "ru"],
  "1 Samuel": ["1 sam", "1sam", "1 sa"],
  "2 Samuel": ["2 sam", "2sam", "2 sa"],
  "1 Kings": ["1 kgs", "1 ki", "1kg"],
  "2 Kings": ["2 kgs", "2 ki", "2kg"],
  "1 Chronicles": ["1 chr", "1 chron", "1 ch"],
  "2 Chronicles": ["2 chr", "2 chron", "2 ch"],
  Ezra: ["ezr"],
  Nehemiah: ["neh"],
  Esther: ["est"],
  Job: ["job"],
  Psalms: ["ps", "psa", "psalm"],
  Proverbs: ["prov", "pro", "pr"],
  Ecclesiastes: ["eccl", "ecc"],
  "Song of Solomon": ["song", "sos", "song of songs"],
  Isaiah: ["isa"],
  Jeremiah: ["jer"],
  Lamentations: ["lam"],
  Ezekiel: ["ezek", "eze"],
  Daniel: ["dan", "da"],
  Hosea: ["hos"],
  Joel: ["joe"],
  Amos: ["amo"],
  Obadiah: ["obad"],
  Jonah: ["jon", "jnh"],
  Micah: ["mic"],
  Nahum: ["nah"],
  Habakkuk: ["hab"],
  Zephaniah: ["zep", "zeph"],
  Haggai: ["hag"],
  Zechariah: ["zech", "zec"],
  Malachi: ["mal"],
  Matthew: ["matt", "mat"],
  Mark: ["mk", "mrk"],
  Luke: ["lk", "luk"],
  John: ["jn", "jhn", "joh", "jo"],
  Acts: ["act"],
  Romans: ["rom", "ro"],
  "1 Corinthians": ["1 cor", "1cor", "1 co"],
  "2 Corinthians": ["2 cor", "2cor", "2 co"],
  Galatians: ["gal"],
  Ephesians: ["eph"],
  Philippians: ["phil", "php"],
  Colossians: ["col"],
  "1 Thessalonians": ["1 thess", "1 thes", "1 th"],
  "2 Thessalonians": ["2 thess", "2 thes", "2 th"],
  "1 Timothy": ["1 tim", "1tim", "1 ti"],
  "2 Timothy": ["2 tim", "2tim", "2 ti"],
  Titus: ["tit"],
  Philemon: ["phm", "phlm"],
  Hebrews: ["heb"],
  James: ["jas", "jam"],
  "1 Peter": ["1 pet", "1pet", "1 pe"],
  "2 Peter": ["2 pet", "2pet", "2 pe"],
  "1 John": ["1 jn", "1jn", "1 jo"],
  "2 John": ["2 jn", "2jn", "2 jo"],
  "3 John": ["3 jn", "3jn", "3 jo"],
  Jude: ["jud"],
  Revelation: ["rev", "re"],
};

function aliasesFor(book: RawBook) {
  const values = new Set<string>();
  const name = strip(book.name);
  values.add(name);
  values.add(name.replace(/\s+/g, ""));
  for (const alias of EXTRA[book.name] || []) values.add(strip(alias));
  const numbered = name.match(/^(\d)\s+(.*)$/);
  if (numbered) {
    const rest = numbered[2];
    const words: Record<string, string[]> = {
      "1": ["i", "1st", "first"],
      "2": ["ii", "2nd", "second"],
      "3": ["iii", "3rd", "third"],
    };
    for (const word of words[numbered[1]] || []) {
      values.add(`${word} ${rest}`);
      values.add(`${word}${rest.replace(/\s+/g, "")}`);
    }
    values.add(`${numbered[1]}${rest}`);
    values.add(`${numbered[1]} ${rest}`);
    values.add(`${numbered[1]}${rest.replace(/\s+/g, "")}`);
  }
  if (book.name === "Psalms") ["psalm", "psalms", "ps"].forEach((alias) => values.add(alias));
  if (book.name === "Song of Solomon") ["song of songs", "canticles", "song of sol"].forEach((alias) => values.add(alias));
  if (book.name === "Revelation") ["revelations", "apocalypse"].forEach((alias) => values.add(alias));
  return [...values].filter(Boolean);
}

export function ensureBible(version?: BibleTranslation) {
  const id = versionOf(version);
  if (!loading[id]) loading[id] = loadBible(id);
  return loading[id]!;
}

async function loadBible(version: BibleTranslation) {
  const raw = isBuiltinBible(version) ? await loadBuiltinBible(version) : await readImportedBible(version);
  if (!raw?.length) throw new Error(`Could not load ${version}`);
  const books = raw.map((book) => ({ ...book, aliases: aliasesFor(book) }));
  const aliases = books.flatMap((book, bookIndex) => book.aliases.map((alias) => ({ alias, bookIndex })));
  aliases.sort((a, b) => b.alias.length - a.alias.length);
  cache[version] = { books, aliases };
}

async function loadBuiltinBible(version: BibleTranslation) {
  const api = window.sanctuary;
  if (api) return api.loadBible(version === "asv" ? "asv" : "kjv");
  return fetch(new URL(`bible/${version}.json`, document.baseURI)).then((res) => {
    if (!res.ok) throw new Error(`Could not load ${version}`);
    return res.json() as Promise<RawBook[]>;
  });
}

export function bibleCatalog(version?: BibleTranslation) {
  const { books } = ready(versionOf(version));
  return books.map((book) => ({ name: book.name, chapters: book.chapters.length }));
}

export function parseReference(input: string, version?: BibleTranslation): { bookIndex: number; chapter: number; start: number; end: number } | null {
  const { books, aliases } = ready(versionOf(version));
  const text = strip(input);
  if (!text) return null;
  for (const entry of aliases) {
    if (!text.startsWith(entry.alias)) continue;
    const next = text[entry.alias.length];
    if (next && /[a-z]/i.test(next)) continue;
    const rest = text.slice(entry.alias.length).trim();
    const match = rest.match(/^(\d+)(?::(\d+)(?:\s*-\s*(\d+))?)?$/);
    if (!match) continue;
    const chapter = Number(match[1]);
    const book = books[entry.bookIndex];
    if (!book || chapter < 1 || chapter > book.chapters.length) return null;
    const verses = book.chapters[chapter - 1];
    const start = match[2] ? Number(match[2]) : 1;
    const end = match[3] ? Number(match[3]) : match[2] ? start : verses.length;
    if (start < 1 || end < start || start > verses.length) return null;
    return { bookIndex: entry.bookIndex, chapter, start, end: Math.min(end, verses.length) };
  }
  return null;
}

export function versesForReference(input: string, version?: BibleTranslation): VerseHit[] {
  const parsed = parseReference(input, version);
  if (!parsed) return [];
  const { books } = ready(versionOf(version));
  const book = books[parsed.bookIndex];
  const chapter = book.chapters[parsed.chapter - 1];
  const hits: VerseHit[] = [];
  for (let verse = parsed.start; verse <= parsed.end; verse += 1) {
    const text = chapter[verse - 1];
    if (text) hits.push({ book: book.name, chapter: parsed.chapter, verse, text });
  }
  return hits;
}

export function searchScripture(input: string, limit = 80, version?: BibleTranslation): { hits: VerseHit[]; total: number } {
  const id = versionOf(version);
  const { books } = ready(id);
  const query = input.trim();
  if (!query || !books.length) return { hits: [], total: 0 };
  const referenced = versesForReference(query, id);
  if (referenced.length) return { hits: referenced, total: referenced.length };
  if (strip(query).length < 2) return { hits: [], total: 0 };
  const needle = query.toLowerCase();
  const hits: VerseHit[] = [];
  let total = 0;
  for (const book of books) {
    for (let chapterIndex = 0; chapterIndex < book.chapters.length; chapterIndex += 1) {
      const chapter = book.chapters[chapterIndex];
      for (let verseIndex = 0; verseIndex < chapter.length; verseIndex += 1) {
        const text = chapter[verseIndex];
        if (!text || !text.toLowerCase().includes(needle)) continue;
        total += 1;
        if (hits.length < limit) hits.push({ book: book.name, chapter: chapterIndex + 1, verse: verseIndex + 1, text });
      }
    }
  }
  return { hits, total };
}