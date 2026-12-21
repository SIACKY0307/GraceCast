import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { defaultPresentations, defaultService, defaultSettings, defaultSongs, themeScripture, themeWorship } from "../core/defaults";
import {
  applyPageBackground,
  backgroundMediaFor,
  buildLive,
  carryPageLook,
  emptyTimer,
  emptyVideo,
  mediaPages,
  mediaSrc,
  passageLabel,
  presentationPages,
  presentPages,
  replaceSongPageLines,
  resolveTheme,
  scripturePages,
  songPages,
  stepLive,
  toOutputTheme,
  uid,
} from "../core/slides";
import { bibleReferenceLabel, getBibleVersion, type BibleTranslation } from "../core/bible";
import type {
  DisplayInfo,
  LibraryTab,
  MediaItem,
  OutputState,
  Presentation,
  Service,
  ServiceItem,
  Settings,
  Song,
  Theme,
  ThemeMode,
  TransitionStyle,
} from "../core/types";

type VerseLike = { book: string; chapter: number; verse: number; text: string };

const TRANSITIONS = new Set<string>(["none", "fade", "dissolve", "slide", "slide-up", "slide-down", "pan-up", "pan-down", "push", "zoom", "wipe", "wipe-vertical", "circle"]);

function normalizeTransition(style: string | undefined): TransitionStyle | undefined {
  if (style === "move-up") return "pan-up";
  if (style === "move-down") return "pan-down";
  if (style && TRANSITIONS.has(style)) return style as TransitionStyle;
  return undefined;
}

type AppState = {
  ready: boolean;
  mode: ThemeMode;
  songs: Song[];
  presentations: Presentation[];
  media: MediaItem[];
  themes: Theme[];
  services: Service[];
  activeServiceId: string;
  previewItemId: string | null;
  previewPage: number;
  live: OutputState;
  logoMediaId?: string;
  songBackgroundMediaId?: string;
  scriptureBackgroundMediaId?: string;
  transition: TransitionStyle;
  transitionMs: number;
  songTransition?: TransitionStyle;
  songTransitionMs?: number;
  scriptureTransition?: TransitionStyle;
  scriptureTransitionMs?: number;
  displayId: number | null;
  displays: DisplayInfo[];
  tab: LibraryTab;
  editingItemId: string | null;
};

const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("sanctuary-live") : null;

function publish(live: OutputState) {
  window.sanctuary?.setPresentation(live);
  channel?.postMessage(live);
}

async function readJson<T>(name: string): Promise<T | null> {
  if (window.sanctuary) return (await window.sanctuary.readStorage(name)) as T | null;
  const raw = localStorage.getItem(`sanctuary:${name}`);
  return raw ? JSON.parse(raw) as T : null;
}

async function writeJson(name: string, data: unknown) {
  if (window.sanctuary) {
    await window.sanctuary.writeStorage(name, data);
    return;
  }
  localStorage.setItem(`sanctuary:${name}`, JSON.stringify(data));
}

function logoUrlOf(media: MediaItem[], id?: string) {
  const file = id ? media.find((item) => item.id === id) : undefined;
  return file ? mediaSrc(file.filename) : undefined;
}

function transitionFor(item: ServiceItem | null | undefined, draft: AppState) {
  if (item?.type === "song" && draft.songTransition) {
    return { transition: draft.songTransition, transitionMs: draft.songTransitionMs ?? draft.transitionMs };
  }
  if (item?.type === "scripture" && draft.scriptureTransition) {
    return { transition: draft.scriptureTransition, transitionMs: draft.scriptureTransitionMs ?? draft.transitionMs };
  }
  return { transition: draft.transition, transitionMs: draft.transitionMs };
}

function paintLiveTransition(draft: AppState) {
  const service = activeServiceOf(draft);
  const item = service?.items.find((entry) => entry.id === draft.live.liveItemId);
  const chosen = transitionFor(item, draft);
  draft.live.transition = chosen.transition;
  draft.live.transitionMs = chosen.transitionMs;
}

function themeForItem(draft: AppState, item: ServiceItem | null | undefined, pageIndex = 0) {
  const service = activeServiceOf(draft);
  const theme = resolveTheme(draft.themes, service, item);
  const base = toOutputTheme(theme, draft.media, backgroundMediaFor(item, draft.songBackgroundMediaId, draft.scriptureBackgroundMediaId));
  return {
    themeId: theme.id,
    theme: applyPageBackground(base, item?.pages[pageIndex], draft.media),
  };
}

function paintLiveTheme(draft: AppState) {
  const service = activeServiceOf(draft);
  const item = service?.items.find((entry) => entry.id === draft.live.liveItemId);
  if (!service || !item) return;
  const painted = themeForItem(draft, item, draft.live.pageIndex);
  draft.live.theme = painted.theme;
  draft.live.themeId = painted.themeId;
}

function mergeThemes(saved: Theme[] | null) {
  const list = saved ?? [];
  const song = list.find((theme) => theme.id === "theme-worship")
    || list.find((theme) => theme.id !== "theme-scripture")
    || themeWorship;
  const scripture = list.find((theme) => theme.id === "theme-scripture") || themeScripture;
  return [
    { ...structuredClone(themeWorship), ...song, id: "theme-worship", name: "Songs", vertical: song.vertical ?? 50 },
    { ...structuredClone(themeScripture), ...scripture, id: "theme-scripture", name: "Scriptures", vertical: scripture.vertical ?? 50 },
  ];
}

function refreshItems(service: Service, songs: Song[], presentations: Presentation[], media: MediaItem[]): Service {
  return {
    ...service,
    items: service.items.map((item) => {
      if (item.type === "song" && item.songId) {
        const song = songs.find((entry) => entry.id === item.songId);
        if (song) return { ...item, label: song.title, pages: carryPageLook(item.pages, songPages(song)) };
      }
      if (item.type === "presentation" && item.presentationId) {
        const presentation = presentations.find((entry) => entry.id === item.presentationId);
        if (presentation) return { ...item, label: presentation.title, pages: carryPageLook(item.pages, presentationPages(presentation, media)) };
      }
      if (item.type === "media" && item.mediaId) {
        const file = media.find((entry) => entry.id === item.mediaId);
        if (file) return { ...item, label: file.name, pages: carryPageLook(item.pages, mediaPages(item.id, file)) };
      }
      return item;
    }),
  };
}

function activeServiceOf(state: AppState) {
  return state.services.find((service) => service.id === state.activeServiceId) || state.services[0];
}

const SanctuaryContext = createContext<SanctuaryApi | null>(null);

export type SanctuaryApi = AppState & {
  service: Service;
  previewItem: ServiceItem | null;
  setMode: (mode: ThemeMode) => void;
  setTab: (tab: LibraryTab) => void;
  setDisplay: (id: number) => void;
  newService: () => void;
  openService: () => Promise<void>;
  saveService: () => Promise<void>;
  renameService: (name: string) => void;
  selectItem: (id: string) => void;
  setPreviewPage: (page: number) => void;
  setNotes: (id: string, notes: string) => void;
  removeItem: (id: string) => void;
  moveItem: (fromId: string, toId: string) => void;
  addSongItem: (songId: string) => void;
  addPresentationItem: (presentationId: string) => void;
  addMediaItem: (mediaId: string) => void;
  addScripture: (verses: VerseLike[], version?: BibleTranslation) => void;
  importMedia: () => Promise<void>;
  addLocalFile: (file: File) => void;
  removeMedia: (id: string) => Promise<void>;
  saveSong: (song: Song) => void;
  syncSongToSchedule: (song: Song) => void;
  deleteSong: (id: string) => void;
  createSong: () => void;
  savePresentation: (presentation: Presentation) => void;
  syncPresentationToSchedule: (presentation: Presentation) => void;
  deletePresentation: (id: string) => void;
  createPresentation: () => void;
  saveTheme: (theme: Theme) => void;
  updatePreviewSlide: (pageIndex: number, patch: { title?: string; lines?: string[]; backgroundMediaId?: string | null; background?: string | null }) => void;
  editingItem: ServiceItem | null;
  openScheduleItem: (id: string) => void;
  updateEditingItem: () => void;
  updateEditingScripture: (label: string, text: string) => void;
  onAir: boolean;
  goLive: (itemId?: string, page?: number) => void;
  exitLive: () => void;
  jumpLive: (page: number) => void;
  liveNext: () => void;
  livePrev: () => void;
  toggleBlack: () => void;
  toggleClear: () => void;
  toggleLogo: () => void;
  setLogoMedia: (id?: string) => void;
  assignLogo: (id: string) => void;
  setSongBackground: (id: string) => void;
  setScriptureBackground: (id: string) => void;
  setThemeBackground: (id: string) => void;
  setVideo: (patch: Partial<OutputState["video"]>) => void;
  setTransition: (style: TransitionStyle) => void;
  setTransitionMs: (ms: number) => void;
  applySongTransition: () => void;
  applyScriptureTransition: () => void;
  setAlert: (patch: Partial<OutputState["alert"]>) => void;
  setTimer: (patch: Partial<OutputState["timer"]>) => void;
  startTimer: () => void;
  pauseTimer: () => void;
  resetTimer: () => void;
};

export function SanctuaryProvider({ children }: { children: ReactNode }) {
  const allowSave = useRef(false);
  const [state, setState] = useState<AppState>(() => {
    const service = defaultService();
    const settings = defaultSettings(service);
    return {
      ready: false,
      mode: "dark",
      songs: defaultSongs(),
      presentations: defaultPresentations(),
      media: [],
      themes: mergeThemes(null),
      services: [service],
      activeServiceId: service.id,
      previewItemId: settings.previewItemId,
      previewPage: 0,
      live: settings.live!,
      transition: settings.transition,
      transitionMs: settings.transitionMs,
      displayId: null,
      displays: [],
      tab: "songs",
      editingItemId: null,
    };
  });

  useEffect(() => {
    let cancel = false;
    (async () => {
      const [songs, presentations, media, themes, services, settings] = await Promise.all([
        readJson<Song[]>("songs"),
        readJson<Presentation[]>("presentations"),
        readJson<MediaItem[]>("media"),
        readJson<Theme[]>("themes"),
        readJson<Service[]>("services"),
        readJson<Settings>("settings"),
      ]);
      const nextSongs = songs?.length ? songs : defaultSongs();
      const nextPresentations = presentations?.length ? presentations : defaultPresentations();
      const nextMedia = media || [];
      const nextThemes = mergeThemes(themes);
      const baseServices = services?.length ? services : [defaultService()];
      const nextServices = baseServices.map((service) => refreshItems(service, nextSongs, nextPresentations, nextMedia));
      const active = nextServices.find((service) => service.id === settings?.activeServiceId) || nextServices[0];
      const previewItem = active.items.find((item) => item.id === settings?.previewItemId) || active.items[0] || null;
      const theme = resolveTheme(nextThemes, active, null);
      const live = buildLive({
        item: null,
        pageIndex: 0,
        theme,
        media: nextMedia,
        logoUrl: logoUrlOf(nextMedia, settings?.logoMediaId),
        transition: settings?.transition || "fade",
        transitionMs: settings?.transitionMs || 600,
      });
      const displays = window.sanctuary ? await window.sanctuary.listDisplays() : [];
      if (cancel) return;
      allowSave.current = true;
      setState((current) => ({
        ...current,
        ready: true,
        mode: settings?.themeMode || "dark",
        songs: nextSongs,
        presentations: nextPresentations,
        media: nextMedia,
        themes: nextThemes,
        services: nextServices,
        activeServiceId: active.id,
        previewItemId: previewItem?.id ?? null,
        previewPage: settings?.previewPage || 0,
        live,
        logoMediaId: settings?.logoMediaId,
        songBackgroundMediaId: settings?.songBackgroundMediaId,
        scriptureBackgroundMediaId: settings?.scriptureBackgroundMediaId,
        transition: normalizeTransition(settings?.transition) || "fade",
        transitionMs: settings?.transitionMs || 600,
        songTransition: normalizeTransition(settings?.songTransition),
        songTransitionMs: settings?.songTransitionMs,
        scriptureTransition: normalizeTransition(settings?.scriptureTransition),
        scriptureTransitionMs: settings?.scriptureTransitionMs,
        displayId: settings?.displayId ?? null,
        displays,
      }));
      if (window.sanctuary && settings?.displayId != null) await window.sanctuary.setDisplay(settings.displayId);
    })().catch((error) => {
      console.error(error);
      if (!cancel) setState((current) => ({ ...current, ready: true }));
    });
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (!state.ready || !allowSave.current) return;
    publish(state.live);
    const settings: Settings = {
      themeMode: state.mode,
      displayId: state.displayId,
      logoMediaId: state.logoMediaId,
      songBackgroundMediaId: state.songBackgroundMediaId,
      scriptureBackgroundMediaId: state.scriptureBackgroundMediaId,
      transition: state.transition,
      transitionMs: state.transitionMs,
      songTransition: state.songTransition,
      songTransitionMs: state.songTransitionMs,
      scriptureTransition: state.scriptureTransition,
      scriptureTransitionMs: state.scriptureTransitionMs,
      activeServiceId: state.activeServiceId,
      previewItemId: state.previewItemId,
      previewPage: state.previewPage,
      live: state.live,
    };
    const handle = window.setTimeout(() => {
      void writeJson("songs", state.songs);
      void writeJson("presentations", state.presentations);
      void writeJson("media", state.media);
      void writeJson("themes", state.themes);
      void writeJson("services", state.services);
      void writeJson("settings", settings);
    }, 250);
    return () => window.clearTimeout(handle);
  }, [state]);

  useEffect(() => {
    document.documentElement.dataset.theme = state.mode;
    localStorage.setItem("sanctuary-theme", state.mode);
  }, [state.mode]);

  const api = useMemo<SanctuaryApi>(() => {
    const service = activeServiceOf(state);
    const previewItem = service?.items.find((item) => item.id === state.previewItemId) || null;
    const editingItem = service?.items.find((item) => item.id === state.editingItemId) || null;
    const patch = (recipe: (draft: AppState) => void) => {
      setState((current) => {
        const next = structuredClone(current);
        recipe(next);
        return next;
      });
    };
    const serviceIn = (draft: AppState) => activeServiceOf(draft);

    const onAir = Boolean(state.live.liveItemId && state.live.pages.length > 0 && !state.live.clear);

    return {
      ...state,
      service,
      previewItem,
      editingItem,
      onAir,
      setMode: (mode) => patch((draft) => { draft.mode = mode; }),
      setTab: (tab) => patch((draft) => { draft.tab = tab; }),
      setDisplay: (id) => {
        patch((draft) => { draft.displayId = id; });
        void window.sanctuary?.setDisplay(id);
      },
      newService: () => patch((draft) => {
        const created: Service = { id: uid(), name: "Untitled", themeId: draft.themes[0]?.id || "theme-worship", items: [] };
        draft.services.push(created);
        draft.activeServiceId = created.id;
        draft.previewItemId = null;
        draft.previewPage = 0;
      }),
      openService: async () => {
        let opened: Service | null = null;
        try {
          opened = window.sanctuary ? await window.sanctuary.openServiceFile() : null;
        } catch (error) {
          console.error(error);
          return;
        }
        if (!opened || !Array.isArray(opened.items)) return;
        patch((draft) => {
          if (draft.services.some((entry) => entry.id === opened.id)) opened.id = uid();
          const refreshed = refreshItems(opened, draft.songs, draft.presentations, draft.media);
          draft.services.push(refreshed);
          draft.activeServiceId = refreshed.id;
          draft.previewItemId = refreshed.items[0]?.id ?? null;
          draft.previewPage = 0;
        });
      },
      saveService: async () => {
        if (!service) return;
        await window.sanctuary?.saveServiceFile(service);
      },
      renameService: (name) => patch((draft) => {
        const current = serviceIn(draft);
        if (current) current.name = name;
      }),
      selectItem: (id) => patch((draft) => {
        draft.previewItemId = id;
        draft.previewPage = 0;
      }),
      setPreviewPage: (page) => patch((draft) => { draft.previewPage = page; }),
      setNotes: (id, notes) => patch((draft) => {
        const item = serviceIn(draft)?.items.find((entry) => entry.id === id);
        if (item) item.notes = notes;
      }),
      removeItem: (id) => patch((draft) => {
        const current = serviceIn(draft);
        if (!current) return;
        current.items = current.items.filter((item) => item.id !== id);
        if (draft.previewItemId === id) {
          draft.previewItemId = current.items[0]?.id ?? null;
          draft.previewPage = 0;
        }
        if (draft.editingItemId === id) draft.editingItemId = null;
      }),
      moveItem: (fromId, toId) => patch((draft) => {
        const items = serviceIn(draft)?.items;
        if (!items) return;
        const from = items.findIndex((item) => item.id === fromId);
        const to = items.findIndex((item) => item.id === toId);
        if (from < 0 || to < 0 || from === to) return;
        const [item] = items.splice(from, 1);
        items.splice(to, 0, item);
      }),
      addSongItem: (songId) => patch((draft) => {
        const song = draft.songs.find((entry) => entry.id === songId);
        const current = serviceIn(draft);
        if (!song || !current) return;
        const item: ServiceItem = { id: uid(), type: "song", label: song.title, notes: "", songId, pages: songPages(song) };
        current.items.push(item);
        draft.previewItemId = item.id;
        draft.previewPage = 0;
      }),
      addPresentationItem: (presentationId) => patch((draft) => {
        const presentation = draft.presentations.find((entry) => entry.id === presentationId);
        const current = serviceIn(draft);
        if (!presentation || !current) return;
        const item: ServiceItem = {
          id: uid(),
          type: "presentation",
          label: presentation.title,
          notes: "",
          presentationId,
          pages: presentationPages(presentation, draft.media),
        };
        current.items.push(item);
        draft.previewItemId = item.id;
        draft.previewPage = 0;
      }),
      addMediaItem: (mediaId) => patch((draft) => {
        const file = draft.media.find((entry) => entry.id === mediaId);
        const current = serviceIn(draft);
        if (!file || !current) return;
        const item: ServiceItem = { id: uid(), type: "media", label: file.name, notes: "", mediaId, pages: mediaPages(uid(), file) };
        item.pages = mediaPages(item.id, file);
        current.items.push(item);
        draft.previewItemId = item.id;
        draft.previewPage = 0;
      }),
      addScripture: (verses, version) => patch((draft) => {
        const current = serviceIn(draft);
        if (!current || !verses.length) return;
        const reference = bibleReferenceLabel(version ?? getBibleVersion());
        const item: ServiceItem = {
          id: uid(),
          type: "scripture",
          label: passageLabel(verses),
          notes: "",
          themeId: "theme-scripture",
          pages: [],
        };
        item.pages = scripturePages(item.id, verses, reference);
        current.items.push(item);
        draft.previewItemId = item.id;
        draft.previewPage = 0;
        draft.tab = "scriptures";
      }),
      importMedia: async () => {
        let item: MediaItem | null = null;
        if (window.sanctuary) item = await window.sanctuary.importMedia();
        if (!item) return;
        patch((draft) => { draft.media.push(item!); });
      },
      addLocalFile: (file) => patch((draft) => {
        const kind = file.type.startsWith("video") ? "video" : "image";
        draft.media.push({ id: uid(), name: file.name, kind, filename: URL.createObjectURL(file) });
      }),
      removeMedia: async (id) => {
        const file = state.media.find((item) => item.id === id);
        if (file && window.sanctuary && !file.filename.startsWith("blob:")) await window.sanctuary.deleteMedia(file.filename);
        patch((draft) => {
          draft.media = draft.media.filter((item) => item.id !== id);
          if (draft.logoMediaId === id) {
            draft.logoMediaId = undefined;
            draft.live.logoUrl = undefined;
            draft.live.logo = false;
          }
          if (draft.songBackgroundMediaId === id) draft.songBackgroundMediaId = undefined;
          if (draft.scriptureBackgroundMediaId === id) draft.scriptureBackgroundMediaId = undefined;
          for (const theme of draft.themes) {
            if (theme.backgroundMediaId === id) theme.backgroundMediaId = undefined;
          }
          for (const current of draft.services) {
            for (const item of current.items) {
              item.pages = item.pages.map((page) => page.backgroundMediaId === id ? { ...page, backgroundMediaId: undefined } : page);
            }
          }
          paintLiveTheme(draft);
        });
      },
      saveSong: (song) => patch((draft) => {
        const index = draft.songs.findIndex((entry) => entry.id === song.id);
        if (index >= 0) draft.songs[index] = song;
        else draft.songs.push(song);
      }),
      syncSongToSchedule: (song) => patch((draft) => {
        const index = draft.songs.findIndex((entry) => entry.id === song.id);
        if (index >= 0) draft.songs[index] = song;
        else draft.songs.push(song);
        for (const current of draft.services) {
          current.items = current.items.map((item) => item.songId === song.id
            ? { ...item, label: song.title, pages: carryPageLook(item.pages, songPages(song)) }
            : item);
        }
        const liveItem = serviceIn(draft)?.items.find((entry) => entry.id === draft.live.liveItemId);
        if (liveItem?.songId === song.id) {
          draft.live.pages = presentPages(liveItem.pages, draft.media);
          draft.live.label = liveItem.label;
          paintLiveTheme(draft);
        }
      }),
      deleteSong: (id) => patch((draft) => { draft.songs = draft.songs.filter((song) => song.id !== id); }),
      createSong: () => patch((draft) => {
        const song: Song = { id: uid(), title: "New song", author: "", sections: [{ id: uid(), tag: "Verse 1", lines: ["First line", "Second line"] }] };
        draft.songs.unshift(song);
        draft.tab = "songs";
      }),
      savePresentation: (presentation) => patch((draft) => {
        const index = draft.presentations.findIndex((entry) => entry.id === presentation.id);
        if (index >= 0) draft.presentations[index] = presentation;
        else draft.presentations.push(presentation);
      }),
      syncPresentationToSchedule: (presentation) => patch((draft) => {
        const index = draft.presentations.findIndex((entry) => entry.id === presentation.id);
        if (index >= 0) draft.presentations[index] = presentation;
        else draft.presentations.push(presentation);
        for (const current of draft.services) {
          current.items = current.items.map((item) => item.presentationId === presentation.id
            ? { ...item, label: presentation.title, pages: carryPageLook(item.pages, presentationPages(presentation, draft.media)) }
            : item);
        }
        const liveItem = serviceIn(draft)?.items.find((entry) => entry.id === draft.live.liveItemId);
        if (liveItem?.presentationId === presentation.id) {
          draft.live.pages = presentPages(liveItem.pages, draft.media);
          draft.live.label = liveItem.label;
          paintLiveTheme(draft);
        }
      }),
      deletePresentation: (id) => patch((draft) => { draft.presentations = draft.presentations.filter((item) => item.id !== id); }),
      createPresentation: () => patch((draft) => {
        const presentation: Presentation = { id: uid(), title: "New presentation", slides: [{ id: uid(), title: "Title", body: "Your text" }] };
        draft.presentations.unshift(presentation);
        draft.tab = "presentations";
      }),
      saveTheme: (theme) => patch((draft) => {
        const index = draft.themes.findIndex((entry) => entry.id === theme.id);
        if (index >= 0) draft.themes[index] = theme;
        else draft.themes.push(theme);
        if (draft.live.themeId === theme.id) paintLiveTheme(draft);
      }),
      updatePreviewSlide: (pageIndex, next) => patch((draft) => {
        const item = serviceIn(draft)?.items.find((entry) => entry.id === draft.previewItemId);
        const page = item?.pages[pageIndex];
        if (!item || !page) return;
        if (next.title !== undefined) page.title = next.title;
        if (next.lines) page.lines = next.lines;
        if (next.backgroundMediaId === null) page.backgroundMediaId = undefined;
        else if (next.backgroundMediaId !== undefined) page.backgroundMediaId = next.backgroundMediaId;
        if (next.background === null) page.background = undefined;
        else if (next.background !== undefined) page.background = next.background;
        if (item.type === "song" && item.songId && (next.lines || next.title !== undefined)) {
          const songIndex = draft.songs.findIndex((entry) => entry.id === item.songId);
          if (songIndex >= 0) {
            const song = replaceSongPageLines(draft.songs[songIndex], page.id, page.lines, next.title);
            draft.songs[songIndex] = song;
            item.label = song.title;
          }
        }
        if (item.type === "presentation" && item.presentationId && (next.lines || next.title !== undefined)) {
          const presentation = draft.presentations.find((entry) => entry.id === item.presentationId);
          const slide = presentation?.slides.find((entry) => entry.id === page.id);
          if (presentation && slide) {
            if (next.title !== undefined) slide.title = next.title;
            if (next.lines) slide.body = next.lines.join("\n");
            presentation.title = presentation.title;
          }
        }
        if (draft.live.liveItemId === item.id) {
          draft.live.pages = presentPages(item.pages, draft.media);
          paintLiveTheme(draft);
        }
      }),
      openScheduleItem: (id) => patch((draft) => {
        const item = serviceIn(draft)?.items.find((entry) => entry.id === id);
        if (!item) return;
        draft.editingItemId = id;
        draft.previewItemId = id;
        draft.previewPage = 0;
        draft.tab = item.type === "presentation" ? "presentations" : item.type === "media" ? "media" : item.type === "song" ? "songs" : "scriptures";
      }),
      updateEditingItem: () => patch((draft) => {
        const item = serviceIn(draft)?.items.find((entry) => entry.id === draft.editingItemId);
        if (!item) return;
        if (item.type === "song" && item.songId) {
          const song = draft.songs.find((entry) => entry.id === item.songId);
          if (!song) return;
          item.label = song.title;
          item.pages = carryPageLook(item.pages, songPages(song));
        } else if (item.type === "presentation" && item.presentationId) {
          const presentation = draft.presentations.find((entry) => entry.id === item.presentationId);
          if (!presentation) return;
          item.label = presentation.title;
          item.pages = carryPageLook(item.pages, presentationPages(presentation, draft.media));
        } else if (item.type === "media" && item.mediaId) {
          const file = draft.media.find((entry) => entry.id === item.mediaId);
          if (!file) return;
          item.label = file.name;
          item.pages = mediaPages(item.id, file);
        }
        draft.previewItemId = item.id;
        draft.previewPage = 0;
      }),
      updateEditingScripture: (label, text) => patch((draft) => {
        const item = serviceIn(draft)?.items.find((entry) => entry.id === draft.editingItemId);
        if (!item || item.type !== "scripture") return;
        const blocks = text.replace(/\r\n/g, "\n").split(/\n\s*\n/).map((block) => block.split("\n").map((line) => line.trim()).filter(Boolean)).filter((block) => block.length);
        item.label = label.trim() || item.label;
        const reference = item.pages[0]?.reference ?? bibleReferenceLabel(getBibleVersion());
        item.pages = (blocks.length ? blocks : [[""]]).map((lines, index) => ({
          id: `${item.id}:e${index}`,
          kind: "bible" as const,
          title: item.label,
          reference,
          lines,
        }));
        draft.previewItemId = item.id;
        draft.previewPage = 0;
      }),
      goLive: (itemId, page) => {
        const current = service;
        if (!current) return;
        const id = itemId || state.previewItemId;
        const item = current.items.find((entry) => entry.id === id) || null;
        if (!item) return;
        const pageIndex = page ?? (item.id === state.previewItemId ? state.previewPage : 0);
        const theme = resolveTheme(state.themes, current, item);
        const live = buildLive({
          item,
          pageIndex,
          theme,
          media: state.media,
          previous: state.live,
          logoUrl: logoUrlOf(state.media, state.logoMediaId),
          backgroundMediaId: backgroundMediaFor(item, state.songBackgroundMediaId, state.scriptureBackgroundMediaId),
          ...transitionFor(item, state),
        });
        live.theme = applyPageBackground(live.theme, item.pages[live.pageIndex], state.media);
        publish(live);
        patch((draft) => {
          draft.live = live;
          draft.previewItemId = item.id;
          draft.previewPage = live.pageIndex;
        });
        void window.sanctuary?.openOutput();
      },
      exitLive: () => {
        patch((draft) => {
          const current = serviceIn(draft);
          const theme = resolveTheme(draft.themes, current, null);
          draft.live = buildLive({
            item: null,
            pageIndex: 0,
            theme,
            media: draft.media,
            previous: draft.live,
            logoUrl: logoUrlOf(draft.media, draft.logoMediaId),
            ...transitionFor(null, draft),
          });
        });
        void window.sanctuary?.closeOutput();
      },
      jumpLive: (page) => patch((draft) => {
        if (!draft.live.pages.length) return;
        draft.live.pageIndex = Math.max(0, Math.min(draft.live.pages.length - 1, page));
        draft.live.black = false;
        draft.live.clear = false;
        draft.live.logo = false;
        paintLiveTransition(draft);
        paintLiveTheme(draft);
      }),
      liveNext: () => patch((draft) => {
        const current = serviceIn(draft);
        if (!current) return;
        draft.live = stepLive(draft.live, current, 1, draft.themes, draft.media, { song: draft.songBackgroundMediaId, scripture: draft.scriptureBackgroundMediaId });
        paintLiveTransition(draft);
        paintLiveTheme(draft);
      }),
      livePrev: () => patch((draft) => {
        const current = serviceIn(draft);
        if (!current) return;
        draft.live = stepLive(draft.live, current, -1, draft.themes, draft.media, { song: draft.songBackgroundMediaId, scripture: draft.scriptureBackgroundMediaId });
        paintLiveTransition(draft);
        paintLiveTheme(draft);
      }),
      toggleBlack: () => {
        const live = { ...state.live, black: !state.live.black, logo: false };
        if (live.black) live.clear = false;
        publish(live);
        patch((draft) => { draft.live = live; });
        void window.sanctuary?.openOutput();
      },
      toggleClear: () => {
        const live = { ...state.live, clear: !state.live.clear, black: false, logo: false };
        publish(live);
        patch((draft) => { draft.live = live; });
        void window.sanctuary?.openOutput();
      },
      toggleLogo: () => {
        const logoUrl = logoUrlOf(state.media, state.logoMediaId);
        if (!logoUrl) return;
        const live = { ...state.live, logoUrl, logo: !state.live.logo };
        if (live.logo) {
          live.black = false;
          live.clear = false;
        }
        publish(live);
        patch((draft) => { draft.live = live; });
        void window.sanctuary?.openOutput();
      },
      setLogoMedia: (id) => patch((draft) => {
        draft.logoMediaId = id;
        draft.live.logoUrl = logoUrlOf(draft.media, id);
      }),
      assignLogo: (id) => patch((draft) => {
        draft.logoMediaId = id;
        draft.live.logoUrl = logoUrlOf(draft.media, id);
      }),
      setSongBackground: (id) => patch((draft) => {
        draft.songBackgroundMediaId = id;
        paintLiveTheme(draft);
      }),
      setScriptureBackground: (id) => patch((draft) => {
        draft.scriptureBackgroundMediaId = id;
        paintLiveTheme(draft);
      }),
      setThemeBackground: (id) => patch((draft) => {
        const service = serviceIn(draft);
        if (!service) return;
        const ids = new Set<string>([service.themeId, "theme-scripture"]);
        for (const item of service.items) {
          if (item.type === "song" || item.type === "scripture") ids.add(item.themeId || service.themeId);
        }
        for (const theme of draft.themes) {
          if (ids.has(theme.id)) theme.backgroundMediaId = id;
        }
        draft.songBackgroundMediaId = undefined;
        draft.scriptureBackgroundMediaId = undefined;
        paintLiveTheme(draft);
      }),
      setVideo: (videoPatch) => patch((draft) => {
        draft.live.video = { ...(draft.live.video ?? emptyVideo()), ...videoPatch };
      }),
      setTransition: (style) => patch((draft) => {
        draft.transition = style;
        paintLiveTransition(draft);
      }),
      setTransitionMs: (ms) => patch((draft) => {
        draft.transitionMs = Math.min(1600, Math.max(200, Math.round(ms)));
        paintLiveTransition(draft);
      }),
      applySongTransition: () => patch((draft) => {
        draft.songTransition = draft.transition;
        draft.songTransitionMs = draft.transitionMs;
        paintLiveTransition(draft);
      }),
      applyScriptureTransition: () => patch((draft) => {
        draft.scriptureTransition = draft.transition;
        draft.scriptureTransitionMs = draft.transitionMs;
        paintLiveTransition(draft);
      }),
      setAlert: (alertPatch) => patch((draft) => { draft.live.alert = { ...draft.live.alert, ...alertPatch }; }),
      setTimer: (timerPatch) => patch((draft) => { draft.live.timer = { ...draft.live.timer, ...timerPatch }; }),
      startTimer: () => patch((draft) => {
        if (!draft.live.timer.running) {
          draft.live.timer.running = true;
          draft.live.timer.runningSince = Date.now();
          draft.live.timer.visible = true;
        }
      }),
      pauseTimer: () => patch((draft) => {
        const timer = draft.live.timer;
        if (timer.running && timer.runningSince) timer.baseMs += Date.now() - timer.runningSince;
        timer.running = false;
        timer.runningSince = null;
      }),
      resetTimer: () => patch((draft) => {
        draft.live.timer = { ...emptyTimer(), mode: draft.live.timer.mode, durationMs: draft.live.timer.durationMs, label: draft.live.timer.label, visible: draft.live.timer.visible };
      }),
    };
  }, [state]);

  return <SanctuaryContext.Provider value={api}>{children}</SanctuaryContext.Provider>;
}

export function useSanctuary() {
  const value = useContext(SanctuaryContext);
  if (!value) throw new Error("Sanctuary store is missing");
  return value;
}
