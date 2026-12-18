import { buildLive, songPages, presentationPages } from "./slides";
import type { Presentation, Service, Settings, Song, Theme } from "./types";

export const themeWorship: Theme = {
  id: "theme-worship",
  name: "Night",
  background: "#070b14",
  fontFamily: "Segoe UI",
  titleSize: 72,
  bodySize: 64,
  textColor: "#f7f4ea",
  align: "center",
  vertical: 50,
  shadow: true,
  lowerBg: "rgba(6, 10, 18, 0.78)",
  lowerText: "#f7f4ea",
};

export const themeLight: Theme = {
  id: "theme-light",
  name: "Light lyric",
  background: "#f6f3ee",
  fontFamily: "Georgia",
  titleSize: 68,
  bodySize: 54,
  textColor: "#1c1915",
  align: "center",
  vertical: 50,
  shadow: false,
  lowerBg: "#1c1915",
  lowerText: "#f6f3ee",
};

export const themeScripture: Theme = {
  id: "theme-scripture",
  name: "Scripture",
  background: "#0e1c18",
  fontFamily: "Georgia",
  titleSize: 48,
  bodySize: 40,
  textColor: "#f3efe2",
  align: "center",
  vertical: 50,
  shadow: true,
  lowerBg: "rgba(0, 0, 0, 0.62)",
  lowerText: "#f3efe2",
};

export function defaultThemes(): Theme[] {
  return [structuredClone(themeWorship), structuredClone(themeLight), structuredClone(themeScripture)];
}

export const amazingGrace: Song = {
  id: "song-amazing",
  title: "Amazing Grace",
  author: "John Newton",
  sections: [
    {
      id: "ag-v1",
      tag: "Verse 1",
      lines: ["Amazing grace how sweet the sound", "That saved a wretch like me", "I once was lost, but now am found", "Was blind, but now I see"],
    },
    {
      id: "ag-v2",
      tag: "Verse 2",
      lines: ["'Twas grace that taught my heart to fear", "And grace my fears relieved", "How precious did that grace appear", "The hour I first believed"],
    },
    {
      id: "ag-v3",
      tag: "Verse 3",
      lines: ["Through many dangers, toils, and snares", "I have already come", "'Tis grace hath brought me safe thus far", "And grace will lead me home"],
    },
    {
      id: "ag-v4",
      tag: "Verse 4",
      lines: ["When we've been there ten thousand years", "Bright shining as the sun", "We've no less days to sing God's praise", "Than when we'd first begun"],
    },
  ],
};

export const jesusPaid: Song = {
  id: "song-paid",
  title: "Jesus Paid It All",
  author: "Elvina M. Hall",
  sections: [
    {
      id: "jp-v1",
      tag: "Verse 1",
      lines: ["I hear the Savior say", "Thy strength indeed is small", "Child of weakness, watch and pray", "Find in Me thine all in all"],
    },
    {
      id: "jp-c",
      tag: "Chorus",
      lines: ["Jesus paid it all", "All to Him I owe", "Sin had left a crimson stain", "He washed it white as snow"],
    },
    {
      id: "jp-v2",
      tag: "Verse 2",
      lines: ["Lord, now indeed I find", "Thy power and Thine alone", "Can change the leper's spots", "And melt the heart of stone"],
    },
    {
      id: "jp-v3",
      tag: "Verse 3",
      lines: ["And when before the throne", "I stand in Him complete", "Jesus died my soul to save", "My lips shall still repeat"],
    },
  ],
};

export function defaultSongs(): Song[] {
  return [structuredClone(amazingGrace), structuredClone(jesusPaid)];
}

export const welcomePresentation: Presentation = {
  id: "pres-welcome",
  title: "Welcome",
  slides: [
    { id: "pres-welcome-1", title: "Welcome", body: "We are glad you are here\nSunday gathering" },
    { id: "pres-welcome-2", title: "This morning", body: "Songs\nScripture\nA short word" },
  ],
};

export function defaultPresentations(): Presentation[] {
  return [structuredClone(welcomePresentation)];
}

export function defaultService(): Service {
  const grace = amazingGrace;
  const paid = jesusPaid;
  const welcome = welcomePresentation;
  return {
    id: "service-sample",
    name: "Sunday sample",
    themeId: themeWorship.id,
    items: [
      {
        id: "item-amazing",
        type: "song",
        label: grace.title,
        notes: "Opening hymn",
        songId: grace.id,
        pages: songPages(grace),
      },
      {
        id: "item-paid",
        type: "song",
        label: paid.title,
        notes: "Response",
        songId: paid.id,
        pages: songPages(paid),
      },
      {
        id: "item-john",
        type: "scripture",
        label: "John 3:16-17",
        notes: "Gospel reading",
        themeId: themeScripture.id,
        pages: [
          {
            id: "item-john:v0",
            kind: "bible",
            title: "John 3:16-17",
            reference: "KJV",
            lines: [
              "16  For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.",
              "17  For God sent not his Son into the world to condemn the world; but that the world through him might be saved.",
            ],
          },
        ],
      },
      {
        id: "item-welcome",
        type: "presentation",
        label: welcome.title,
        notes: "Announcements",
        themeId: themeLight.id,
        presentationId: welcome.id,
        pages: presentationPages(welcome, []),
      },
    ],
  };
}

export function defaultSettings(service: Service): Settings {
  const themes = defaultThemes();
  const item = service.items[0];
  const theme = themes[0];
  return {
    themeMode: "dark",
    displayId: null,
    activeServiceId: service.id,
    previewItemId: item?.id ?? null,
    previewPage: 0,
    transition: "fade",
    transitionMs: 600,
    live: buildLive({ item: null, pageIndex: 0, theme, media: [], transition: "fade", transitionMs: 600 }),
  };
}
