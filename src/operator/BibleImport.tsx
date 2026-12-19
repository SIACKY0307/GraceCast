import { useEffect, useMemo, useRef, useState } from "react";
import { importApiBible, importBibleFile, importBibleText, listApiBibles, type ApiBible } from "../core/bibleLibrary";
import { Hinted } from "./hints";

type Step = "choose" | "api" | "local" | "importing" | "done" | "error";

export function BibleImport({ onClose, onImported }: { onClose: () => void; onImported: (id: string) => void }) {
  const [step, setStep] = useState<Step>("choose");
  const [query, setQuery] = useState("");
  const [apiBibles, setApiBibles] = useState<ApiBible[]>([]);
  const [status, setStatus] = useState("Loading Bible list…");
  const [result, setResult] = useState<{ id: string; name: string; format: string } | null>(null);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step !== "api" || apiBibles.length) return;
    let cancel = false;
    setStatus("Loading Bible list…");
    listApiBibles().then((entries) => {
      if (cancel) return;
      setApiBibles(entries);
      setStatus("");
    }).catch(() => { if (!cancel) setStatus("The Bible list could not be downloaded."); });
    return () => { cancel = true; };
  }, [step, apiBibles.length]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return apiBibles;
    return apiBibles.filter((entry) => `${entry.name} ${entry.id} ${entry.language}`.toLowerCase().includes(needle));
  }, [apiBibles, query]);

  const finish = (id: string, name: string, format: string) => {
    setResult({ id, name, format });
    setStep("done");
    onImported(id);
  };

  const fail = (reason: unknown) => {
    setError(reason instanceof Error ? reason.message : "That Bible could not be imported.");
    setStep("error");
  };

  const importLocal = async (file?: File | null) => {
    setStep("importing");
    try {
      if (file) {
        const saved = await importBibleFile(file);
        finish(saved.id, saved.name, saved.format);
        return;
      }
      if (window.sanctuary?.importBibleFile) {
        const picked = await window.sanctuary.importBibleFile();
        if (!picked) {
          setStep("local");
          return;
        }
        const saved = await importBibleText(picked.name, picked.text);
        finish(saved.id, saved.name, saved.format);
        return;
      }
      fileRef.current?.click();
      setStep("local");
    } catch (reason) {
      fail(reason);
    }
  };

  const importRemote = async (entry: ApiBible) => {
    setStep("importing");
    try {
      const saved = await importApiBible(entry.id);
      finish(saved.id, saved.name, saved.format);
    } catch (reason) {
      fail(reason);
    }
  };

  return (
    <div className="notice-backdrop" role="presentation" onMouseDown={onClose}>
      <div className="notice bible-import" role="dialog" aria-modal="true" aria-labelledby="import-scripture-title" onMouseDown={(event) => event.stopPropagation()}>
        <strong id="import-scripture-title">Import scripture</strong>
        {step === "choose" && (
          <>
            <p>Add a Bible from the internet or from a file on this computer.</p>
            <div className="import-choices">
              <button type="button" className="import-choice" onClick={() => setStep("api")}>
                <GlobeIcon />
                <b>API</b>
                <small>Download a free Bible</small>
              </button>
              <button type="button" className="import-choice" onClick={() => setStep("local")}>
                <FolderIcon />
                <b>Local</b>
                <small>Import a file</small>
              </button>
            </div>
          </>
        )}
        {step === "api" && (
          <>
            <p>Public-domain and freely licensed Bibles. English versions are listed first.</p>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search Bibles" />
            <div className="import-api-list">
              {status && <p className="hint">{status}</p>}
              {filtered.map((entry) => (
                <button type="button" key={entry.id} className="import-api-item" onClick={() => void importRemote(entry)}>
                  <b>{entry.name}</b>
                  <small>{entry.language} · {entry.id.toUpperCase()}</small>
                </button>
              ))}
            </div>
            <div className="row-tools">
              <button type="button" className="btn" onClick={() => setStep("choose")}>Back</button>
            </div>
          </>
        )}
        {step === "local" && (
          <>
            <p>Supported formats:</p>
            <ul className="import-formats">
              <li><b>XML</b>: Zefania / OSIS / EasyWorship / OpenSong</li>
              <li><b>JSON</b>: GraceCast / FreeShow</li>
            </ul>
            <p className="hint">Import a Bible you have the right to use. EasyWorship .ewb files are not supported; export XML or JSON first.</p>
            <input
              ref={fileRef}
              hidden
              type="file"
              accept=".json,.fsb,.xml,.xmm,.xms,.osis,application/json,text/xml,application/xml"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void importLocal(file);
              }}
            />
            <div className="row-tools">
              <button type="button" className="btn" onClick={() => setStep("choose")}>Back</button>
              <Hinted text="Opens a Bible file from this computer.">
                <button type="button" className="btn primary" onClick={() => void importLocal()}>Import local file</button>
              </Hinted>
            </div>
          </>
        )}
        {step === "importing" && <p>Importing…</p>}
        {step === "done" && result && (
          <>
            <p>Imported:</p>
            <ul className="import-formats">
              <li>{result.name} · {result.format}</li>
            </ul>
            <button type="button" className="btn primary import-done" onClick={onClose} aria-label="Done">✓</button>
          </>
        )}
        {step === "error" && (
          <>
            <p>{error}</p>
            <div className="row-tools">
              <button type="button" className="btn" onClick={() => setStep("choose")}>Back</button>
              <button type="button" className="btn primary" onClick={onClose}>Close</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function GlobeIcon() {
  return (
    <svg width="36" height="36" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg width="36" height="36" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M3 6.5A2.5 2.5 0 0 1 5.5 4H10l2 2h6.5A2.5 2.5 0 0 1 21 8.5v9A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-11Z" />
    </svg>
  );
}
