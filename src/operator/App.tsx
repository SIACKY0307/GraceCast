import { useEffect, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { formatClock, timerRemaining } from "../core/slides";
import { Columns } from "./Columns";
import { FeedbackButton } from "./Feedback";
import { Hinted, HintsToggle } from "./hints";
import { Library } from "./Library";
import { useSanctuary } from "./store";

const LIBRARY_KEY = "sanctuary-library-h";
const APP_LOGO = "./gracecast-logo.png";

function clampLibrary(height: number) {
  const max = Math.max(180, window.innerHeight - 260);
  return Math.min(max, Math.max(180, Math.round(height)));
}

function initialLibraryHeight() {
  const saved = Number(localStorage.getItem(LIBRARY_KEY));
  if (Number.isFinite(saved) && saved > 0) return clampLibrary(saved);
  return clampLibrary(window.innerHeight * 0.34);
}

export function App() {
  const store = useSanctuary();
  const [maximized, setMaximized] = useState(false);
  const [popover, setPopover] = useState<"alert" | "timer" | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [libraryHeight, setLibraryHeight] = useState(initialLibraryHeight);
  const covered = store.live.logo || store.live.black || (store.live.clear && Boolean(store.live.liveItemId));
  const pressGoLive = () => {
    if (store.live.logo) store.toggleLogo();
    else if (store.live.black) store.toggleBlack();
    else if (store.live.clear && store.live.liveItemId) store.toggleClear();
    else if (store.onAir) {
      store.exitLive();
      return;
    } else {
      store.goLive();
      return;
    }
    void window.sanctuary?.openOutput();
  };

  useEffect(() => window.sanctuary?.onMaximized(setMaximized), []);
  useEffect(() => {
    localStorage.setItem(LIBRARY_KEY, String(libraryHeight));
  }, [libraryHeight]);
  useEffect(() => {
    const onResize = () => setLibraryHeight((height) => clampLibrary(height));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      if (event.key === "Escape" && document.querySelector(".hint-bubble")) return;
      if (event.key === "Escape" && document.querySelector(".notice-backdrop")) return;
      if (event.key === "Escape") {
        if (popover) setPopover(null);
        else if (store.live.alert.visible) store.setAlert({ visible: false });
        else store.toggleBlack();
        event.preventDefault();
      } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.stopPropagation();
        store.jumpLive(store.live.pageIndex + 1);
        event.preventDefault();
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.stopPropagation();
        store.jumpLive(store.live.pageIndex - 1);
        event.preventDefault();
      } else if (event.key === " ") {
        store.liveNext();
        event.preventDefault();
      } else if (event.key === "Enter") {
        pressGoLive();
        event.preventDefault();
      } else if (event.key.toLowerCase() === "b") {
        store.toggleBlack();
      } else if (event.key >= "1" && event.key <= "9") {
        const item = store.service?.items[Number(event.key) - 1];
        if (item) store.goLive(item.id, 0);
      }
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, [popover, store]);

  if (!store.ready) {
    return <div className="splash"><img className="splash-logo" src={APP_LOGO} alt="" /><b>GraceCast</b><span>Opening the service…</span></div>;
  }

  const clock = formatClock(timerRemaining(store.live.timer, now));

  const resizeLibrary = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startY = event.clientY;
    const startH = libraryHeight;
    document.body.classList.add("resizing-row");
    const move = (e: PointerEvent) => setLibraryHeight(clampLibrary(startH - (e.clientY - startY)));
    const up = () => {
      document.body.classList.remove("resizing-row");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div className="app" style={{ "--library-h": `${libraryHeight}px` } as CSSProperties}>
      <header className="titlebar" onDoubleClick={() => window.sanctuary?.toggleMaximize()}>
        <div className="brand"><img className="logo" src={APP_LOGO} alt="" /> GraceCast</div>
        <div className="title-actions">
          <HintsToggle />
          <FeedbackButton />
          <div className="win-btns">
            <button type="button" aria-label="Minimize" onClick={() => window.sanctuary?.minimize()}>–</button>
            <button type="button" aria-label={maximized ? "Restore" : "Maximize"} onClick={() => window.sanctuary?.toggleMaximize()}>{maximized ? "❐" : "□"}</button>
            <button type="button" className="close" aria-label="Close" onClick={() => window.sanctuary?.close()}>×</button>
          </div>
        </div>
      </header>

      <div className="toolbar">
        <Hinted text="Starts a new empty schedule.">
          <button type="button" className="btn" onClick={() => store.newService()}>New</button>
        </Hinted>
        <Hinted text="Opens a saved schedule. GraceCast files use .gc. Older .json schedules still open.">
          <button type="button" className="btn" onClick={() => void store.openService()}>Open</button>
        </Hinted>
        <Hinted text="Saves this schedule as a .gc file.">
          <button type="button" className="btn" onClick={() => void store.saveService()}>Save</button>
        </Hinted>
        <span className="sep" />
        <Hinted text={covered ? "Brings the live slide back." : store.onAir ? "Leaves live and hides the projector." : "Sends the preview to the projector."}>
          <button
            type="button"
            className={store.onAir || covered ? "btn on primary" : "btn primary"}
            onClick={pressGoLive}
          >Go Live</button>
        </Hinted>
        <Hinted text="Writes a message along the bottom of the live screen.">
          <button type="button" className={popover === "alert" || store.live.alert.visible ? "btn on" : "btn"} onClick={() => setPopover(popover === "alert" ? null : "alert")}>Alerts</button>
        </Hinted>
        <Hinted text="Shows a countdown or count-up clock on the live screen.">
          <button type="button" className={popover === "timer" || store.live.timer.visible ? "btn on" : "btn"} onClick={() => setPopover(popover === "timer" ? null : "timer")}>
            {store.live.timer.running || store.live.timer.visible ? clock : "Timer"}
          </button>
        </Hinted>
        <Hinted text={store.logoMediaId ? "Shows the logo on the live screen." : "Set a logo first: right-click an image in Media and choose Set as logo."}>
          <button
            type="button"
            className={store.live.logo ? "btn on" : "btn"}
            disabled={!store.logoMediaId}
            onClick={() => store.toggleLogo()}
          >Logo</button>
        </Hinted>
        <Hinted text="Blacks out the live screen. Press again to bring the slide back.">
          <button type="button" className={store.live.black ? "btn on" : "btn"} onClick={() => store.toggleBlack()}>Black</button>
        </Hinted>
        <Hinted text="Clears the live screen. Press again to bring the slide back.">
          <button type="button" className={store.live.clear ? "btn on" : "btn"} onClick={() => store.toggleClear()}>Clear</button>
        </Hinted>
        <span className="spacer" />
        <Hinted text="Switches the operator window between light and dark.">
          <button type="button" className="btn icon" onClick={() => store.setMode(store.mode === "dark" ? "light" : "dark")} aria-label="Toggle light and dark mode">
            {store.mode === "dark" ? "Light" : "Dark"}
          </button>
        </Hinted>
        <Hinted text="Chooses which screen the projector window uses.">
          <select aria-label="Projector display" value={store.displayId ?? ""} onChange={(event) => store.setDisplay(Number(event.target.value))}>
            <option value="" disabled>Display</option>
            {store.displays.map((display) => (
              <option key={display.id} value={display.id}>{display.primary ? "Primary" : display.label} · {display.width}×{display.height}</option>
            ))}
            {!store.displays.length && <option value="">This screen</option>}
          </select>
        </Hinted>
        <Hinted text="Opens the projector window on the chosen screen.">
          <button type="button" className="btn" onClick={() => void window.sanctuary?.openOutput()}>Output</button>
        </Hinted>
      </div>

      {popover === "alert" && (
        <div className="popover">
          <strong>Alert</strong>
          <input placeholder="Primary line" value={store.live.alert.title} onChange={(event) => store.setAlert({ title: event.target.value })} />
          <input placeholder="Secondary line" value={store.live.alert.subtitle} onChange={(event) => store.setAlert({ subtitle: event.target.value })} />
          <div className="row-tools">
            <Hinted text="Puts this alert on the live screen.">
              <button type="button" className="btn primary" onClick={() => store.setAlert({ visible: true })}>Show</button>
            </Hinted>
            <Hinted text="Takes the alert off the live screen.">
              <button type="button" className="btn" onClick={() => store.setAlert({ visible: false })}>Hide</button>
            </Hinted>
          </div>
        </div>
      )}
      {popover === "timer" && (
        <div className="popover">
          <strong>Timer</strong>
          <div className="row-tools">
            <Hinted text="Counts down from the minutes you set.">
              <button type="button" className={store.live.timer.mode === "countdown" ? "btn on" : "btn"} onClick={() => store.setTimer({ mode: "countdown" })}>Countdown</button>
            </Hinted>
            <Hinted text="Counts up from zero.">
              <button type="button" className={store.live.timer.mode === "countup" ? "btn on" : "btn"} onClick={() => store.setTimer({ mode: "countup" })}>Count up</button>
            </Hinted>
          </div>
          <label className="inline">Minutes
            <input type="number" min={0} max={180} value={Math.round(store.live.timer.durationMs / 60000)} onChange={(event) => store.setTimer({ durationMs: Math.max(0, Number(event.target.value) || 0) * 60000 })} />
          </label>
          <div className="clock">{clock}</div>
          <div className="row-tools">
            <Hinted text="Starts the clock on the live screen.">
              <button type="button" className="btn primary" onClick={() => store.startTimer()}>Start</button>
            </Hinted>
            <Hinted text="Pauses the clock.">
              <button type="button" className="btn" onClick={() => store.pauseTimer()}>Pause</button>
            </Hinted>
            <Hinted text="Sets the clock back to the start.">
              <button type="button" className="btn" onClick={() => store.resetTimer()}>Reset</button>
            </Hinted>
            <Hinted text="Shows or hides the clock without resetting it.">
              <button type="button" className="btn" onClick={() => store.setTimer({ visible: !store.live.timer.visible })}>{store.live.timer.visible ? "Hide" : "Show"}</button>
            </Hinted>
          </div>
        </div>
      )}
      <Columns />
      <div className="splitter h" role="separator" aria-orientation="horizontal" aria-label="Resize library" title="Drag to resize" onPointerDown={resizeLibrary} />
      <Library />
    </div>
  );
}
