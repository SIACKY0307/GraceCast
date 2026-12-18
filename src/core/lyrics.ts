import { uid } from "./slides";
import type { Song, SongSection } from "./types";

export type LyricRole = "title" | "verse" | "pre-chorus" | "chorus" | "bridge" | "outro" | "intro";

const MARKERS: { role: LyricRole; test: RegExp }[] = [
  { role: "title", test: /^title(?:\s+\d+)?$/i },
  { role: "pre-chorus", test: /^pre[-\s]?chorus(?:\s+\d+)?$/i },
  { role: "verse", test: /^verse(?:\s+\d+)?$/i },
  { role: "chorus", test: /^chorus(?:\s+\d+)?$/i },
  { role: "bridge", test: /^bridge(?:\s+\d+)?$/i },
  { role: "outro", test: /^outro(?:\s+\d+)?$/i },
  { role: "intro", test: /^intro(?:\s+\d+)?$/i },
];

export function markerRole(line: string): LyricRole | null {
  const trimmed = line.trim();
  return MARKERS.find((marker) => marker.test.test(trimmed))?.role ?? null;
}

function committed(text: string, index: number, count: number) {
  return index < count - 1 || text.endsWith("\n");
}

export function songToText(song: Song) {
  return song.sections
    .map((section) => (section.tag ? [section.tag, ...section.lines] : section.lines).join("\n"))
    .join("\n");
}

export function parseLyricText(text: string, previous: SongSection[] = []): SongSection[] {
  const normalized = text.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const sections: { tag: string; lines: string[] }[] = [];
  let current: { tag: string; lines: string[] } | null = null;

  lines.forEach((line, index) => {
    const role = committed(normalized, index, lines.length) ? markerRole(line) : null;
    if (role) {
      current = { tag: line.trim(), lines: [] };
      sections.push(current);
      return;
    }
    if (!current) {
      current = { tag: "", lines: [] };
      sections.push(current);
    }
    current.lines.push(line);
  });

  const usable = sections.filter((section) => section.tag || section.lines.some((line) => line.trim()));
  const source = usable.length ? usable : [{ tag: "", lines: [""] }];
  return source.map((section, index) => ({
    id: previous[index]?.tag === section.tag ? previous[index].id : uid(),
    tag: section.tag,
    lines: section.lines,
  }));
}

export function colorLyricLines(text: string) {
  const normalized = text.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  let role: LyricRole | null = null;
  return lines.map((line, index) => {
    const marker = committed(normalized, index, lines.length) ? markerRole(line) : null;
    if (marker) role = marker;
    return { line, role: marker || role, marker: Boolean(marker) };
  });
}
