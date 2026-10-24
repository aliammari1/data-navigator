"use client";

import { Building2, Check, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { BrandingProfile } from "@/core/branding/types";

interface BrandingFormProps {
  branding: BrandingProfile;
  saveStatus: "ready" | "saving" | "saved" | "error";
  update: (patch: Partial<BrandingProfile>) => void;
  retrySave: () => void;
  setLogoFromFile: (file: File) => Promise<void>;
  clearLogo: () => void;
}

const COLORS = [
  { name: "Bleu", value: "#003087" },
  { name: "Turquoise", value: "#0F766E" },
  { name: "Indigo", value: "#4338CA" },
  { name: "Terracotta", value: "#9A3412" },
  { name: "Prune", value: "#7E225A" },
];
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const MAX_LOGO_BYTES = 5 * 1024 * 1024;

function useLogoUrl(branding: BrandingProfile) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!branding.logoBytes || !branding.logoMime) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(new Blob([branding.logoBytes], { type: branding.logoMime }));
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [branding.logoBytes, branding.logoMime]);
  return url;
}

function BrandMark({
  logoUrl,
  companyName,
  color,
  large = false,
}: {
  logoUrl: string | null;
  companyName: string;
  color: string;
  large?: boolean;
}) {
  const initials = companyName.trim().slice(0, 2).toUpperCase() || "ID";
  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ${large ? "size-16" : "size-12"}`}
      style={{ border: `1px solid ${color}44` }}
    >
      {logoUrl ? (
        // The image is a local object URL created from the user's uploaded file.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="Logo de l'entreprise" className="size-full object-contain p-1.5" />
      ) : (
        <span
          className={`font-semibold tracking-tight ${large ? "text-xl" : "text-base"}`}
          style={{ color }}
        >
          {initials}
        </span>
      )}
    </div>
  );
}

export function BrandingForm({
  branding,
  saveStatus,
  update,
  retrySave,
  setLogoFromFile,
  clearLogo,
}: BrandingFormProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const logoUrl = useLogoUrl(branding);
  const [colorDraft, setColorDraft] = useState(branding.primaryColor);
  const [logoError, setLogoError] = useState("");
  const [uploading, setUploading] = useState(false);

  useEffect(() => setColorDraft(branding.primaryColor), [branding.primaryColor]);

  const accent = HEX_COLOR.test(branding.primaryColor) ? branding.primaryColor : "#003087";
  const companyName = branding.companyName.trim() || "Votre entreprise";
  const footer = branding.footerText.trim() || "Votre message de bas de page";

  async function handleLogo(file: File | undefined) {
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setLogoError("Choisissez un fichier PNG ou JPEG.");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError("Le logo doit peser moins de 5 Mo.");
      return;
    }
    setLogoError("");
    setUploading(true);
    try {
      await setLogoFromFile(file);
    } catch {
      setLogoError("Le logo n'a pas pu être ajouté. Réessayez.");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function changeColor(value: string) {
    setColorDraft(value);
    if (HEX_COLOR.test(value)) update({ primaryColor: value.toUpperCase() });
  }

  return (
    <section className="space-y-6 pb-10" aria-labelledby="branding-title">
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          <span className="size-2 rounded-full" style={{ backgroundColor: accent }} />
          Identité des documents
        </div>
        <h2 id="branding-title" className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Composez votre signature
        </h2>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Personnalisez l'identité des rapports exportés. Vos choix restent sur cet appareil.
        </p>
        <div
          role={saveStatus === "error" ? "alert" : "status"}
          className={`text-xs ${saveStatus === "error" ? "text-destructive" : "text-muted-foreground"}`}
        >
          {saveStatus === "saving" ? (
            "Enregistrement…"
          ) : saveStatus === "saved" ? (
            "Enregistré sur cet appareil"
          ) : saveStatus === "error" ? (
            <>
              Échec de l'enregistrement.{" "}
              <button type="button" onClick={retrySave} className="underline underline-offset-2">
                Réessayer
              </button>
            </>
          ) : (
            "Prêt à personnaliser"
          )}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(340px,0.9fr)] xl:items-start">
        <div className="min-w-0 rounded-2xl border border-border bg-card px-5 py-2 shadow-sm sm:px-7">
          <div className="border-b border-border/80 py-6">
            <div className="mb-5 flex items-start gap-3">
              <span className="pt-0.5 text-xs font-mono text-muted-foreground">01</span>
              <div>
                <h3 className="text-base font-semibold">Identité</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Le nom et la couleur qui accompagnent vos documents.
                </p>
              </div>
            </div>
            <div className="space-y-5 sm:pl-7">
              <div className="space-y-2">
                <label htmlFor="branding-company" className="text-sm font-medium">
                  Nom de l'entreprise
                </label>
                <Input
                  id="branding-company"
                  value={branding.companyName}
                  maxLength={80}
                  placeholder="Votre entreprise"
                  onChange={(event) => update({ companyName: event.target.value })}
                />
              </div>
              <div className="space-y-3">
                <label htmlFor="branding-color" className="text-sm font-medium">
                  Couleur principale
                </label>
                <div
                  className="flex flex-wrap items-center gap-2.5"
                  role="group"
                  aria-label="Couleurs proposées"
                >
                  {COLORS.map(({ name, value }) => (
                    <button
                      key={value}
                      type="button"
                      aria-label={name}
                      aria-pressed={accent.toUpperCase() === value}
                      title={name}
                      onClick={() => changeColor(value)}
                      className="flex size-9 items-center justify-center rounded-full border-2 border-background shadow-[0_0_0_1px_rgba(0,0,0,0.14)] transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      style={{ backgroundColor: value }}
                    >
                      {accent.toUpperCase() === value && (
                        <Check className="size-4 text-white" strokeWidth={3} />
                      )}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <div
                    className="size-9 shrink-0 rounded-lg border border-border"
                    style={{ backgroundColor: accent }}
                    aria-hidden="true"
                  />
                  <Input
                    id="branding-color"
                    value={colorDraft}
                    maxLength={7}
                    spellCheck={false}
                    className="max-w-32 font-mono uppercase"
                    aria-invalid={colorDraft.length > 0 && !HEX_COLOR.test(colorDraft)}
                    aria-describedby="branding-color-hint"
                    onChange={(event) => changeColor(event.target.value)}
                    onBlur={() => {
                      if (!HEX_COLOR.test(colorDraft)) setColorDraft(branding.primaryColor);
                    }}
                  />
                  <span id="branding-color-hint" className="text-xs text-muted-foreground">
                    Code hexadécimal
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="border-b border-border/80 py-6">
            <div className="mb-5 flex items-start gap-3">
              <span className="pt-0.5 text-xs font-mono text-muted-foreground">02</span>
              <div>
                <h3 className="text-base font-semibold">Logo et signature</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Un repère visuel et une note en pied de page.
                </p>
              </div>
            </div>
            <div className="space-y-5 sm:pl-7">
              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-dashed border-border bg-muted/30 p-4">
                <BrandMark logoUrl={logoUrl} companyName={companyName} color={accent} large />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate text-sm font-medium">
                    {branding.logoName || "Aucun logo ajouté"}
                  </p>
                  <p className="text-xs text-muted-foreground">PNG ou JPEG · 5 Mo maximum</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploading}
                    onClick={() => fileInput.current?.click()}
                  >
                    {uploading ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <ImagePlus className="size-4" />
                    )}
                    {branding.logoBytes ? "Remplacer" : "Ajouter"}
                  </Button>
                  {branding.logoBytes && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Supprimer le logo"
                      onClick={clearLogo}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="sr-only"
                  aria-label="Choisir un logo PNG ou JPEG"
                  onChange={(event) => void handleLogo(event.target.files?.[0])}
                />
              </div>
              {logoError && (
                <p role="alert" className="text-xs text-destructive">
                  {logoError}
                </p>
              )}
              <div className="space-y-2">
                <label htmlFor="branding-footer" className="text-sm font-medium">
                  Texte de pied de page
                </label>
                <Input
                  id="branding-footer"
                  value={branding.footerText}
                  maxLength={160}
                  placeholder="Une phrase, un site ou des coordonnées"
                  onChange={(event) => update({ footerText: event.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  Visible en bas des documents compatibles.
                </p>
              </div>
            </div>
          </div>

          <div className="py-6">
            <div className="mb-5 flex items-start gap-3">
              <span className="pt-0.5 text-xs font-mono text-muted-foreground">03</span>
              <div>
                <h3 className="text-base font-semibold">Application</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Choisissez si cette identité habille les prochains exports.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/25 px-4 py-3 sm:ml-7">
              <div>
                <label htmlFor="branding-apply" className="cursor-pointer text-sm font-medium">
                  Appliquer à tous les rapports
                </label>
                <p id="branding-apply-hint" className="mt-0.5 text-xs text-muted-foreground">
                  Les documents déjà exportés ne sont pas modifiés.
                </p>
              </div>
              <Switch
                id="branding-apply"
                checked={branding.applyToAll}
                onCheckedChange={(checked) => update({ applyToAll: checked })}
                aria-describedby="branding-apply-hint"
              />
            </div>
          </div>
        </div>

        <aside className="min-w-0 xl:sticky xl:top-0" aria-label="Aperçu de l'identité">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">Aperçu du document</h3>
              <p className="text-xs text-muted-foreground">
                Présentation indicative · mise à jour immédiate
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${branding.applyToAll ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-muted text-muted-foreground"}`}
            >
              {branding.applyToAll ? "Actif" : "En pause"}
            </span>
          </div>
          <div className="rounded-2xl bg-slate-900 p-4 shadow-xl sm:p-6">
            <div className="mx-auto flex min-h-[410px] max-w-[420px] flex-col overflow-hidden rounded-sm bg-[#fbfaf7] text-slate-800 shadow-2xl">
              <div className="h-2 w-full" style={{ backgroundColor: accent }} />
              <div className="flex flex-1 flex-col p-7 sm:p-9">
                <div className="flex items-center gap-3">
                  <BrandMark logoUrl={logoUrl} companyName={companyName} color={accent} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{companyName}</p>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">
                      Rapports & analyses
                    </p>
                  </div>
                </div>
                <div className="mt-12">
                  <div className="mb-4 h-0.5 w-8" style={{ backgroundColor: accent }} />
                  <p
                    className="text-[10px] font-semibold uppercase tracking-[0.24em]"
                    style={{ color: accent }}
                  >
                    Document de synthèse
                  </p>
                  <h4 className="mt-3 font-serif text-3xl leading-tight">Rapport d'activité</h4>
                  <p className="mt-3 text-xs text-slate-500">
                    Un aperçu de la mise en page de vos prochains documents.
                  </p>
                </div>
                <div className="mt-10 grid grid-cols-3 gap-2">
                  {[0, 1, 2].map((item) => (
                    <div key={item} className="rounded border border-slate-200 p-2.5">
                      <div
                        className="mb-3 h-1.5 w-5 rounded-full"
                        style={{ backgroundColor: `${accent}55` }}
                      />
                      <div className="h-2 w-9/12 rounded-full bg-slate-200" />
                    </div>
                  ))}
                </div>
                <div className="mt-5 space-y-2.5">
                  <div className="h-1.5 w-full rounded-full bg-slate-200" />
                  <div className="h-1.5 w-10/12 rounded-full bg-slate-200" />
                  <div className="h-1.5 w-7/12 rounded-full bg-slate-200" />
                </div>
                <div className="mt-auto border-t border-slate-200 pt-4">
                  <p className="break-words text-[10px] text-slate-500">{footer}</p>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <Building2 className="size-3.5" />
            L'identité s'applique aux nouveaux fichiers exportés.
          </div>
        </aside>
      </div>
    </section>
  );
}
