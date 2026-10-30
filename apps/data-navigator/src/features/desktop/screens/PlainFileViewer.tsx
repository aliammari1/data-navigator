"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useWindowContext } from "@/features/desktop/core/menu/window-context";
import type { DesktopFile } from "@/features/desktop/store/desktop-store";
import { readLocalFile, writeLocalFile } from "@/platform/electron/electron-fs";

function decodeDataUrl(dataUrl: string): string {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) throw new Error("Données du fichier invalides.");
  const value = dataUrl.slice(comma + 1);
  return dataUrl.slice(0, comma).includes(";base64")
    ? new TextDecoder().decode(Uint8Array.from(atob(value), (character) => character.charCodeAt(0)))
    : decodeURIComponent(value);
}

export default function PlainFileViewer({ file }: { file: DesktopFile }) {
  const windowContext = useWindowContext();
  const [content, setContent] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setDirty(false);
    setLoading(true);
    setError(null);
    if (file.path) {
      void readLocalFile(file.path)
        .then((bytes) => {
          if (active) {
            setContent(new TextDecoder().decode(bytes));
            setLoading(false);
          }
        })
        .catch((cause: unknown) => {
          if (active) {
            setError(cause instanceof Error ? cause.message : "Lecture impossible.");
            setLoading(false);
          }
        });
    } else if (file.dataUrl) {
      try {
        setContent(decodeDataUrl(file.dataUrl));
        setLoading(false);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Lecture impossible.");
        setLoading(false);
      }
    } else if (file.metadata) {
      setContent(JSON.stringify(file.metadata, null, 2));
      setLoading(false);
    } else {
      setError("Ce fichier n'a pas de contenu accessible.");
      setLoading(false);
    }
    return () => {
      active = false;
    };
  }, [file.path, file.dataUrl, file.metadata]);

  useEffect(() => {
    const onClose = (event: Event) => {
      const close = event as CustomEvent<{ windowId: string }>;
      if (
        dirty &&
        close.detail?.windowId === windowContext?.windowId &&
        !window.confirm("Abandonner les modifications non enregistrées ?")
      )
        close.preventDefault();
    };
    window.addEventListener("desktop:before-close-window", onClose);
    return () => window.removeEventListener("desktop:before-close-window", onClose);
  }, [dirty, windowContext?.windowId]);

  async function save() {
    if (!file.path || !dirty || saving) return;
    setError(null);
    if (file.kind === "json") {
      try {
        JSON.parse(content);
      } catch {
        setError("Le JSON contient une erreur de syntaxe.");
        return;
      }
    }
    setSaving(true);
    try {
      await writeLocalFile(file.path, new TextEncoder().encode(content).buffer);
      setDirty(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <header className="flex items-center justify-between border-b px-5 py-3">
        <div>
          <h1 className="font-semibold">{file.name}</h1>
          <p className="text-xs text-muted-foreground">
            Lecture dans l&apos;application{dirty ? " · Modifications non enregistrées" : ""}
          </p>
        </div>
        {file.path && file.kind !== "report" && (
          <Button size="sm" disabled={!dirty || saving} onClick={() => void save()}>
            {saving ? "Enregistrement…" : "Enregistrer"}
          </Button>
        )}
      </header>
      {error && (
        <p
          role="alert"
          className="mx-5 mt-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {loading ? (
        <p className="p-5 text-sm text-muted-foreground">Chargement du fichier…</p>
      ) : (
        <label className="flex min-h-0 flex-1 flex-col gap-2 p-5 text-xs font-medium">
          Contenu du fichier
          <textarea
            className="min-h-0 flex-1 resize-none rounded-md border bg-background p-3 font-mono text-sm"
            value={content}
            readOnly={!file.path || file.kind === "report"}
            onChange={(event) => {
              setContent(event.target.value);
              setDirty(true);
            }}
          />
        </label>
      )}
    </div>
  );
}
