import { useEffect, useState } from "react";
import { version } from "../../package.json";
import { Hinted } from "./hints";

const REPO = "https://github.com/SyntaxV3X0/GraceCast";
const ISSUES = `${REPO}/issues`;

type FeedbackKind = "bug" | "suggestion";

function issueUrl(kind: FeedbackKind, summary: string, details: string) {
  const label = kind === "bug" ? "bug" : "enhancement";
  const title = `${kind === "bug" ? "Bug" : "Suggestion"}: ${summary.trim()}`;
  const body = [
    details.trim(),
    "",
    `GraceCast ${version}`,
    kind === "bug" ? "Reported from the Feedback button." : "Suggested from the Feedback button.",
  ].join("\n");
  const params = new URLSearchParams({ labels: label, title, body });
  return `${REPO}/issues/new?${params.toString()}`;
}

async function openIssue(url: string) {
  if (window.sanctuary?.openExternal) {
    await window.sanctuary.openExternal(url);
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<FeedbackKind>("bug");
  const [summary, setSummary] = useState("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");
  const canSend = summary.trim().length > 0 && details.trim().length > 0;

  const close = () => {
    setOpen(false);
    setError("");
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  const send = async () => {
    if (!canSend) {
      setError("Add a short summary and the details.");
      return;
    }
    try {
      await openIssue(issueUrl(kind, summary, details));
      setSummary("");
      setDetails("");
      close();
    } catch {
      setError("GraceCast could not open the feedback page. Check the internet connection and try again.");
    }
  };

  return (
    <>
      <Hinted text="Report a bug or suggest a feature. Send opens a public issue on the GraceCast GitHub repository.">
        <button type="button" className="btn" onClick={() => setOpen(true)}>Feedback</button>
      </Hinted>
      {open && (
        <div className="notice-backdrop" role="presentation" onMouseDown={close}>
          <div className="notice slide-edit" role="dialog" aria-modal="true" aria-labelledby="feedback-title" onMouseDown={(event) => event.stopPropagation()}>
            <strong id="feedback-title">Feedback</strong>
            <p>Report a bug or suggest a feature. Send opens a new issue on the GraceCast GitHub repository. Sign in and submit it there. The issue stays public, so others can read it and discuss it.</p>
            <div className="row-tools">
              <button type="button" className={kind === "bug" ? "btn on" : "btn"} onClick={() => setKind("bug")}>Report a bug</button>
              <button type="button" className={kind === "suggestion" ? "btn on" : "btn"} onClick={() => setKind("suggestion")}>Suggest a feature</button>
            </div>
            <input value={summary} aria-label="Feedback summary" placeholder="Short summary" onChange={(event) => setSummary(event.target.value)} />
            <textarea rows={6} value={details} aria-label="Feedback details" placeholder={kind === "bug" ? "What happened, and what did you expect?" : "What should GraceCast add or change?"} onChange={(event) => setDetails(event.target.value)} />
            {error && <p className="feedback-error">{error}</p>}
            <div className="row-tools">
              <button type="button" className="btn primary" onClick={() => void send()}>Send to GitHub</button>
              <button type="button" className="btn" onClick={() => void openIssue(ISSUES).catch(() => setError("GraceCast could not open the GitHub issues page."))}>View issues</button>
              <button type="button" className="btn" onClick={close}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
