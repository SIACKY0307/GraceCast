import type {
  MediaItem,
  OutputSlide,
  OutputState,
  OutputTheme,
  Presentation,
  Service,
  ServiceItem,
  SlidePage,
  Song,
  Theme,
} from "./types";

export function uid() {
  return crypto.randomUUID();
}

export function mediaSrc(filename: string) {
  if (/^(blob:|https?:|media:|data:)/.test(filename)) return filename;
  return `media://local/${encodeURIComponent(filename)}`;
}

function lyricSlides(lines: string[]) {
  const slides: string[][] = [];
  let current: string[] = [];
  const push = () => {
    if (current.length) slides.push(current);
    current = [];
  };
  for (const line of lines) {
    if (!line.trim()) push();
    else current.push(line.trim());
  }
  push();
  return slides.length ? slides : [[""]];
}

function isTitleTag(tag: string) {
  return /^title(?:\s+\d+)?$/i.test(tag.trim());
}

export function songPages(song: Song): SlidePage[] {
  const pages: SlidePage[] = [];
  song.sections.forEach((section, index) => {
    const accent = isTitleTag(section.tag) ? "title" as const : undefined;
    lyricSlides(section.lines).forEach((lines, chunk) => {
      if (!lines.some((line) => line.trim())) return;
      pages.push({
        id: `${song.id}:${section.id}:${chunk}`,
        kind: "lyrics",
        title: section.tag || `Section ${index + 1}`,
        lines,
        accent,
      });
    });
  });
  return pages.length
    ? pages
    : [{ id: `${song.id}:empty`, kind: "lyrics", title: song.title, lines: [""] }];
}

export function presentationPages(presentation: Presentation, media: MediaItem[]): SlidePage[] {
  return presentation.slides.map((slide) => {
    const file = slide.mediaId ? media.find((item) => item.id === slide.mediaId) : undefined;
    const lines = slide.body.replace(/\r\n/g, "\n").split("\n").map((line) => line.trim()).filter(Boolean);
    const hasText = Boolean(slide.title.trim() || lines.length);
    const kind = file && !hasText ? (file.kind === "video" ? "video" : "image") : "text";
    return { id: slide.id, kind, title: slide.title, lines, mediaId: slide.mediaId };
  });
}

export function mediaPages(itemId: string, item: MediaItem): SlidePage[] {
  return [{
    id: `${itemId}:media`,
    kind: item.kind === "video" ? "video" : "image",
    title: item.name,
    lines: [],
    mediaId: item.id,
  }];
}

export function scripturePages(itemId: string, verses: { verse: number; text: string; book: string; chapter: number }[], reference = "KJV"): SlidePage[] {
  const pages: SlidePage[] = [];
  for (let i = 0; i < verses.length; i += 4) {
    const group = verses.slice(i, i + 4);
    const first = group[0];
    const last = group[group.length - 1];
    const title = first.verse === last.verse
      ? `${first.book} ${first.chapter}:${first.verse}`
      : `${first.book} ${first.chapter}:${first.verse}-${last.verse}`;
    pages.push({
      id: `${itemId}:v${i}`,
      kind: "bible",
      title,
      reference,
      lines: group.map((verse) => `${verse.verse}  ${verse.text}`),
    });
  }
  return pages;
}

export function passageLabel(verses: { verse: number; text: string; book: string; chapter: number }[]) {
  if (!verses.length) return "Scripture";
  const first = verses[0];
  const last = verses[verses.length - 1];
  if (first.book === last.book && first.chapter === last.chapter) {
    return first.verse === last.verse
      ? `${first.book} ${first.chapter}:${first.verse}`
      : `${first.book} ${first.chapter}:${first.verse}-${last.verse}`;
  }
  return `${first.book} ${first.chapter}:${first.verse}`;
}

export function backgroundMediaFor(item: ServiceItem | null | undefined, song?: string, scripture?: string) {
  if (item?.type === "song") return song;
  if (item?.type === "scripture") return scripture;
  return undefined;
}

export function toOutputTheme(theme: Theme, media: MediaItem[], backgroundMediaId?: string): OutputTheme {
  const chosen = backgroundMediaId || theme.backgroundMediaId;
  const background = chosen ? media.find((item) => item.id === chosen) : undefined;
  return {
    background: theme.background,
    backgroundUrl: background ? mediaSrc(background.filename) : undefined,
    backgroundKind: background?.kind,
    fontFamily: theme.fontFamily,
    titleSize: theme.titleSize,
    bodySize: theme.bodySize,
    textColor: theme.textColor,
    align: theme.align,
    vertical: theme.vertical ?? 50,
    shadow: theme.shadow,
    lowerBg: theme.lowerBg,
    lowerText: theme.lowerText,
  };
}

export function presentPages(pages: SlidePage[], media: MediaItem[]): OutputSlide[] {
  return pages.map((page) => {
    const file = page.mediaId ? media.find((item) => item.id === page.mediaId) : undefined;
    return {
      kind: page.kind,
      lines: page.lines,
      title: page.title,
      reference: page.reference,
      mediaUrl: file ? mediaSrc(file.filename) : undefined,
      mediaKind: file?.kind,
      accent: page.accent,
      backgroundMediaId: page.backgroundMediaId,
      background: page.background,
    };
  });
}

export function songTheme(themes: Theme[]) {
  return themes.find((theme) => theme.id === "theme-worship") || themes[0];
}

export function scriptureTheme(themes: Theme[]) {
  return themes.find((theme) => theme.id === "theme-scripture") || themes[1] || themes[0];
}

export function resolveTheme(themes: Theme[], _service: Service | undefined, item?: ServiceItem | null) {
  if (item?.type === "scripture") return scriptureTheme(themes);
  return songTheme(themes);
}

export function carryPageLook(previous: SlidePage[], next: SlidePage[]) {
  const before = new Map(previous.map((page) => [page.id, page]));
  return next.map((page) => {
    const old = before.get(page.id);
    if (!old) return page;
    return { ...page, backgroundMediaId: old.backgroundMediaId, background: old.background };
  });
}

export function replaceSongPageLines(song: Song, pageId: string, lines: string[], title?: string): Song {
  const [, sectionId, chunkText] = pageId.split(":");
  const chunk = Number(chunkText);
  if (!sectionId || !Number.isFinite(chunk)) return song;
  return {
    ...song,
    sections: song.sections.map((section) => {
      if (section.id !== sectionId) return section;
      const chunks = lyricSlides(section.lines);
      if (chunk < 0 || chunk >= chunks.length) return section;
      chunks[chunk] = lines.map((line) => line.trim()).filter(Boolean);
      const nextLines = chunks.flatMap((group, index) => (index === 0 ? group : ["", ...group]));
      return {
        ...section,
        tag: title?.trim() || section.tag,
        lines: nextLines.length ? nextLines : [""],
      };
    }),
  };
}

export function applyPageBackground(theme: OutputTheme, page: { background?: string; backgroundMediaId?: string } | undefined, media: MediaItem[]): OutputTheme {
  if (!page?.background && !page?.backgroundMediaId) return theme;
  const file = page.backgroundMediaId ? media.find((item) => item.id === page.backgroundMediaId) : undefined;
  return {
    ...theme,
    background: page.background || theme.background,
    backgroundUrl: file ? mediaSrc(file.filename) : page.background ? undefined : theme.backgroundUrl,
    backgroundKind: file ? file.kind : page.background ? undefined : theme.backgroundKind,
  };
}

export function emptyAlert() {
  return { visible: false, title: "", subtitle: "" };
}

export function emptyVideo() {
  return { playing: true, loop: true, volume: 1, muted: false };
}

export function emptyTimer() {
  return {
    mode: "countdown" as const,
    running: false,
    durationMs: 5 * 60 * 1000,
    baseMs: 0,
    runningSince: null,
    visible: false,
    label: "Timer",
  };
}

export function buildLive(options: {
  item: ServiceItem | null;
  pageIndex: number;
  theme: Theme;
  media: MediaItem[];
  previous?: OutputState | null;
  logoUrl?: string;
  backgroundMediaId?: string;
  transition?: OutputState["transition"];
  transitionMs?: number;
}): OutputState {
  const { item, theme, media, previous, logoUrl } = options;
  const pages = item ? presentPages(item.pages, media) : [];
  const pageIndex = pages.length ? Math.max(0, Math.min(pages.length - 1, options.pageIndex)) : 0;
  return {
    themeId: theme.id,
    liveItemId: item?.id ?? null,
    label: item?.label ?? "Standby",
    theme: toOutputTheme(theme, media, options.backgroundMediaId),
    pages,
    pageIndex,
    black: false,
    clear: !item,
    logo: false,
    logoUrl,
    video: { ...emptyVideo(), ...previous?.video },
    transition: options.transition ?? previous?.transition ?? "fade",
    transitionMs: options.transitionMs ?? previous?.transitionMs ?? 600,
    alert: previous?.alert ?? emptyAlert(),
    timer: previous?.timer ?? emptyTimer(),
  };
}

export function stepLive(
  live: OutputState,
  service: Service,
  direction: 1 | -1,
  themes: Theme[],
  media: MediaItem[],
  backgrounds?: { song?: string; scripture?: string },
): OutputState {
  const index = service.items.findIndex((item) => item.id === live.liveItemId);
  if (index < 0) return live;
  const current = service.items[index];
  const nextPage = live.pageIndex + direction;
  if (current && nextPage >= 0 && nextPage < live.pages.length) {
    return { ...live, pageIndex: nextPage, black: false, clear: false, logo: false };
  }
  const neighbor = service.items[index + direction];
  if (!neighbor) return { ...live, black: false, clear: false, logo: false };
  const theme = resolveTheme(themes, service, neighbor);
  return buildLive({
    item: neighbor,
    pageIndex: direction > 0 ? 0 : Math.max(0, neighbor.pages.length - 1),
    theme,
    media,
    previous: live,
    logoUrl: live.logoUrl,
    backgroundMediaId: backgroundMediaFor(neighbor, backgrounds?.song, backgrounds?.scripture),
  });
}

export function timerRemaining(timer: OutputState["timer"], now = Date.now()) {
  const running = timer.running && timer.runningSince ? now - timer.runningSince : 0;
  const elapsed = timer.baseMs + running;
  return timer.mode === "countdown" ? Math.max(0, timer.durationMs - elapsed) : elapsed;
}

export function formatClock(ms: number) {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}
