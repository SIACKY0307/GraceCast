import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

const KEY = "sanctuary:hints";

type HintsContextValue = {
  shown: boolean;
  askHide: () => void;
  show: () => void;
};

const HintsContext = createContext<HintsContextValue>({
  shown: true,
  askHide: () => {},
  show: () => {},
});

export function HintsProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(() => localStorage.getItem(KEY) !== "off");
  const [confirmOpen, setConfirmOpen] = useState(false);
  useEffect(() => {
    localStorage.setItem(KEY, shown ? "on" : "off");
  }, [shown]);
  const askHide = () => setConfirmOpen(true);
  const show = () => setShown(true);
  const confirmHide = () => {
    setShown(false);
    setConfirmOpen(false);
  };
  return (
    <HintsContext.Provider value={{ shown, askHide, show }}>
      {children}
      {confirmOpen && (
        <div className="notice-backdrop" role="presentation" onMouseDown={() => setConfirmOpen(false)}>
          <div className="notice" role="dialog" aria-modal="true" aria-labelledby="hide-hints-title" onMouseDown={(event) => event.stopPropagation()}>
            <strong id="hide-hints-title">Hide these hints?</strong>
            <p>The question marks next to the buttons will be hidden. You can turn them back on anytime with Show hints.</p>
            <div className="row-tools">
              <button type="button" className="btn primary" onClick={confirmHide}>Hide hints</button>
              <button type="button" className="btn" onClick={() => setConfirmOpen(false)}>Keep them</button>
            </div>
          </div>
        </div>
      )}
    </HintsContext.Provider>
  );
}

export function useHints() {
  return useContext(HintsContext);
}

export function HintsToggle() {
  const { shown, askHide, show } = useHints();
  if (!shown) {
    return <button type="button" className="btn" onClick={show}>Show hints</button>;
  }
  return (
    <Hinted text="Hides every question mark. You can show them again from this button.">
      <button type="button" className="btn" onClick={askHide}>Hide hints</button>
    </Hinted>
  );
}

export function Hint({ text }: { text: string }) {
  const { shown } = useHints();
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState({ top: 0, left: 0, flip: false });
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (buttonRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  if (!shown) return null;
  const toggle = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      const flip = rect.left > window.innerWidth - 280;
      setPlace({ top: rect.bottom + 6, left: flip ? rect.right : rect.left, flip });
    }
    setOpen((current) => !current);
  };
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="hint-mark"
        aria-expanded={open}
        aria-label="What this button does"
        onClick={(event) => { event.stopPropagation(); toggle(); }}
      >?</button>
      {open && (
        <span className={place.flip ? "hint-bubble flip" : "hint-bubble"} role="tooltip" style={{ top: place.top, left: place.left }}>{text}</span>
      )}
    </>
  );
}

export function Hinted({ text, children }: { text: string; children: ReactNode }) {
  return <span className="hinted">{children}<Hint text={text} /></span>;
}
