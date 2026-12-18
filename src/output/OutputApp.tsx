import { useEffect, useState } from "react";
import { Stage } from "../core/Stage";
import type { OutputState } from "../core/types";

export function OutputApp() {
  const [state, setState] = useState<OutputState | null>(null);

  useEffect(() => {
    let stop = () => {};
    if (window.sanctuary) {
      void window.sanctuary.getPresentation().then((snapshot) => { if (snapshot) setState(snapshot); });
      stop = window.sanctuary.onPresentation(setState);
    }
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel("sanctuary-live");
      channel.onmessage = (event) => setState(event.data as OutputState);
    } catch {
      channel = null;
    }
    return () => {
      stop();
      channel?.close();
    };
  }, []);

  if (!state) return <div className="waiting">GraceCast output</div>;
  return (
    <div className="output-root">
      <Stage state={state} audience transport />
    </div>
  );
}
