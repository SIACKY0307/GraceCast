import { useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent } from "react";
import {
  bibleCatalog,
  bibleVersionInfo,
  ensureBible,
  forgetBible,
  getBibleVersion,
  listBibleVersions,
  searchScripture,
  setBibleVersion,
  subscribeBibleVersions,
  type BibleTranslation,
  type VerseHit,
} from "../core/bible";
import { removeImportedBible } from "../core/bibleLibrary";
import { BibleImport } from "./BibleImport";
import type { LibraryTab, MediaItem, Presentation, Song, Theme, TransitionStyle } from "../core/types";
import { mediaSrc } from "../core/slides";
import { dragLibrary } from "./dnd";
import { Hint, Hinted } from "./hints";
import { LyricBox } from "./LyricBox";
import { useSanctuary } from "./store";

const TABS: { id: LibraryTab; label: string; hint: string }[] = [
  { id: "songs", label: "Songs", hint: "Your lyric library. Open a song, edit it, or add it to the schedule." },
  { id: "scriptures", label: "Scriptures", hint: "Look up a passage offline and add the verses to the schedule." },
  { id: "media", label: "Media", hint: "Images and videos. Double-click one to add it to the schedule. Drag one onto a preview slide to use it as that slide's background." },
  { id: "presentations", label: "Presentations", hint: "Custom slides, such as a welcome or announcements." },
  { id: "themes", label: "Themes", hint: "Colors, type, and background for the slides." },
  { id: "animations", label: "Animation", hint: "How slides move from one to the next." },
];

const FONTS = ["Segoe UI", "Georgia", "Cambria", "Calibri", "Arial", "Garamond"];

export function Library() {
  const store = useSanctuary();
  return (
    <section className="library">
      <div className="tabs">
        {TABS.map((tab) => (
          <Hinted key={tab.id} text={tab.hint}>
            <button type="button" className={store.tab === tab.id ? "tab on" : "tab"} onClick={() => store.setTab(tab.id)}>{tab.label}</button>
          </Hinted>
        ))}
      </div>
      <div className="library-body">
        {store.tab === "songs" && <Songs />}
        {store.tab === "scriptures" && <Scriptures />}
        {store.tab === "media" && <MediaLibrary />}
        {store.tab === "presentations" && <Presentations />}
        {store.tab === "themes" && <Themes />}
        {store.tab === "animations" && <Animations />}
      </div>
    </section>
  );
}

function sameTitle(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function Songs() {
  const store = useSanctuary();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(store.songs[0]?.id ?? "");
  const [updated, setUpdated] = useState(false);
  const [titleAtFocus, setTitleAtFocus] = useState("");
  const [duplicate, setDuplicate] = useState<{ title: string; previous: string } | null>(null);
  const songs = store.songs.filter((song) => `${song.title} ${song.author}`.toLowerCase().includes(query.toLowerCase()));
  const saved = store.songs.find((entry) => entry.id === selected) || songs[0];
  const [draft, setDraft] = useState<Song | null>(saved ?? null);
  const song = draft && saved && draft.id === saved.id ? draft : saved;
  const dirty = Boolean(song && saved && JSON.stringify(song) !== JSON.stringify(saved));
  const lastSavedSong = useRef(saved);
  const editingSong = store.editingItem?.type === "song" ? store.editingItem.songId : null;
  useEffect(() => {
    if (editingSong) setSelected(editingSong);
  }, [store.editingItemId, editingSong]);
  useEffect(() => {
    if (saved && saved.id !== selected) setSelected(saved.id);
  }, [saved, selected]);
  useEffect(() => {
    if (!saved) return;
    const previous = lastSavedSong.current;
    lastSavedSong.current = saved;
    setDraft((current) => {
      if (!current || current.id !== saved.id) return saved;
      if (previous && current.id === previous.id && JSON.stringify(current) === JSON.stringify(previous)) return saved;
      return current;
    });
  }, [saved]);

  const update = (next: Song) => setDraft(next);
  const titleTaken = (title: string, exceptId?: string) => store.songs.some((entry) => entry.id !== exceptId && sameTitle(entry.title, title) && title.trim());
  const commitTitle = () => {
    if (!song) return;
    const next = song.title;
    if (!next.trim() || sameTitle(next, titleAtFocus)) return;
    if (titleTaken(next, song.id)) setDuplicate({ title: next.trim(), previous: titleAtFocus });
  };

  return (
    <div className="split">
      <div className="list">
        <div className="row-tools">
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search songs" />
          <Hinted text="Creates a new song. A blank line in the lyrics starts a new slide.">
            <button type="button" className="btn" onClick={() => {
              if (titleTaken("New song")) setDuplicate({ title: "New song", previous: "" });
              else store.createSong();
            }}>+ New</button>
          </Hinted>
        </div>
        {songs.map((entry) => (
          <div key={entry.id} className={song?.id === entry.id ? "list-row on" : "list-row"}>
            <button
              type="button"
              draggable
              onDragStart={(event) => dragLibrary(event, { kind: "song", id: entry.id })}
              className="list-item"
              onClick={() => setSelected(entry.id)}
              onDoubleClick={() => store.addSongItem(entry.id)}
            >
              <b>{entry.title}</b>
              <small>{entry.author || "Unknown"}</small>
            </button>
            <Hinted text="Deletes this song from the library.">
              <button type="button" className="trash" aria-label={`Delete ${entry.title}`} onClick={() => store.deleteSong(entry.id)}>
                <TrashIcon />
              </button>
            </Hinted>
          </div>
        ))}
      </div>
      {song && (
        <div className="editor">
          <div className="row-tools">
            <input
              value={song.title}
              onFocus={() => setTitleAtFocus(song.title)}
              onBlur={commitTitle}
              onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
              onChange={(event) => update({ ...song, title: event.target.value })}
            />
            <input value={song.author} placeholder="Author" onChange={(event) => update({ ...song, author: event.target.value })} />
            {(dirty || updated) && (
              <Hinted text="Saves these changes and updates this song everywhere it is already on the schedule.">
                <button type="button" className="btn primary" onClick={() => {
                  store.syncSongToSchedule(song);
                  setUpdated(true);
                  window.setTimeout(() => setUpdated(false), 1200);
                }}>{updated ? "Updated" : "Update"}</button>
              </Hinted>
            )}
            <Hinted text="Adds this song to the schedule.">
              <button type="button" className="btn primary" onClick={() => {
                if (dirty) store.syncSongToSchedule(song);
                store.addSongItem(song.id);
              }}>Add to schedule</button>
            </Hinted>
            <Hinted text="Deletes this song from the library.">
              <button type="button" className="btn danger" onClick={() => store.deleteSong(song.id)}>Delete</button>
            </Hinted>
          </div>
          <LyricBox song={song} onChange={update} />
        </div>
      )}
      {duplicate && (
        <div className="notice-backdrop" role="presentation" onMouseDown={() => {
          if (duplicate.previous && song) update({ ...song, title: duplicate.previous });
          setDuplicate(null);
        }}>
          <div className="notice" role="dialog" aria-modal="true" aria-labelledby="duplicate-title" onMouseDown={(event) => event.stopPropagation()}>
            <strong id="duplicate-title">This title is already saved</strong>
            <p>“{duplicate.title}” is already in your songs. Save another song with this title?</p>
            <div className="row-tools">
              <button type="button" className="btn primary" onClick={() => {
                if (!duplicate.previous) store.createSong();
                else setTitleAtFocus(duplicate.title);
                setDuplicate(null);
              }}>Save song</button>
              <button type="button" className="btn" onClick={() => {
                if (duplicate.previous && song) update({ ...song, title: duplicate.previous });
                setDuplicate(null);
              }}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M9 3h6l1 2h4v2H4V5h4l1-2Zm1 6h2v9h-2V9Zm4 0h2v9h-2V9ZM7 9h2v9H7V9Z" />
    </svg>
  );
}

function Scriptures() {
  const store = useSanctuary();
  const editing = store.editingItem?.type === "scripture" ? store.editingItem : null;
  const [draft, setDraft] = useState("");
  const [label, setLabel] = useState("");
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [updated, setUpdated] = useState(false);
  if (editing && editing.id !== loadedId) {
    setLoadedId(editing.id);
    setLabel(editing.label);
    setDraft(editing.pages.map((page) => page.lines.join("\n")).join("\n\n"));
  }
  const [query, setQuery] = useState("John 3:16");
  const [hits, setHits] = useState<VerseHit[]>([]);
  const [total, setTotal] = useState(0);
  const [books, setBooks] = useState<{ name: string; chapters: number }[]>([]);
  const [bookName, setBookName] = useState("John");
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [version, setVersion] = useState<BibleTranslation>(() => getBibleVersion());
  const [versions, setVersions] = useState(() => listBibleVersions());
  const [importOpen, setImportOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const versionMeta = bibleVersionInfo(version);
  const [status, setStatus] = useState(versionMeta.loading);

  useEffect(() => subscribeBibleVersions(() => setVersions(listBibleVersions())), []);

  useEffect(() => {
    let cancel = false;
    setStatus(versionMeta.loading);
    setBooks([]);
    ensureBible(version).then(() => {
      if (cancel) return;
      setBooks(bibleCatalog(version));
      setStatus("");
    }).catch(() => { if (!cancel) setStatus(versionMeta.error); });
    return () => { cancel = true; };
  }, [version, versionMeta.error, versionMeta.loading, reloadKey]);

  const pickVersion = (next: BibleTranslation) => {
    if (next === version) return;
    setBibleVersion(next);
    setVersion(next);
  };

  const dropVersion = async (id: string) => {
    await removeImportedBible(id);
    forgetBible(id);
    if (version === id) pickVersion("kjv");
  };

  useEffect(() => {
    if (status) return;
    const handle = window.setTimeout(() => {
      const next = searchScripture(query, 80, version);
      setHits(next.hits);
      setTotal(next.total);
      const flags: Record<string, boolean> = {};
      if (query.includes(":") || /\d/.test(query)) next.hits.forEach((hit) => { flags[keyOf(hit)] = true; });
      setPicked(flags);
    }, 160);
    return () => window.clearTimeout(handle);
  }, [query, status, version]);

  const chosen = useMemo(() => hits.filter((hit) => picked[keyOf(hit)]), [hits, picked]);
  const allOn = hits.length > 0 && chosen.length === hits.length;
  const allRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = chosen.length > 0 && !allOn;
  }, [chosen.length, allOn]);
  const toggleAll = () => {
    if (!hits.length) return;
    if (allOn) {
      setPicked({});
      return;
    }
    const flags: Record<string, boolean> = {};
    hits.forEach((hit) => { flags[keyOf(hit)] = true; });
    setPicked(flags);
  };
  const currentBook = books.find((book) => book.name === bookName);
  const openChapter = (name: string, chapter: number) => {
    setBookName(name);
    setQuery(`${name} ${chapter}`);
  };
  const countLabel = status
    ? status
    : total > hits.length
      ? `${hits.length} of ${total} verses`
      : `${hits.length} verse${hits.length === 1 ? "" : "s"}`;

  return (
    <div className="split scripture">
      <div className="list narrow bible-books">
        <div className="bible-versions">
          {versions.map((entry) => (
            <div key={entry.id} className={entry.builtin ? "bible-version-row" : "bible-version-row imported"}>
              <Hinted text={`${entry.name}, stored on this computer.`}>
                <button type="button" className={entry.id === version ? "trans on" : "trans"} onClick={() => pickVersion(entry.id)}>
                  {entry.label}
                </button>
              </Hinted>
              {!entry.builtin && (
                <button type="button" className="trash bible-remove" aria-label={`Remove ${entry.name}`} title={`Remove ${entry.name}`} onClick={() => void dropVersion(entry.id)}>
                  <TrashIcon />
                </button>
              )}
            </div>
          ))}
          <Hinted text="Adds another Bible from a download or a local file.">
            <button type="button" className="bible-add" onClick={() => setImportOpen(true)} aria-label="Add Bible">+</button>
          </Hinted>
        </div>
        <p className="hint">{books.length ? `${books.length} book${books.length === 1 ? "" : "s"} offline` : versionMeta.name}</p>
        {books.map((book) => (
          <button type="button" key={book.name} className={book.name === bookName ? "bible-book on" : "bible-book"} onClick={() => openChapter(book.name, 1)}>
            {book.name}
          </button>
        ))}
      </div>
      <div className="editor">
        {editing && (
          <div className="section">
            <div className="row-tools">
              <input value={label} onChange={(event) => setLabel(event.target.value)} />
              <Hinted text="Saves these verse changes onto the schedule item you opened.">
                <button type="button" className="btn primary" onClick={() => { store.updateEditingScripture(label, draft); setUpdated(true); window.setTimeout(() => setUpdated(false), 1200); }}>{updated ? "Updated" : "Update"}</button>
              </Hinted>
            </div>
            <textarea rows={6} value={draft} onChange={(event) => setDraft(event.target.value)} />
            <p className="hint">A blank line starts a new slide.</p>
          </div>
        )}
        {currentBook && (
          <div className="chapter-row">
            {Array.from({ length: currentBook.chapters }, (_, index) => (
              <button type="button" key={index + 1} className={query === `${currentBook.name} ${index + 1}` ? "on" : ""} onClick={() => openChapter(currentBook.name, index + 1)}>
                {index + 1}
              </button>
            ))}
          </div>
        )}
        <div className="row-tools">
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Romans 8:31 or a phrase" />
          <Hinted text="Adds the checked verses to the schedule. The box beside Reference selects every verse in the list.">
            <button type="button" className="btn primary" disabled={!chosen.length} onClick={() => store.addScripture(chosen, version)}>Add to schedule</button>
          </Hinted>
          <span className="hint">{countLabel}</span>
        </div>
        <div className="verse-table">
          <div className="verse head">
            <input ref={allRef} type="checkbox" checked={allOn} disabled={!hits.length} onChange={toggleAll} aria-label="Select all verses" />
            <span>Reference</span>
            <span>Scripture</span>
          </div>
          {hits.map((hit) => {
            const id = keyOf(hit);
            return (
              <label key={id} className={picked[id] ? "verse on" : "verse"}>
                <input type="checkbox" checked={Boolean(picked[id])} onChange={() => setPicked((current) => ({ ...current, [id]: !current[id] }))} />
                <b>{hit.book} {hit.chapter}:{hit.verse}</b>
                <span>{hit.text}</span>
              </label>
            );
          })}
        </div>
      </div>
      {importOpen && (
        <BibleImport
          onClose={() => setImportOpen(false)}
          onImported={(id) => {
            forgetBible(id);
            setBibleVersion(id);
            setVersion(id);
            setReloadKey((value) => value + 1);
          }}
        />
      )}
    </div>
  );
}

function keyOf(hit: VerseHit) {
  return `${hit.book}:${hit.chapter}:${hit.verse}`;
}

function MediaLibrary() {
  const store = useSanctuary();
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("pointerdown", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [menu]);
  const picked = store.media.find((item) => item.id === menu?.id);
  const themeIds = new Set(store.themes.filter((theme) => theme.backgroundMediaId).map((theme) => theme.backgroundMediaId));
  const images = store.media.filter((item) => item.kind === "image");
  const videos = store.media.filter((item) => item.kind === "video");
  const openMenu = (id: string, event: MouseEvent) => {
    event.preventDefault();
    setMenu({ x: Math.min(event.clientX, window.innerWidth - 250), y: Math.min(event.clientY, window.innerHeight - 190), id });
  };

  return (
    <div className="media-pane">
      <div className="row-tools">
        <Hinted text="Adds an image or video from your computer.">
          <button type="button" className="btn primary" onClick={() => void store.importMedia()}>Import image or video</button>
        </Hinted>
        {!window.sanctuary && (
          <Hinted text="Picks an image or video in the browser preview.">
          <label className="btn">
            Browse
            <input
              hidden
              type="file"
              accept="image/*,video/mp4,video/webm"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) store.addLocalFile(file);
                event.target.value = "";
              }}
            />
          </label>
          </Hinted>
        )}
        <span className="hint">Drag a file onto a preview slide to use it as that slide's background. Right-click for logo, theme, or a song or scripture background.</span>
      </div>
      <MediaGroup title="Images" empty="No images yet." items={images} marksFor={(item) => mediaMarks(item, store, themeIds)} onMenu={openMenu} />
      <MediaGroup title="Videos" empty="No videos yet." items={videos} marksFor={(item) => mediaMarks(item, store, themeIds)} onMenu={openMenu} />
      {menu && picked && (
        <div className="context-menu" style={{ left: menu.x, top: menu.y }} onPointerDown={(event) => event.stopPropagation()}>
          {picked.kind === "image" && <button type="button" onClick={() => { store.assignLogo(picked.id); setMenu(null); }}>Set as logo</button>}
          <button type="button" onClick={() => { store.setThemeBackground(picked.id); setMenu(null); }}>Set as theme</button>
          <button type="button" onClick={() => { store.setSongBackground(picked.id); setMenu(null); }}>Set as background for songs</button>
          <button type="button" onClick={() => { store.setScriptureBackground(picked.id); setMenu(null); }}>Set as background for scriptures</button>
        </div>
      )}
    </div>
  );
}

function mediaMarks(item: MediaItem, store: ReturnType<typeof useSanctuary>, themeIds: Set<string | undefined>) {
  return [
    item.id === store.logoMediaId ? "Logo" : "",
    item.id === store.songBackgroundMediaId ? "Songs" : "",
    item.id === store.scriptureBackgroundMediaId ? "Scripture" : "",
    themeIds.has(item.id) ? "Theme" : "",
  ].filter(Boolean);
}

function MediaGroup({ title, empty, items, marksFor, onMenu }: {
  title: string;
  empty: string;
  items: MediaItem[];
  marksFor: (item: MediaItem) => string[];
  onMenu: (id: string, event: MouseEvent) => void;
}) {
  const store = useSanctuary();
  return (
    <section className="media-section">
      <h3>{title}</h3>
      {items.length > 0 ? (
        <div className="media-grid">
          {items.map((item) => {
            const marks = marksFor(item);
            const src = mediaSrc(item.filename);
            return (
              <div
                key={item.id}
                className="media-card"
                draggable
                title={item.name}
                onDragStart={(event) => dragLibrary(event, { kind: "media", id: item.id })}
                onDoubleClick={() => store.addMediaItem(item.id)}
                onContextMenu={(event) => onMenu(item.id, event)}
              >
                {item.kind === "video" ? (
                  <video
                    src={src}
                    muted
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={(event) => {
                      const video = event.currentTarget;
                      if (video.currentTime < 0.1) video.currentTime = 0.1;
                    }}
                  />
                ) : (
                  <img src={src} alt="" />
                )}
                {marks.length > 0 && <span className="media-marks">{marks.map((mark) => <span key={mark}>{mark}</span>)}</span>}
                <span className="media-actions">
                  <Hint text="Removes this file from the library." />
                  <button type="button" className="trash" aria-label={`Remove ${item.name}`} onClick={() => void store.removeMedia(item.id)}>
                    <TrashIcon />
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="empty">{empty}</p>
      )}
    </section>
  );
}

function Presentations() {
  const store = useSanctuary();
  const [selected, setSelected] = useState(store.presentations[0]?.id ?? "");
  const [updated, setUpdated] = useState(false);
  const editingPresentation = store.editingItem?.type === "presentation" ? store.editingItem.presentationId : null;
  const saved = store.presentations.find((entry) => entry.id === selected) || store.presentations[0];
  const [draft, setDraft] = useState<Presentation | null>(saved ?? null);
  const presentation = draft && saved && draft.id === saved.id ? draft : saved;
  const dirty = Boolean(presentation && saved && JSON.stringify(presentation) !== JSON.stringify(saved));
  const lastSavedPresentation = useRef(saved);
  const update = (next: Presentation) => setDraft(next);
  useEffect(() => {
    if (editingPresentation) setSelected(editingPresentation);
  }, [store.editingItemId, editingPresentation]);
  useEffect(() => {
    if (!saved) return;
    const previous = lastSavedPresentation.current;
    lastSavedPresentation.current = saved;
    setDraft((current) => {
      if (!current || current.id !== saved.id) return saved;
      if (previous && current.id === previous.id && JSON.stringify(current) === JSON.stringify(previous)) return saved;
      return current;
    });
  }, [saved]);
  return (
    <div className="split">
      <div className="list">
        <div className="row-tools">
          <Hinted text="Starts a new presentation.">
            <button type="button" className="btn" onClick={() => store.createPresentation()}>+ New</button>
          </Hinted>
        </div>
        {store.presentations.map((entry) => (
          <button
            type="button"
            key={entry.id}
            draggable
            onDragStart={(event) => dragLibrary(event, { kind: "presentation", id: entry.id })}
            className={presentation?.id === entry.id ? "list-item on" : "list-item"}
            onClick={() => setSelected(entry.id)}
            onDoubleClick={() => store.addPresentationItem(entry.id)}
          >
            <b>{entry.title}</b>
            <small>{entry.slides.length} slides</small>
          </button>
        ))}
      </div>
      {presentation && (
        <div className="editor">
          <div className="row-tools">
            <input value={presentation.title} onChange={(event) => update({ ...presentation, title: event.target.value })} />
            {(dirty || updated) && (
              <Hinted text="Saves these slide changes and updates this presentation everywhere it is already on the schedule.">
                <button type="button" className="btn primary" onClick={() => {
                  store.syncPresentationToSchedule(presentation);
                  setUpdated(true);
                  window.setTimeout(() => setUpdated(false), 1200);
                }}>{updated ? "Updated" : "Update"}</button>
              </Hinted>
            )}
            <Hinted text="Adds this presentation to the schedule.">
              <button type="button" className="btn primary" onClick={() => {
                if (dirty) store.syncPresentationToSchedule(presentation);
                store.addPresentationItem(presentation.id);
              }}>Add to schedule</button>
            </Hinted>
            <Hinted text="Deletes this presentation from the library.">
              <button type="button" className="btn danger" onClick={() => store.deletePresentation(presentation.id)}>Delete</button>
            </Hinted>
          </div>
          {presentation.slides.map((slide, index) => (
            <div key={slide.id} className="section">
              <input value={slide.title} onChange={(event) => update({ ...presentation, slides: presentation.slides.map((entry) => entry.id === slide.id ? { ...entry, title: event.target.value } : entry) })} />
              <textarea rows={3} value={slide.body} onChange={(event) => update({ ...presentation, slides: presentation.slides.map((entry) => entry.id === slide.id ? { ...entry, body: event.target.value } : entry) })} />
              <div className="row-tools">
                <select
                  value={slide.mediaId || ""}
                  onChange={(event) => update({ ...presentation, slides: presentation.slides.map((entry) => entry.id === slide.id ? { ...entry, mediaId: event.target.value || undefined } : entry) })}
                >
                  <option value="">No image</option>
                  {store.media.filter((item) => item.kind === "image").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
                <Hinted text="Removes this slide from the presentation.">
                  <button type="button" className="textish" onClick={() => update({ ...presentation, slides: presentation.slides.filter((entry) => entry.id !== slide.id) })}>Remove slide {index + 1}</button>
                </Hinted>
              </div>
            </div>
          ))}
          <Hinted text="Adds another slide to this presentation.">
            <button type="button" className="btn" onClick={() => update({ ...presentation, slides: [...presentation.slides, { id: crypto.randomUUID(), title: "Title", body: "" }] })}>Add slide</button>
          </Hinted>
        </div>
      )}
    </div>
  );
}

function Themes() {
  const store = useSanctuary();
  const [selected, setSelected] = useState(store.themes[0]?.id ?? "theme-worship");
  const theme = store.themes.find((entry) => entry.id === selected) || store.themes[0];
  const update = (next: Theme) => store.saveTheme(next);
  if (!theme) return null;
  return (
    <div className="split">
      <div className="list">
        {store.themes.map((entry) => (
          <button type="button" key={entry.id} className={theme.id === entry.id ? "list-item on" : "list-item"} onClick={() => setSelected(entry.id)}>
            <b>{entry.name}</b>
            <small>{entry.id === "theme-scripture" ? "Used for scripture slides" : "Used for song slides"}</small>
          </button>
        ))}
      </div>
      <div className="editor theme-form">
        <div className="row-tools">
          <strong>{theme.name}</strong>
          <span className="hint">{theme.id === "theme-scripture" ? "This theme is used for scripture." : "This theme is used for songs."}</span>
        </div>
        <div className="theme-grid">
          <label>Background <input type="color" value={toHex(theme.background)} onChange={(event) => update({ ...theme, background: event.target.value })} /></label>
          <label>Text <input type="color" value={toHex(theme.textColor)} onChange={(event) => update({ ...theme, textColor: event.target.value })} /></label>
          <label>Font
            <select value={theme.fontFamily} onChange={(event) => update({ ...theme, fontFamily: event.target.value })}>
              {FONTS.map((font) => <option key={font}>{font}</option>)}
            </select>
          </label>
          <label>Title {theme.titleSize}<input type="range" min={28} max={120} value={theme.titleSize} onChange={(event) => update({ ...theme, titleSize: Number(event.target.value) })} /></label>
          <label>Body {theme.bodySize}<input type="range" min={24} max={100} value={theme.bodySize} onChange={(event) => update({ ...theme, bodySize: Number(event.target.value) })} /></label>
          <label>Align
            <select value={theme.align} onChange={(event) => update({ ...theme, align: event.target.value as Theme["align"] })}>
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </label>
          <label>Height {(theme.vertical ?? 50) < 34 ? "Top" : (theme.vertical ?? 50) > 66 ? "Bottom" : "Middle"}
            <input type="range" min={0} max={100} value={theme.vertical ?? 50} aria-label="Text height" onChange={(event) => update({ ...theme, vertical: Number(event.target.value) })} />
          </label>
          <label className="check"><input type="checkbox" checked={theme.shadow} onChange={(event) => update({ ...theme, shadow: event.target.checked })} /> Text shadow</label>
          <label>Background media
            <select value={theme.backgroundMediaId || ""} onChange={(event) => update({ ...theme, backgroundMediaId: event.target.value || undefined })}>
              <option value="">None</option>
              {store.media.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label>Alert bar <input type="color" value={toHex(theme.lowerBg)} onChange={(event) => update({ ...theme, lowerBg: event.target.value })} /></label>
          <label>Alert text <input type="color" value={toHex(theme.lowerText)} onChange={(event) => update({ ...theme, lowerText: event.target.value })} /></label>
        </div>
      </div>
    </div>
  );
}

const ANIMATIONS: { id: TransitionStyle; label: string; detail: string }[] = [
  { id: "none", label: "None", detail: "Cut straight to the next slide" },
  { id: "fade", label: "Fade", detail: "The new slide fades in" },
  { id: "dissolve", label: "Dissolve", detail: "A soft blur into the next slide" },
  { id: "slide", label: "Slide", detail: "The next slide glides in from the right" },
  { id: "slide-up", label: "Slide up", detail: "The next slide rises from below" },
  { id: "slide-down", label: "Slide down", detail: "The next slide drops from above" },
  { id: "pan-up", label: "Pan up", detail: "The previous slide glides up while the next slide glides in" },
  { id: "pan-down", label: "Pan down", detail: "The previous slide glides down while the next slide glides in" },
  { id: "push", label: "Push", detail: "The next slide pushes across" },
  { id: "zoom", label: "Zoom", detail: "The next slide settles in from larger" },
  { id: "wipe", label: "Horizontal wipe", detail: "The next slide wipes across from the left. The previous slide stays put" },
  { id: "wipe-vertical", label: "Vertical wipe", detail: "The next slide wipes down from the top. The previous slide stays put" },
  { id: "circle", label: "Circle reveal", detail: "A circle opens from the center and reveals the next slide" },
];

function paceLabel(ms: number) {
  const pace = ms <= 450 ? "Fast" : ms <= 900 ? "Medium" : "Slow";
  return `${pace} · ${(ms / 1000).toFixed(1)}s`;
}

function Animations() {
  const store = useSanctuary();
  const [applied, setApplied] = useState<"songs" | "scriptures" | null>(null);
  const mark = (which: "songs" | "scriptures") => {
    setApplied(which);
    window.setTimeout(() => setApplied((current) => current === which ? null : current), 1200);
  };
  const songLabel = ANIMATIONS.find((style) => style.id === store.songTransition)?.label;
  const scriptureLabel = ANIMATIONS.find((style) => style.id === store.scriptureTransition)?.label;
  return (
    <div className="anim-pane">
      <p className="hint">Choose a style and speed, then apply it to song slides or scripture slides.</p>
      <div className="anim-grid">
        {ANIMATIONS.map((style) => (
          <button type="button" key={style.id} className={store.transition === style.id ? "anim-card on" : "anim-card"} onClick={() => store.setTransition(style.id)}>
            <span className={`anim-swatch anim-${style.id}`} />
            <b>{style.label}</b>
            <small>{style.detail}</small>
          </button>
        ))}
      </div>
      <label className="anim-speed">Speed
        <input type="range" min={200} max={1600} step={50} value={store.transitionMs} aria-label="Transition speed" onChange={(event) => store.setTransitionMs(Number(event.target.value))} />
        <span>{paceLabel(store.transitionMs)}</span>
      </label>
      <p className="hint">Left is faster. Right is slower.</p>
      <div className="row-tools">
        <Hinted text="Uses the chosen animation for song slides.">
          <button type="button" className="btn primary" onClick={() => { store.applySongTransition(); mark("songs"); }}>{applied === "songs" ? "Applied to songs" : "Apply to songs"}</button>
        </Hinted>
        <Hinted text="Uses the chosen animation for scripture slides.">
          <button type="button" className="btn primary" onClick={() => { store.applyScriptureTransition(); mark("scriptures"); }}>{applied === "scriptures" ? "Applied to scriptures" : "Apply to scriptures"}</button>
        </Hinted>
      </div>
      <p className="hint">Songs: {songLabel ? `${songLabel} · ${paceLabel(store.songTransitionMs || store.transitionMs)}` : "not set yet"}</p>
      <p className="hint">Scriptures: {scriptureLabel ? `${scriptureLabel} · ${paceLabel(store.scriptureTransitionMs || store.transitionMs)}` : "not set yet"}</p>
    </div>
  );
}

function toHex(color: string) {
  if (/^#[0-9a-fA-F]{6}$/.test(color)) return color;
  return "#000000";
}
