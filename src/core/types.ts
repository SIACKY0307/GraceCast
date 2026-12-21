export type ThemeMode = "dark" | "light";

export type SlideKind = "lyrics" | "bible" | "text" | "image" | "video" | "blank";

export type SlidePage = {
  id: string;
  kind: SlideKind;
  lines: string[];
  title?: string;
  reference?: string;
  mediaId?: string;
  accent?: "title";
  backgroundMediaId?: string;
  background?: string;
};

export type SongSection = {
  id: string;
  tag: string;
  lines: string[];
};

export type Song = {
  id: string;
  title: string;
  author: string;
  sections: SongSection[];
};

export type PresentationSlide = {
  id: string;
  title: string;
  body: string;
  mediaId?: string;
};

export type Presentation = {
  id: string;
  title: string;
  slides: PresentationSlide[];
};

export type MediaKind = "image" | "video";

export type MediaItem = {
  id: string;
  name: string;
  kind: MediaKind;
  filename: string;
};

export type Theme = {
  id: string;
  name: string;
  background: string;
  backgroundMediaId?: string;
  fontFamily: string;
  titleSize: number;
  bodySize: number;
  textColor: string;
  align: "left" | "center" | "right";
  vertical: number;
  shadow: boolean;
  lowerBg: string;
  lowerText: string;
};

export type ItemType = "song" | "scripture" | "media" | "presentation" | "text";

export type ServiceItem = {
  id: string;
  type: ItemType;
  label: string;
  notes: string;
  themeId?: string;
  songId?: string;
  mediaId?: string;
  presentationId?: string;
  pages: SlidePage[];
};

export type Service = {
  id: string;
  name: string;
  themeId: string;
  items: ServiceItem[];
};

export type AlertState = {
  visible: boolean;
  title: string;
  subtitle: string;
};

export type TimerMode = "countdown" | "countup";

export type TimerState = {
  mode: TimerMode;
  running: boolean;
  durationMs: number;
  baseMs: number;
  runningSince: number | null;
  visible: boolean;
  label: string;
};

export type OutputSlide = {
  kind: SlideKind;
  lines: string[];
  title?: string;
  reference?: string;
  mediaUrl?: string;
  mediaKind?: MediaKind;
  accent?: "title";
  backgroundMediaId?: string;
  background?: string;
};

export type OutputTheme = {
  background: string;
  backgroundUrl?: string;
  backgroundKind?: MediaKind;
  fontFamily: string;
  titleSize: number;
  bodySize: number;
  textColor: string;
  align: "left" | "center" | "right";
  vertical: number;
  shadow: boolean;
  lowerBg: string;
  lowerText: string;
};

export type VideoTransport = {
  playing: boolean;
  loop: boolean;
  volume: number;
  muted: boolean;
};

export type OutputState = {
  themeId: string;
  liveItemId: string | null;
  label: string;
  theme: OutputTheme;
  pages: OutputSlide[];
  pageIndex: number;
  black: boolean;
  clear: boolean;
  logo: boolean;
  logoUrl?: string;
  video: VideoTransport;
  transition: TransitionStyle;
  transitionMs: number;
  alert: AlertState;
  timer: TimerState;
};

export type DisplayInfo = {
  id: number;
  label: string;
  width: number;
  height: number;
  primary: boolean;
};

export type TransitionStyle = "none" | "fade" | "dissolve" | "slide" | "slide-up" | "slide-down" | "pan-up" | "pan-down" | "push" | "zoom" | "wipe" | "wipe-vertical" | "circle";

export type LibraryTab = "songs" | "scriptures" | "media" | "presentations" | "themes" | "animations";

export type Settings = {
  themeMode: ThemeMode;
  displayId: number | null;
  logoMediaId?: string;
  songBackgroundMediaId?: string;
  scriptureBackgroundMediaId?: string;
  transition: TransitionStyle;
  transitionMs: number;
  songTransition?: TransitionStyle;
  songTransitionMs?: number;
  scriptureTransition?: TransitionStyle;
  scriptureTransitionMs?: number;
  activeServiceId: string;
  previewItemId: string | null;
  previewPage: number;
  live: OutputState | null;
};
