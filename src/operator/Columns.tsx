import { useEffect, useState, type CSSProperties, type DragEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Stage } from "../core/Stage";
import { backgroundMediaFor, presentPages, resolveTheme, toOutputTheme } from "../core/slides";
import type { MediaItem, OutputState, Presentation, ServiceItem, Song } from "../core/types";
import { dragSchedule, readDrop } from "./dnd";
import { Hinted } from "./hints";
import { useSanctuary } from "./store";

function missingNote(entry: ServiceItem, songs: Song[], media: MediaItem[], presentations: Presentation[]) {
  const hasMedia = (id?: string) => Boolean(id && media.some((file) => file.id === id));
  if (entry.type === "song" && entry.songId && !songs.some((song) => song.id === entry.songId)) return "Deleted from songs";
  if (entry.type === "media" && !hasMedia(entry.mediaId)) return "Deleted from media";
  if (entry.type === "presentation" && entry.presentationId && !presentations.some((item) => item.id === entry.presentationId)) return "Deleted from presentations";
  if (entry.pages.some((page) => page.mediaId && !hasMedia(page.mediaId))) return "A media file used here was deleted";
  return "";
}

const LIVE_KEY = "sanctuary-live-w";
const MONITOR_KEY = "sanctuary-live-monitor-h";

function clampMonitor(height: number, panelHeight: number) {
  const max = Math.max(140, panelHeight - 150);
  return Math.min(max, Math.max(120, Math.round(height)));
}

function clampLive(width: number, workspace: HTMLElement) {
  const bounds = workspace.getBoundingClientRect();
  const schedule = workspace.querySelector(".schedule")?.getBoundingClientRect().width ?? 280;
  const max = Math.max(220, bounds.width - schedule - 48 - 280);
  return Math.min(max, Math.max(220, Math.round(width)));
}

export function Columns() {
  const store = useSanctuary();
  const [liveWidth, setLiveWidth] = useState(() => {
    const saved = Number(localStorage.getItem(LIVE_KEY));
    return Number.isFinite(saved) && saved >= 220 ? saved : 320;
  });
  const [monitorHeight, setMonitorHeight] = useState(() => {
    const saved = Number(localStorage.getItem(MONITOR_KEY));
    return Number.isFinite(saved) && saved >= 120 ? saved : 240;
  });
  useEffect(() => {
    localStorage.setItem(LIVE_KEY, String(liveWidth));
  }, [liveWidth]);
  useEffect(() => {
    localStorage.setItem(MONITOR_KEY, String(monitorHeight));
  }, [monitorHeight]);

  const resizeLive = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const workspace = event.currentTarget.parentElement;
    if (!workspace) return;
    const bounds = workspace.getBoundingClientRect();
    document.body.classList.add("resizing-col");
    const move = (e: PointerEvent) => setLiveWidth(clampLive(bounds.right - e.clientX - 16, workspace));
    const up = () => {
      document.body.classList.remove("resizing-col");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const resizeMonitor = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const panel = event.currentTarget.parentElement;
    if (!panel) return;
    const bounds = panel.getBoundingClientRect();
    document.body.classList.add("resizing-row");
    const move = (e: PointerEvent) => setMonitorHeight(clampMonitor(bounds.bottom - e.clientY, bounds.height));
    const up = () => {
      document.body.classList.remove("resizing-row");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const item = store.previewItem;
  const previewTheme = resolveTheme(store.themes, store.service, item);
  const previewPages = item ? presentPages(item.pages, store.media) : [];
  const previewIndex = Math.min(store.previewPage, Math.max(0, previewPages.length - 1));
  const previewState: OutputState = {
    themeId: previewTheme?.id || store.live.themeId,
    liveItemId: item?.id ?? null,
    label: item?.label || "Preview",
    theme: previewTheme ? toOutputTheme(previewTheme, store.media, backgroundMediaFor(item, store.songBackgroundMediaId, store.scriptureBackgroundMediaId)) : store.live.theme,
    pages: previewPages,
    pageIndex: previewIndex,
    black: false,
    clear: !item,
    logo: false,
    alert: { visible: false, title: "", subtitle: "" },
    video: { playing: true, loop: true, volume: 1, muted: false },
    transition: "none",
    transitionMs: 0,
    timer: { ...store.live.timer, visible: false },
  };
  const video = store.live.video ?? { playing: true, loop: true, volume: 1, muted: false };
  const livePage = store.live.pages[store.live.pageIndex];
  const liveVideo = !store.live.black && !store.live.logo && (livePage?.mediaKind === "video" || store.live.theme.backgroundKind === "video");

  const acceptDrop = (event: DragEvent, targetId?: string) => {
    event.preventDefault();
    const drop = readDrop(event);
    if (!drop) return;
    if (drop.type === "schedule" && targetId) store.moveItem(drop.id, targetId);
    if (drop.type === "library") {
      if (drop.payload.kind === "song") store.addSongItem(drop.payload.id);
      if (drop.payload.kind === "presentation") store.addPresentationItem(drop.payload.id);
      if (drop.payload.kind === "media") store.addMediaItem(drop.payload.id);
    }
  };

  return (
    <div className="workspace" style={{ "--live-w": `${liveWidth}px` } as CSSProperties}>
      <section className="panel schedule">
        <header className="panel-head">
          <div>
            <span className="eyebrow">Schedule</span>
            <input className="name" value={store.service?.name || ""} onChange={(event) => store.renameService(event.target.value)} />
          </div>
          {store.services.length > 1 && (
            <select value={store.activeServiceId} onChange={(event) => store.setActiveService(event.target.value)} aria-label="Service">
              {store.services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
            </select>
          )}
        </header>
        <div className="schedule-list" onDragOver={(event) => event.preventDefault()} onDrop={(event) => acceptDrop(event)}>
          {store.service?.items.map((entry) => {
            const gone = missingNote(entry, store.songs, store.media, store.presentations);
            return (
            <article
              key={entry.id}
              className={`song-row${entry.id === store.previewItemId ? " on" : ""}${entry.id === store.editingItemId ? " editing" : ""}`}
              onClick={() => store.selectItem(entry.id)}
              onDoubleClick={() => store.openScheduleItem(entry.id)}
              title="Double-click to edit"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => { event.stopPropagation(); acceptDrop(event, entry.id); }}
            >
              <Hinted text="Drag to change this item’s place in the schedule.">
                <button type="button" className="grip" draggable onDragStart={(event) => dragSchedule(event, entry.id)} aria-label="Reorder">⋮⋮</button>
              </Hinted>
              <div className="song-copy">
                <strong>{entry.label}</strong>
                {gone && <small className="missing">{gone}</small>}
                <input
                  className="notes"
                  value={entry.notes}
                  placeholder="notes"
                  onChange={(event) => store.setNotes(entry.id, event.target.value)}
                  onClick={(event) => event.stopPropagation()}
                  onDoubleClick={(event) => event.stopPropagation()}
                />
              </div>
              <Hinted text="Removes this item from the schedule. The song or file stays in the library.">
                <button type="button" className="ghost" onClick={(event) => { event.stopPropagation(); store.removeItem(entry.id); }} aria-label="Remove">×</button>
              </Hinted>
            </article>
            );
          })}
          {!store.service?.items.length && <p className="empty">Drop a song, scripture, or media item here.</p>}
        </div>
      </section>

      <section className="panel preview-col">
        <header className="panel-head">
          <div>
            <span className="eyebrow">Preview</span>
            <h2>{item?.label || "Nothing selected"}</h2>
          </div>
          <span className="count">{previewPages.length ? `${previewIndex + 1} / ${previewPages.length}` : "—"}</span>
        </header>
        <div className="thumb-row">
          {previewPages.map((page, index) => {
            const thumb: OutputState = { ...previewState, pageIndex: index, timer: { ...previewState.timer, visible: false } };
            return (
              <button type="button" key={`${page.title}-${index}`} className={index === previewIndex ? "thumb on" : "thumb"} onClick={() => store.setPreviewPage(index)}>
                <Stage state={thumb} />
              </button>
            );
          })}
        </div>
        <div className="monitor">
          <Stage state={previewState} />
          <footer>
            <Hinted text="Sends this preview to the projector.">
              <button type="button" className="btn primary" disabled={!item} onClick={() => store.goLive()}>Live</button>
            </Hinted>
            <span>Preview output</span>
            <div className="pager">
              <Hinted text="Previous preview slide.">
                <button type="button" onClick={() => store.setPreviewPage(Math.max(0, previewIndex - 1))} aria-label="Previous preview">‹</button>
              </Hinted>
              <Hinted text="Next preview slide.">
                <button type="button" onClick={() => store.setPreviewPage(Math.min(previewPages.length - 1, previewIndex + 1))} aria-label="Next preview">›</button>
              </Hinted>
            </div>
          </footer>
        </div>
      </section>

      <div className="splitter v" role="separator" aria-orientation="vertical" aria-label="Resize live column" title="Drag to resize" onPointerDown={resizeLive} />

      <section className="panel live-col" style={{ "--live-monitor-h": `${monitorHeight}px` } as CSSProperties}>
        <header className="panel-head">
          <div>
            <span className="eyebrow">Live</span>
            <h2>{store.live.label}</h2>
          </div>
          <span className={store.onAir ? "live-dot on-air" : "live-dot"}>Live</span>
        </header>
        <div className="live-list">
          {store.live.pages.map((page, index) => (
            <button type="button" key={`${page.title}-${index}`} className={index === store.live.pageIndex ? "live-row on" : "live-row"} onClick={() => store.jumpLive(index)}>
              <b>{page.title || `Slide ${index + 1}`}</b>
              <span>{page.lines.slice(0, 2).join(" / ")}</span>
            </button>
          ))}
          {!store.live.pages.length && <p className="empty">Press Live to send the preview to the screen.</p>}
        </div>
        <div className="splitter h live-split" role="separator" aria-orientation="horizontal" aria-label="Resize live preview" title="Drag to resize the live preview" onPointerDown={resizeMonitor} />
        <div className="monitor">
          <Stage state={store.live} transport />
          {liveVideo && (
            <div className="video-controls">
              <Hinted text="Plays the video on the live screen.">
                <button type="button" className={video.playing ? "btn on" : "btn"} onClick={() => store.setVideo({ playing: true })}>Play</button>
              </Hinted>
              <Hinted text="Pauses the video on the live screen.">
                <button type="button" className={video.playing ? "btn" : "btn on"} onClick={() => store.setVideo({ playing: false })}>Pause</button>
              </Hinted>
              <Hinted text="Keeps this video playing continuously.">
                <button type="button" className={video.loop ? "btn on" : "btn"} onClick={() => store.setVideo({ loop: !video.loop })}>Loop</button>
              </Hinted>
              <Hinted text="Mutes the video on the projector.">
                <button type="button" className={video.muted ? "btn on" : "btn"} onClick={() => store.setVideo({ muted: !video.muted })}>Mute</button>
              </Hinted>
              <label className="video-volume">Volume
                <input
                  type="range"
                  min={0}
                  max={100}
                  aria-label="Adjust video volume"
                  value={Math.round(video.volume * 100)}
                  disabled={video.muted}
                  onChange={(event) => store.setVideo({ volume: Number(event.target.value) / 100, muted: false })}
                />
              </label>
            </div>
          )}
          <footer>
            <span>Live output{store.live.black ? " · Black" : store.live.clear ? " · Clear" : store.live.logo ? " · Logo" : ""}</span>
            <div className="pager">
              <Hinted text="Previous live slide. Arrow keys stay inside the current song.">
                <button type="button" onClick={() => store.livePrev()} aria-label="Previous live">‹</button>
              </Hinted>
              <Hinted text="Next live slide. These buttons also walk to the next schedule item.">
                <button type="button" onClick={() => store.liveNext()} aria-label="Next live">›</button>
              </Hinted>
            </div>
          </footer>
        </div>
      </section>
    </div>
  );
}
