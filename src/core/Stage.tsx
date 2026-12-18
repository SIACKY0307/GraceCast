import { useEffect, useLayoutEffect, useRef, useState, type AnimationEvent, type CSSProperties } from "react";
import { formatClock, timerRemaining } from "./slides";
import type { OutputSlide, OutputState, OutputTheme, TransitionStyle } from "./types";

function useScale() {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.2);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const next = Math.min(el.clientWidth / 1920, el.clientHeight / 1080);
      setScale(Number.isFinite(next) && next > 0 ? next : 0.2);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, scale };
}

function useNow(running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [running]);
  return now;
}

function useSlideMotion(slideKey: string, style: TransitionStyle, enabled: boolean) {
  const seen = useRef<string | null>(null);
  const [motion, setMotion] = useState("");
  useEffect(() => {
    if (!enabled) {
      setMotion("");
      return;
    }
    if (seen.current === null && slideKey === "clear") {
      seen.current = slideKey;
      return;
    }
    if (seen.current === slideKey) return;
    if (style === "pan-up" || style === "pan-down" || style === "wipe" || style === "wipe-vertical" || style === "circle") {
      seen.current = slideKey;
      setMotion(style);
      return;
    }
    if (style === "none") {
      seen.current = slideKey;
      setMotion("");
      return;
    }
    setMotion("");
    const id = window.setTimeout(() => {
      seen.current = slideKey;
      setMotion(style);
    }, 0);
    return () => window.clearTimeout(id);
  }, [slideKey, style, enabled]);
  return motion;
}

function Clip({
  src,
  className,
  transport,
  playing,
  loop,
  volume,
  muted,
  audible,
  backdrop,
}: {
  src: string;
  className: string;
  transport: boolean;
  playing: boolean;
  loop: boolean;
  volume: number;
  muted: boolean;
  audible: boolean;
  backdrop?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const hear = audible && !muted && volume > 0;
  const shouldLoop = backdrop ? true : loop || !transport;
  const shouldPlay = backdrop ? (transport ? playing : true) : playing;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.loop = shouldLoop;
    if (!transport) return;
    el.muted = !hear;
    el.volume = hear ? Math.min(1, Math.max(0, volume)) : 0;
    if (shouldPlay) {
      if (!backdrop && el.ended) el.currentTime = 0;
      void el.play().catch(() => undefined);
    } else {
      el.pause();
    }
  }, [transport, shouldPlay, shouldLoop, volume, muted, hear, audible, src, backdrop]);
  return (
    <video
      ref={ref}
      className={className}
      src={src}
      autoPlay={shouldPlay || !transport}
      muted={!transport || !hear}
      loop={shouldLoop}
      playsInline
    />
  );
}

function Backdrop({
  theme,
  transport,
  playing,
  loop,
  volume,
  muted,
  audible,
}: {
  theme: OutputTheme;
  transport: boolean;
  playing: boolean;
  loop: boolean;
  volume: number;
  muted: boolean;
  audible: boolean;
}) {
  if (theme.backgroundUrl && theme.backgroundKind === "video") {
    return (
      <Clip
        key={theme.backgroundUrl}
        className="media cover"
        src={theme.backgroundUrl}
        transport={transport}
        playing={playing}
        loop={loop}
        volume={volume}
        muted={muted}
        audible={audible}
        backdrop
      />
    );
  }
  if (theme.backgroundUrl) return <img key={theme.backgroundUrl} className="media cover" src={theme.backgroundUrl} alt="" />;
  return null;
}

function SlideBody({
  theme,
  slide,
  transport,
  playing,
  loop,
  volume,
  muted,
  audible,
}: {
  theme: OutputTheme;
  slide: OutputSlide | null;
  transport: boolean;
  playing: boolean;
  loop: boolean;
  volume: number;
  muted: boolean;
  audible: boolean;
}) {
  if (!slide) return null;
  const fullBleed = slide.kind === "image" || slide.kind === "video";
  const showText = !fullBleed && (slide.title || slide.lines.some(Boolean) || slide.reference);
  return (
    <>
      {slide.mediaUrl && slide.mediaKind === "video" && (
        <Clip
          key={slide.mediaUrl}
          className={fullBleed ? "media contain" : "media cover dim"}
          src={slide.mediaUrl}
          transport={transport}
          playing={playing}
          loop={loop}
          volume={volume}
          muted={muted}
          audible={audible && fullBleed}
        />
      )}
      {slide.mediaUrl && slide.mediaKind !== "video" && (
        <img className={fullBleed ? "media contain" : "media cover dim"} src={slide.mediaUrl} alt="" />
      )}
      {showText && (() => {
        const vertical = Math.min(100, Math.max(0, theme.vertical ?? 50));
        const textStyle = {
          textAlign: theme.align,
          color: theme.textColor,
          fontFamily: theme.fontFamily,
          textShadow: theme.shadow ? "0 8px 28px rgba(0,0,0,.55)" : undefined,
        } as const;
        return (
          <div className="copy" style={textStyle}>
            <div className="copy-pad" style={{ flexGrow: vertical, flexShrink: 0, flexBasis: 0, minHeight: 0 }} aria-hidden />
            <div className="copy-body" style={{ flex: "0 0 auto" }}>
              {slide.title && slide.kind !== "lyrics" && (
                <div className={slide.kind === "text" ? "title" : "kicker"} style={{ fontSize: slide.kind === "text" ? theme.titleSize : Math.round(theme.titleSize * 0.42) }}>
                  {slide.title}
                </div>
              )}
              {slide.lines.map((line, index) => (
                <div key={`${line}-${index}`} style={{ fontSize: slide.accent === "title" ? theme.titleSize : theme.bodySize, color: slide.kind === "lyrics" && slide.accent === "title" ? "#ffe14a" : undefined }}>{line}</div>
              ))}
              {slide.reference && <div className="cite">{slide.reference}</div>}
            </div>
            <div className="copy-pad" style={{ flexGrow: 100 - vertical, flexShrink: 0, flexBasis: 0, minHeight: 0 }} aria-hidden />
          </div>
        );
      })()}
    </>
  );
}

function isTextSlide(slide: OutputSlide | null) {
  return Boolean(slide && slide.kind !== "image" && slide.kind !== "video" && slide.kind !== "blank");
}

function LyricLines({ theme, slide }: { theme: OutputTheme; slide: OutputSlide | null }) {
  if (!slide) return null;
  return (
    <>
      {slide.title && slide.kind !== "lyrics" && (
        <div className={slide.kind === "text" ? "title" : "kicker"} style={{ fontSize: slide.kind === "text" ? theme.titleSize : Math.round(theme.titleSize * 0.42) }}>
          {slide.title}
        </div>
      )}
      {slide.lines.map((line, index) => (
        <div key={`${line}-${index}`} style={{ fontSize: slide.accent === "title" ? theme.titleSize : theme.bodySize, color: slide.kind === "lyrics" && slide.accent === "title" ? "#ffe14a" : undefined }}>{line}</div>
      ))}
      {slide.reference && <div className="cite">{slide.reference}</div>}
    </>
  );
}

function LyricPan({ theme, current, previous, pan, ms }: {
  theme: OutputTheme;
  current: OutputSlide | null;
  previous: OutputSlide | null;
  pan: "pan-up" | "pan-down";
  ms: string;
}) {
  const outRef = useRef<HTMLDivElement>(null);
  const inRef = useRef<HTMLDivElement>(null);
  const [motion, setMotion] = useState({ from: "0px", to: "0px", clip: 0 });
  useLayoutEffect(() => {
    const outH = outRef.current?.offsetHeight ?? 0;
    const inH = inRef.current?.offsetHeight ?? 0;
    const clip = pan === "pan-up" ? outH || inH : inH || outH;
    setMotion(pan === "pan-up"
      ? { from: "0px", to: `${-outH}px`, clip }
      : { from: `${-inH}px`, to: "0px", clip });
  }, [pan, current, previous]);
  const vertical = Math.min(100, Math.max(0, theme.vertical ?? 50));
  const textStyle: CSSProperties = {
    textAlign: theme.align,
    color: theme.textColor,
    fontFamily: theme.fontFamily,
    textShadow: theme.shadow ? "0 8px 28px rgba(0,0,0,.55)" : undefined,
  };
  const down = pan === "pan-down";
  const trackStyle = { "--pan-from": motion.from, "--pan-to": motion.to, "--slide-ms": ms } as CSSProperties;
  return (
    <div className="copy" style={textStyle}>
      <div className="copy-pad" style={{ flexGrow: vertical, flexShrink: 0, flexBasis: 0, minHeight: 0 }} aria-hidden />
      <div className="lyric-clip" style={{ height: motion.clip || undefined }}>
        <div className={motion.clip ? "lyric-track" : "lyric-track idle"} style={trackStyle}>
          {down && <div className="copy-body" ref={inRef}><LyricLines theme={theme} slide={current} /></div>}
          <div className="copy-body" ref={outRef}><LyricLines theme={theme} slide={previous} /></div>
          {!down && <div className="copy-body" ref={inRef}><LyricLines theme={theme} slide={current} /></div>}
        </div>
      </div>
      <div className="copy-pad" style={{ flexGrow: 100 - vertical, flexShrink: 0, flexBasis: 0, minHeight: 0 }} aria-hidden />
    </div>
  );
}

type HeldFrame = {
  key: string;
  kind: "live" | "black" | "logo";
  slide: OutputSlide | null;
  logoUrl?: string;
};

function coverPlate(theme: OutputTheme, black: boolean): CSSProperties {
  if (black) return { backgroundColor: "#000" };
  const plate: CSSProperties = { backgroundColor: theme.background };
  if (theme.backgroundUrl && theme.backgroundKind !== "video") {
    plate.backgroundImage = `url("${theme.backgroundUrl.replace(/"/g, "%22")}")`;
    plate.backgroundSize = "cover";
    plate.backgroundPosition = "center";
  }
  return plate;
}

function RevealPlate({ plate }: { plate?: CSSProperties }) {
  if (!plate) return null;
  return <div className="reveal-plate" style={plate} aria-hidden />;
}

function HeldLayer({ frame, className, theme, clip, ms, plate }: {
  frame: HeldFrame;
  className: string;
  theme: OutputTheme;
  clip: { transport: boolean; playing: boolean; loop: boolean; volume: number; muted: boolean; audible: boolean };
  ms: string;
  plate?: CSSProperties;
}) {
  if (frame.kind === "live") {
    return (
      <div className={className} style={{ ["--slide-ms" as string]: ms, ...plate }}>
        <RevealPlate plate={plate} />
        {plate && theme.backgroundUrl && <div className="scrim" />}
        <SlideBody theme={theme} slide={frame.slide} {...clip} />
      </div>
    );
  }
  return (
    <div className={className} style={{ ["--slide-ms" as string]: ms, background: "#000" }}>
      {frame.kind === "logo" && frame.logoUrl && <img className="media contain" src={frame.logoUrl} alt="" />}
    </div>
  );
}

export function Stage({ state, audience = false, transport = false }: { state: OutputState; audience?: boolean; transport?: boolean }) {
  const { ref, scale } = useScale();
  const now = useNow(state.timer.running);
  const page = state.pages[state.pageIndex] ?? null;
  const theme = state.theme;
  const video = state.video ?? { playing: true, loop: true, volume: 1, muted: false };
  const clip = {
    transport,
    playing: video.playing,
    loop: video.loop,
    volume: video.volume,
    muted: video.muted ?? false,
    audible: audience,
  };
  const view = state.black ? "black" : state.logo ? "logo" : state.clear || !state.liveItemId ? "clear" : `live:${state.liveItemId}:${state.pageIndex}`;
  const style = state.transition || "none";
  const prevView = useRef(view);
  const fromView = prevView.current;
  const cut = fromView !== view && (!view.startsWith("live") || !fromView.startsWith("live"));
  const motion = useSlideMotion(view, cut ? "none" : style, transport);
  const ms = `${state.transitionMs || 600}ms`;
  const pan = style === "pan-up" || style === "pan-down" ? style : null;
  const reveal = style === "wipe" || style === "wipe-vertical" || style === "circle";
  const nextHeld: HeldFrame | null = view === "black" || view === "logo" || view.startsWith("live")
    ? { key: view, kind: view === "black" ? "black" : view === "logo" ? "logo" : "live", slide: page, logoUrl: state.logoUrl }
    : null;
  const heldRef = useRef<HeldFrame | null>(null);
  const nextHeldRef = useRef(nextHeld);
  nextHeldRef.current = nextHeld;
  const [leaving, setLeaving] = useState<HeldFrame | null>(null);
  useLayoutEffect(() => {
    if (prevView.current === view) return;
    const previous = heldRef.current;
    const slideChange = view.startsWith("live") && prevView.current.startsWith("live");
    if (slideChange && transport && (pan || reveal) && previous && previous.key !== view) setLeaving(previous);
    else setLeaving(null);
  }, [view, transport, pan, reveal]);
  useEffect(() => {
    prevView.current = view;
    heldRef.current = nextHeldRef.current;
  }, [view]);
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setLeaving(null), (state.transitionMs || 600) + (reveal ? 80 : 0));
    return () => window.clearTimeout(timer);
  }, [leaving, state.transitionMs, reveal]);
  const showProgram = view.startsWith("live") || view === "black" || view === "logo";
  const showLiveLayer = view.startsWith("live");
  const motionClass = motion && motion !== "pan-up" && motion !== "pan-down" ? `slide-layer anim-${motion}` : "slide-layer";
  const textSlide = view.startsWith("live") && isTextSlide(page);
  const enterClass = cut
    ? "slide-layer"
    : pan
      ? (leaving && !textSlide ? `slide-layer anim-${pan}` : "slide-layer")
      : reveal
        ? (leaving ? `slide-layer anim-${style}` : "slide-layer")
        : motionClass;
  const onRevealEnd = (event: AnimationEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    const name = event.animationName;
    if (name !== "rise-wipe" && name !== "rise-wipe-vertical" && name !== "rise-circle") return;
    setLeaving(null);
  };
  const exitClass = pan === "pan-down" ? "slide-layer pan-out-down" : pan === "pan-up" ? "slide-layer pan-out-up" : "slide-layer";
  const lyricPan = Boolean(pan && leaving?.kind === "live" && view.startsWith("live") && isTextSlide(leaving.slide) && isTextSlide(page));
  const plate = reveal && leaving ? coverPlate(theme, view === "black" || view === "logo") : undefined;
  return (
    <div className="frame" ref={ref}>
      <div className="pixel" style={{ transform: `scale(${scale})` }}>
        <div className="slide-root" style={{ background: view === "black" || view === "logo" ? "#000" : theme.background, fontFamily: theme.fontFamily }}>
          {showProgram && <Backdrop theme={theme} {...clip} />}
          {showProgram && (theme.backgroundUrl || page?.mediaUrl) && <div className="scrim" />}
          {lyricPan && pan && (
            <div className="slide-layer">
              <LyricPan theme={theme} current={page} previous={leaving?.slide ?? null} pan={pan} ms={ms} />
            </div>
          )}
          {!lyricPan && leaving && <HeldLayer frame={leaving} className={exitClass} theme={theme} clip={clip} ms={ms} plate={reveal && leaving.kind === "live" ? coverPlate(theme, false) : undefined} />}
          {!lyricPan && showLiveLayer && (
            <div key={view} className={view.startsWith("live") ? enterClass : "slide-layer"} style={{ ["--slide-ms" as string]: ms, ...plate }} onAnimationEnd={reveal ? onRevealEnd : undefined}>
              <RevealPlate plate={plate} />
              {plate && theme.backgroundUrl && view.startsWith("live") && <div className="scrim" />}
              <SlideBody theme={theme} slide={page} {...clip} />
            </div>
          )}
          {(view === "black" || view === "logo") && (
            <div key={view} className={enterClass} style={{ ["--slide-ms" as string]: ms, background: "#000" }} onAnimationEnd={reveal ? onRevealEnd : undefined}>
              <RevealPlate plate={plate} />
              {view === "logo" && state.logoUrl && <img className="media contain" src={state.logoUrl} alt="" />}
            </div>
          )}
          {!state.black && !state.logo && state.alert.visible && (state.alert.title || state.alert.subtitle) && (
            <div className="lower" style={{ background: theme.lowerBg, color: theme.lowerText }}>
              {state.alert.title && <strong>{state.alert.title}</strong>}
              {state.alert.subtitle && <span>{state.alert.subtitle}</span>}
            </div>
          )}
          {!state.black && !state.logo && state.timer.visible && (
            <div className="timer-chip">
              <small>{state.timer.label || "Timer"}</small>
              <b>{formatClock(timerRemaining(state.timer, now))}</b>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}