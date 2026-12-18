import type { DragEvent } from "react";

export type LibraryDrag = { kind: "song" | "presentation" | "media"; id: string };

export function dragLibrary(event: DragEvent, payload: LibraryDrag) {
  event.dataTransfer.setData("text/plain", `sanctuary:${JSON.stringify(payload)}`);
  event.dataTransfer.effectAllowed = "copy";
}

export function dragSchedule(event: DragEvent, id: string) {
  event.dataTransfer.setData("text/plain", `schedule:${id}`);
  event.dataTransfer.effectAllowed = "move";
}

export function readDrop(event: DragEvent) {
  const raw = event.dataTransfer.getData("text/plain");
  if (raw.startsWith("sanctuary:")) return { type: "library" as const, payload: JSON.parse(raw.slice(10)) as LibraryDrag };
  if (raw.startsWith("schedule:")) return { type: "schedule" as const, id: raw.slice(9) };
  return null;
}
