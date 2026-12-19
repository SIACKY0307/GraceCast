export type RawBook = { abbrev: string; name: string; chapters: string[][] };

export type ParsedBible = {
  name: string;
  label: string;
  format: string;
  books: RawBook[];
};

const OSIS_BOOKS: Record<string, string> = {
  Gen: "Genesis", Exod: "Exodus", Lev: "Leviticus", Num: "Numbers", Deut: "Deuteronomy",
  Josh: "Joshua", Judg: "Judges", Ruth: "Ruth", "1Sam": "1 Samuel", "2Sam": "2 Samuel",
  "1Kgs": "1 Kings", "2Kgs": "2 Kings", "1Chr": "1 Chronicles", "2Chr": "2 Chronicles",
  Ezra: "Ezra", Neh: "Nehemiah", Esth: "Esther", Job: "Job", Ps: "Psalms", Prov: "Proverbs",
  Eccl: "Ecclesiastes", Song: "Song of Solomon", Isa: "Isaiah", Jer: "Jeremiah", Lam: "Lamentations",
  Ezek: "Ezekiel", Dan: "Daniel", Hos: "Hosea", Joel: "Joel", Amos: "Amos", Obad: "Obadiah",
  Jonah: "Jonah", Mic: "Micah", Nah: "Nahum", Hab: "Habakkuk", Zeph: "Zephaniah", Hag: "Haggai",
  Zech: "Zechariah", Mal: "Malachi", Matt: "Matthew", Mark: "Mark", Luke: "Luke", John: "John",
  Acts: "Acts", Rom: "Romans", "1Cor": "1 Corinthians", "2Cor": "2 Corinthians", Gal: "Galatians",
  Eph: "Ephesians", Phil: "Philippians", Col: "Colossians", "1Thess": "1 Thessalonians",
  "2Thess": "2 Thessalonians", "1Tim": "1 Timothy", "2Tim": "2 Timothy", Titus: "Titus",
  Phlm: "Philemon", Heb: "Hebrews", Jas: "James", "1Pet": "1 Peter", "2Pet": "2 Peter",
  "1John": "1 John", "2John": "2 John", "3John": "3 John", Jude: "Jude", Rev: "Revelation",
};

const BOOK_NUMBERS: Record<number, string> = {
  1: "Genesis", 2: "Exodus", 3: "Leviticus", 4: "Numbers", 5: "Deuteronomy", 6: "Joshua",
  7: "Judges", 8: "Ruth", 9: "1 Samuel", 10: "2 Samuel", 11: "1 Kings", 12: "2 Kings",
  13: "1 Chronicles", 14: "2 Chronicles", 15: "Ezra", 16: "Nehemiah", 17: "Esther", 18: "Job",
  19: "Psalms", 20: "Proverbs", 21: "Ecclesiastes", 22: "Song of Solomon", 23: "Isaiah",
  24: "Jeremiah", 25: "Lamentations", 26: "Ezekiel", 27: "Daniel", 28: "Hosea", 29: "Joel",
  30: "Amos", 31: "Obadiah", 32: "Jonah", 33: "Micah", 34: "Nahum", 35: "Habakkuk",
  36: "Zephaniah", 37: "Haggai", 38: "Zechariah", 39: "Malachi", 40: "Matthew", 41: "Mark",
  42: "Luke", 43: "John", 44: "Acts", 45: "Romans", 46: "1 Corinthians", 47: "2 Corinthians",
  48: "Galatians", 49: "Ephesians", 50: "Philippians", 51: "Colossians", 52: "1 Thessalonians",
  53: "2 Thessalonians", 54: "1 Timothy", 55: "2 Timothy", 56: "Titus", 57: "Philemon",
  58: "Hebrews", 59: "James", 60: "1 Peter", 61: "2 Peter", 62: "1 John", 63: "2 John",
  64: "3 John", 65: "Jude", 66: "Revelation",
};

export function decodeBibleBytes(buffer: ArrayBuffer) {
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(buffer);
  if (!utf8.includes("\uFFFD")) return utf8.replace(/^\uFEFF/, "");
  return new TextDecoder("windows-1252").decode(buffer).replace(/^\uFEFF/, "");
}

export function parseBibleFile(filename: string, text: string): ParsedBible {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("That file is empty.");
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) return parseJsonBible(filename, trimmed);
  if (trimmed.startsWith("<")) return parseXmlBible(filename, trimmed);
  throw new Error("That file is not a Bible JSON or XML file.");
}

export function parseGetBible(data: unknown): ParsedBible {
  const raw = data as {
    translation?: string;
    abbreviation?: string;
    books?: { nr?: number; name?: string; chapters?: { chapter?: number; verses?: { verse?: number; text?: string }[] }[] }[];
  };
  if (!raw?.books?.length) throw new Error("The downloaded Bible had no books.");
  const books = raw.books.map((book, index) => bookFromChapters(
    book.name || BOOK_NUMBERS[book.nr || index + 1] || `Book ${index + 1}`,
    numberedChapters((book.chapters || []).map((chapter, chapterIndex) => ({
      number: chapter.chapter || chapterIndex + 1,
      verses: chapter.verses || [],
    }))),
    book.nr,
  ));
  const name = raw.translation || raw.abbreviation || "Bible";
  return { name, label: shortLabel(raw.abbreviation || name), format: "GetBible", books: requireBooks(books) };
}

function parseJsonBible(filename: string, text: string): ParsedBible {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That JSON file could not be read.");
  }
  if (Array.isArray(data)) {
    const books = data.map((entry, index) => {
      const book = entry as { abbrev?: string; name?: string; chapters?: unknown };
      if (!book?.name || !Array.isArray(book.chapters)) throw new Error("That JSON is not a GraceCast Bible.");
      return {
        abbrev: book.abbrev || abbrevFor(book.name, index + 1),
        name: book.name,
        chapters: book.chapters.map((chapter) => Array.isArray(chapter) ? chapter.map((verse) => cleanText(String(verse ?? ""))) : []),
      };
    });
    const name = nameFromFile(filename);
    return { name, label: shortLabel(name), format: "JSON", books: requireBooks(books) };
  }
  const object = data as { name?: string; translation?: string; abbreviation?: string; books?: unknown };
  if (object && Array.isArray(object.books)) {
    const first = object.books[0] as { chapters?: unknown; name?: string } | undefined;
    if (first && Array.isArray(first.chapters) && first.chapters[0] && typeof first.chapters[0] === "object" && !Array.isArray(first.chapters[0])) {
      if ((first.chapters[0] as { verses?: unknown }).verses) {
        if ((object as { abbreviation?: string }).abbreviation && (first as { nr?: number }).nr) return parseGetBible(object);
        return parseFreeShowBible(filename, object as Parameters<typeof parseFreeShowBible>[1]);
      }
    }
    if (first && Array.isArray(first.chapters) && Array.isArray((first.chapters as unknown[])[0])) {
      const books = (object.books as { abbrev?: string; name?: string; chapters: string[][] }[]).map((book, index) => ({
        abbrev: book.abbrev || abbrevFor(book.name || `Book ${index + 1}`, index + 1),
        name: book.name || `Book ${index + 1}`,
        chapters: book.chapters.map((chapter) => chapter.map((verse) => cleanText(String(verse ?? "")))),
      }));
      const name = object.name || nameFromFile(filename);
      return { name, label: shortLabel(object.abbreviation || name), format: "JSON", books: requireBooks(books) };
    }
  }
  throw new Error("That JSON file is not a supported Bible format.");
}

function parseFreeShowBible(filename: string, data: { name?: string; books?: { number?: number; name?: string; chapters?: { number?: number; verses?: { number?: number; text?: string }[] }[] }[] }): ParsedBible {
  const books = (data.books || []).map((book, index) => bookFromChapters(
    book.name || BOOK_NUMBERS[book.number || index + 1] || `Book ${index + 1}`,
    numberedChapters((book.chapters || []).map((chapter, chapterIndex) => ({
      number: chapter.number || chapterIndex + 1,
      verses: (chapter.verses || []).map((verse) => ({ verse: verse.number, text: verse.text })),
    }))),
    book.number,
  ));
  const name = data.name || nameFromFile(filename);
  return { name, label: shortLabel(name), format: "FreeShow", books: requireBooks(books) };
}

function parseXmlBible(filename: string, text: string): ParsedBible {
  const xml = new DOMParser().parseFromString(text, "application/xml");
  if (xml.querySelector("parsererror")) throw new Error("That XML file could not be read.");
  const root = xml.documentElement;
  const tag = root.tagName.toLowerCase();
  if (tag === "xmlbible" || xml.querySelector("BIBLEBOOK, biblebook")) return parseZefania(filename, xml);
  if (tag === "osis" || xml.querySelector("osisText, osistext")) return parseOsis(filename, xml);
  if (xml.querySelector("bible > b, BIBLE > B, bible > B")) return parseOpenSong(filename, xml);
  if (xml.querySelector("book chapter verse, BOOK CHAPTER VERSE, book > chapter > verse")) return parseNamedXml(filename, xml);
  throw new Error("That XML file is not a supported Bible format.");
}

function parseZefania(filename: string, xml: Document): ParsedBible {
  const root = xml.documentElement;
  const books = [...xml.querySelectorAll("BIBLEBOOK, biblebook")].map((book, index) => {
    const number = Number(attr(book, "bnumber") || index + 1);
    const name = attr(book, "bname") || BOOK_NUMBERS[number] || `Book ${number}`;
    const chapters = numberedChapters([...book.querySelectorAll("CHAPTER, chapter")].map((chapter, chapterIndex) => ({
      number: Number(attr(chapter, "cnumber") || chapterIndex + 1),
      verses: [...chapter.querySelectorAll("VERS, vers")].map((verse) => ({
        verse: Number(attr(verse, "vnumber") || 0),
        text: verse.textContent || "",
      })),
    })));
    return bookFromChapters(name, chapters, number, attr(book, "bsname"));
  });
  const name = attr(root, "biblename") || xml.querySelector("INFORMATION title, information title")?.textContent?.trim() || nameFromFile(filename);
  return { name, label: shortLabel(name), format: "Zefania", books: requireBooks(books) };
}

function parseOpenSong(filename: string, xml: Document): ParsedBible {
  const root = xml.querySelector("bible, BIBLE") || xml.documentElement;
  const books = [...root.querySelectorAll(":scope > b, :scope > B")].map((book, index) => {
    const number = Number(attr(book, "n") || index + 1);
    const named = attr(book, "name");
    const rawName = named || (Number.isFinite(number) && BOOK_NUMBERS[number] && /^\d+$/.test(attr(book, "n") || "") ? BOOK_NUMBERS[number] : attr(book, "n")) || `Book ${index + 1}`;
    const chapters = numberedChapters([...book.querySelectorAll(":scope > c, :scope > C")].map((chapter, chapterIndex) => ({
      number: Number(attr(chapter, "n") || chapterIndex + 1),
      verses: [...chapter.querySelectorAll(":scope > v, :scope > V")].map((verse) => ({
        verse: Number(attr(verse, "n") || 0),
        text: verse.textContent || "",
      })),
    })));
    return bookFromChapters(rawName, chapters, Number.isFinite(number) ? number : index + 1);
  });
  const name = attr(root, "n") || attr(root, "name") || nameFromFile(filename);
  return { name, label: shortLabel(name), format: "OpenSong", books: requireBooks(books) };
}

function parseNamedXml(filename: string, xml: Document): ParsedBible {
  const root = xml.documentElement;
  const books = [...xml.querySelectorAll("book, BOOK")].filter((book) => book.querySelector("chapter, CHAPTER")).map((book, index) => {
    const number = Number(attr(book, "number") || attr(book, "n") || index + 1);
    const name = attr(book, "name") || attr(book, "n") || BOOK_NUMBERS[number] || `Book ${index + 1}`;
    const chapters = numberedChapters([...book.querySelectorAll("chapter, CHAPTER")].map((chapter, chapterIndex) => ({
      number: Number(attr(chapter, "number") || attr(chapter, "n") || chapterIndex + 1),
      verses: [...chapter.querySelectorAll("verse, VERSE")].map((verse) => ({
        verse: Number(attr(verse, "number") || attr(verse, "n") || 0),
        text: verse.textContent || "",
      })),
    })));
    return bookFromChapters(name, chapters, number);
  });
  const name = attr(root, "translation") || attr(root, "name") || attr(root, "biblename") || nameFromFile(filename);
  const format = xml.querySelector("testament, TESTAMENT") ? "EasyWorship" : "XML";
  return { name, label: shortLabel(name), format, books: requireBooks(books) };
}

function parseOsis(filename: string, xml: Document): ParsedBible {
  const work = xml.querySelector("osisText, osistext");
  const books = [...xml.querySelectorAll("div[type='book'], div[type='Book']")].map((book, index) => {
    const osisId = attr(book, "osisID") || attr(book, "osisId") || "";
    const title = book.querySelector("title")?.textContent?.trim();
    const name = title || OSIS_BOOKS[osisId] || osisId || `Book ${index + 1}`;
    let chapters = numberedChapters([...book.querySelectorAll("chapter")].map((chapter, chapterIndex) => {
      const id = attr(chapter, "osisID") || attr(chapter, "osisId") || attr(chapter, "sID") || "";
      return {
        number: Number(id.split(".").pop() || chapterIndex + 1),
        verses: osisVerses(chapter),
      };
    }));
    if (!chapters.some((chapter) => chapter.some((verse) => verse.trim()))) {
      const grouped = new Map<number, { verse: number; text: string }[]>();
      for (const verse of [...book.querySelectorAll("verse")]) {
        const id = attr(verse, "osisID") || attr(verse, "osisId") || attr(verse, "sID") || "";
        const parts = id.split(".");
        const chapterNumber = Number(parts[1] || 1);
        const verseNumber = Number(parts[2] || 0);
        if (!verseNumber) continue;
        const list = grouped.get(chapterNumber) || [];
        list.push({ verse: verseNumber, text: textWithoutNotes(verse) || verse.textContent || "" });
        grouped.set(chapterNumber, list);
      }
      if (!grouped.size) {
        const collected = osisVerses(book);
        if (collected.length) grouped.set(1, collected);
      }
      chapters = numberedChapters([...grouped.entries()].map(([number, verses]) => ({ number, verses })));
    }
    return bookFromChapters(name, chapters, index + 1, osisId);
  });
  const headerTitle = xml.querySelector("header work title, header title")?.textContent?.trim();
  const name = headerTitle || attr(work || xml.documentElement, "osisIDWork") || nameFromFile(filename);
  return { name, label: shortLabel(name), format: "OSIS", books: requireBooks(books) };
}

function osisVerses(scope: Element) {
  const verses: { verse: number; text: string }[] = [];
  const nodes = [...scope.querySelectorAll("verse")];
  const milestone = nodes.some((node) => node.hasAttribute("sID") || node.hasAttribute("eID"));
  if (!milestone) {
    for (const node of nodes) {
      const id = attr(node, "osisID") || attr(node, "osisId") || "";
      const verse = Number(id.split(".").pop() || verses.length + 1);
      verses.push({ verse, text: textWithoutNotes(node) });
    }
    return verses;
  }
  let current: { verse: number; text: string } | null = null;
  const walk = (node: Node) => {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      const tag = el.tagName.toLowerCase();
      if (tag === "note" || tag === "title") return;
      if (tag === "verse") {
        if (el.hasAttribute("sID")) {
          if (current) verses.push(current);
          const id = attr(el, "osisID") || attr(el, "sID") || "";
          current = { verse: Number(id.split(/[.\s-]/).pop() || verses.length + 1), text: "" };
        } else if (el.hasAttribute("eID") && current) {
          verses.push(current);
          current = null;
        }
        return;
      }
      el.childNodes.forEach(walk);
      return;
    }
    if (current && node.nodeType === Node.TEXT_NODE) current.text += node.textContent || "";
  };
  scope.childNodes.forEach(walk);
  if (current) verses.push(current);
  return verses;
}

function bookFromChapters(name: string, chapters: string[][], number?: number, abbrev?: string): RawBook {
  return {
    abbrev: (abbrev || abbrevFor(name, number)).toLowerCase(),
    name,
    chapters,
  };
}

function numberedChapters(chapters: { number: number; verses: { verse?: number; text?: string }[] }[]) {
  const books: string[][] = [];
  chapters.forEach((chapter, index) => {
    const number = chapter.number > 0 ? chapter.number : index + 1;
    books[number - 1] = versesToChapter(chapter.verses);
  });
  for (let i = 0; i < books.length; i += 1) if (!books[i]) books[i] = [];
  return books;
}

function versesToChapter(verses: { verse?: number; text?: string }[]) {
  const chapter: string[] = [];
  verses.forEach((entry, index) => {
    const number = entry.verse && entry.verse > 0 ? entry.verse : index + 1;
    chapter[number - 1] = cleanText(entry.text || "");
  });
  for (let i = 0; i < chapter.length; i += 1) if (!chapter[i]) chapter[i] = "";
  return chapter;
}

function requireBooks(books: RawBook[]) {
  const kept = books.filter((book) => book.chapters.some((chapter) => chapter.some((verse) => verse.trim())));
  if (!kept.length) throw new Error("No Bible verses were found in that file.");
  return kept;
}

function cleanText(value: string) {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/!\{([^}]*)\}!/g, "$1")
    .replace(/\*\{([^}]*)\}\*/g, "$1")
    .replace(/[*_~+]{1,2}/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function textWithoutNotes(node: Element) {
  const clone = node.cloneNode(true) as Element;
  clone.querySelectorAll("note, title").forEach((entry) => entry.remove());
  return clone.textContent || "";
}

function attr(node: Element, name: string) {
  return node.getAttribute(name) || node.getAttribute(name.toLowerCase()) || node.getAttribute(name.toUpperCase()) || "";
}

function abbrevFor(name: string, number?: number) {
  const known = Object.entries(BOOK_NUMBERS).find(([, book]) => book === name);
  if (known) return known[1].replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toLowerCase();
  if (number && BOOK_NUMBERS[number] === name) return name.slice(0, 2).toLowerCase();
  return name.replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toLowerCase() || `b${number || 0}`;
}

function nameFromFile(filename: string) {
  return filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Imported Bible";
}

function shortLabel(value: string) {
  const compact = value.replace(/[^A-Za-z0-9]/g, "");
  if (compact.length <= 8) return compact.toUpperCase() || "BIBLE";
  const words = value.split(/\s+/).filter(Boolean);
  if (words.length > 1) return words.map((word) => word[0]).join("").slice(0, 6).toUpperCase();
  return compact.slice(0, 6).toUpperCase();
}
