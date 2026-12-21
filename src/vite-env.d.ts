/// <reference types="vite/client" />

import type { DisplayInfo, MediaItem, OutputState, Service } from "./core/types";

type BibleBook = { abbrev: string; name: string; chapters: string[][] };

interface SanctuaryDesktop {
  minimize: () => void;
  toggleMaximize: () => void;
  close: () => void;
  onMaximized: (callback: (maximized: boolean) => void) => () => void;
  readStorage: (name: string) => Promise<unknown>;
  writeStorage: (name: string, data: unknown) => Promise<boolean>;
  importMedia: () => Promise<MediaItem | null>;
  deleteMedia: (filename: string) => Promise<boolean>;
  listDisplays: () => Promise<DisplayInfo[]>;
  setDisplay: (id: number) => Promise<boolean>;
  openOutput: () => Promise<boolean>;
  closeOutput: () => Promise<boolean>;
  setPresentation: (state: OutputState) => void;
  getPresentation: () => Promise<OutputState | null>;
  onPresentation: (callback: (state: OutputState) => void) => () => void;
  saveServiceFile: (service: Service) => Promise<string | null>;
  openServiceFile: () => Promise<Service | null>;
  loadBible: (version?: "kjv" | "asv") => Promise<BibleBook[]>;
  importBibleFile: () => Promise<{ name: string; text: string } | null>;
  openExternal: (url: string) => Promise<boolean>;
}

declare global {
  interface Window {
    sanctuary?: SanctuaryDesktop;
  }
}
