"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useTelecomSpecStore } from "../../domain/active-telecom-spec";
import {
  isChannelRevenue,
  SPEC_CHANNEL_SECTIONS,
  type SpecChannelSection,
} from "../../domain/spec-channel-sections";
import {
  type TelecomChannelSpec,
  TelecomChannelSpecSchema,
} from "../../domain/telecom-spec-schema";
import type { ColumnMapping, UnclassifiedCanalCombo } from "../../domain/types";

export type ChannelScope = "brand" | "layer" | "layer-group" | "msisdn";

/** Editable form state of one spec channel. */
export interface ChannelDraft {
  sectionId: string;
  /** Position in the section being edited; null for a new channel. */
  index: number | null;
  /** Section the channel was loaded from, so a move removes it there. */
  originSectionId: string | null;
  name: string;
  brands: string;
  scope: ChannelScope;
  layer: string;
  group: string;
  msisdn: string;
  revenue: boolean;
}

export type ChannelDraftErrors = Partial<
  Record<"name" | "brands" | "layer" | "group" | "msisdn", string>
>;

function sectionById(id: string): SpecChannelSection {
  return SPEC_CHANNEL_SECTIONS.find((section) => section.id === id) ?? SPEC_CHANNEL_SECTIONS[0];
}

function scopeOf(channel: TelecomChannelSpec): ChannelScope {
  if (channel.accountMsisdn !== undefined) {
    return "msisdn";
  }
  if (channel.accountGroupId !== undefined) {
    return "layer-group";
  }
  return channel.accountLayerId !== undefined ? "layer" : "brand";
}

function draftFromChannel(
  sectionId: string,
  index: number,
  channel: TelecomChannelSpec,
): ChannelDraft {
  return {
    sectionId,
    index,
    originSectionId: sectionId,
    name: channel.name,
    brands: channel.brandD.join(", "),
    scope: scopeOf(channel),
    layer: channel.accountLayerId?.toString() ?? "",
    group: channel.accountGroupId?.toString() ?? "",
    msisdn: channel.accountMsisdn ?? "",
    revenue: isChannelRevenue(channel),
  };
}

function emptyDraft(sectionId: string): ChannelDraft {
  return {
    sectionId,
    index: null,
    originSectionId: null,
    name: "",
    brands: "",
    scope: "brand",
    layer: "",
    group: "",
    msisdn: "",
    revenue: true,
  };
}

function draftFromCombo(combo: UnclassifiedCanalCombo, sectionId: string): ChannelDraft {
  const scope: ChannelScope = combo.accountMsisdn
    ? "msisdn"
    : combo.accountGroupId && combo.accountLayerId
      ? "layer-group"
      : combo.accountLayerId
        ? "layer"
        : "brand";
  return {
    ...emptyDraft(sectionId),
    brands: combo.brandD,
    scope,
    layer: combo.accountLayerId,
    group: combo.accountGroupId,
    msisdn: combo.accountMsisdn,
  };
}

function parseInteger(value: string): number | undefined {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : undefined;
}

/** Validates a draft against the spec schema and builds the channel it describes. */
function buildChannel(
  draft: ChannelDraft,
): { channel: TelecomChannelSpec; errors: null } | { channel: null; errors: ChannelDraftErrors } {
  const errors: ChannelDraftErrors = {};
  const brandParts = draft.brands.split(/[\s,;]+/).filter(Boolean);
  const brandD = brandParts.map(parseInteger);
  if (!draft.name.trim()) {
    errors.name = "Donnez un nom au canal.";
  }
  if (brandParts.length === 0 || brandD.some((value) => value === undefined)) {
    errors.brands = "Saisissez une ou plusieurs marques numériques, ex. 56, 57.";
  }
  const usesLayer = draft.scope === "layer" || draft.scope === "layer-group";
  const accountLayerId = usesLayer ? parseInteger(draft.layer) : undefined;
  const accountGroupId = draft.scope === "layer-group" ? parseInteger(draft.group) : undefined;
  if (usesLayer && accountLayerId === undefined) {
    errors.layer = "La couche doit être un nombre.";
  }
  if (draft.scope === "layer-group" && accountGroupId === undefined) {
    errors.group = "Le groupe doit être un nombre.";
  }
  const accountMsisdn = draft.scope === "msisdn" ? draft.msisdn.trim() : undefined;
  if (draft.scope === "msisdn" && !/^\d+$/.test(accountMsisdn ?? "")) {
    errors.msisdn = "Le MSISDN ne contient que des chiffres.";
  }
  if (Object.keys(errors).length > 0) {
    return { channel: null, errors };
  }
  const candidate: TelecomChannelSpec = {
    name: draft.name.trim(),
    brandD: brandD as number[],
    ...(accountLayerId === undefined ? {} : { accountLayerId }),
    ...(accountGroupId === undefined ? {} : { accountGroupId }),
    ...(accountMsisdn === undefined ? {} : { accountMsisdn }),
    ...(sectionById(draft.sectionId).revenue ? { revenue: draft.revenue } : {}),
  };
  const parsed = TelecomChannelSpecSchema.safeParse(candidate);
  return parsed.success
    ? { channel: parsed.data, errors: null }
    : { channel: null, errors: { name: parsed.error.issues[0]?.message } };
}

export interface UseSpecChannelEditorOptions {
  mapping: ColumnMapping;
  fetchUnclassifiedCanalCombos: (mapping: ColumnMapping) => Promise<UnclassifiedCanalCombo[]>;
  /** A combination picked in another tab, opened as a new channel draft. */
  pendingCombo?: UnclassifiedCanalCombo | null;
  onPendingComboHandled?: () => void;
}

/**
 * Edits the channels of the active spec section by section. Every save writes the
 * whole spec to the spec file, which the reports then follow.
 */
export function useSpecChannelEditor({
  mapping,
  fetchUnclassifiedCanalCombos,
  pendingCombo,
  onPendingComboHandled,
}: UseSpecChannelEditorOptions) {
  const spec = useTelecomSpecStore((s) => s.spec);
  const saveSpec = useTelecomSpecStore((s) => s.saveSpec);
  const saving = useTelecomSpecStore((s) => s.saving);
  const [unknownCombos, setUnknownCombos] = useState<UnclassifiedCanalCombo[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [draft, setDraft] = useState<ChannelDraft | null>(null);
  const [errors, setErrors] = useState<ChannelDraftErrors>({});

  // biome-ignore lint/correctness/useExhaustiveDependencies: spec and refreshVersion re-run the scan on purpose
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void fetchUnclassifiedCanalCombos(mapping)
      .then((combos) => {
        if (!cancelled) {
          setUnknownCombos(combos);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUnknownCombos([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [fetchUnclassifiedCanalCombos, mapping, spec, refreshVersion]);

  useEffect(() => {
    if (pendingCombo) {
      setDraft(draftFromCombo(pendingCombo, "mobileTtcash"));
      setErrors({});
      onPendingComboHandled?.();
    }
  }, [pendingCombo, onPendingComboHandled]);

  const updateDraft = useCallback((patch: Partial<ChannelDraft>) => {
    setDraft((current) => (current ? { ...current, ...patch } : current));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) {
        delete next[key as keyof ChannelDraftErrors];
      }
      return next;
    });
  }, []);

  const selectChannel = useCallback(
    (sectionId: string, index: number) => {
      const channel = sectionById(sectionId).read(spec)[index];
      if (channel) {
        setDraft(draftFromChannel(sectionId, index, channel));
        setErrors({});
      }
    },
    [spec],
  );

  const createChannel = useCallback((sectionId = "mobileTtcash") => {
    setDraft(emptyDraft(sectionId));
    setErrors({});
  }, []);

  const createFromCombo = useCallback((combo: UnclassifiedCanalCombo) => {
    setDraft(draftFromCombo(combo, "mobileTtcash"));
    setErrors({});
  }, []);

  const duplicate = useCallback(() => {
    setDraft((current) =>
      current
        ? { ...current, index: null, originSectionId: null, name: `${current.name} (copie)` }
        : current,
    );
  }, []);

  const persist = useCallback(
    async (next: typeof spec, message: string) => {
      const ok = await saveSpec(next);
      if (ok) {
        toast.success(message);
      } else {
        toast.error(useTelecomSpecStore.getState().error ?? "Échec de l'enregistrement.");
      }
      return ok;
    },
    [saveSpec],
  );

  const save = useCallback(async () => {
    if (!draft) {
      return;
    }
    const built = buildChannel(draft);
    if (!built.channel) {
      setErrors(built.errors);
      return;
    }
    const next = structuredClone(spec);
    const target = sectionById(draft.sectionId);
    const moving =
      draft.index !== null && draft.originSectionId !== null && draft.originSectionId !== target.id;
    if (moving && draft.originSectionId) {
      const origin = sectionById(draft.originSectionId);
      origin.write(
        next,
        origin.read(next).filter((_, i) => i !== draft.index),
      );
    }
    const channels = [...target.read(next)];
    const index = !moving && draft.index !== null ? draft.index : channels.length;
    if (target.single) {
      channels.splice(0, 1, built.channel);
    } else {
      channels.splice(index, !moving && draft.index !== null ? 1 : 0, built.channel);
    }
    target.write(next, channels);
    if (await persist(next, `Canal « ${built.channel.name} » enregistré dans la spécification.`)) {
      setDraft(
        draftFromChannel(
          target.id,
          target.single ? 0 : Math.min(index, channels.length - 1),
          built.channel,
        ),
      );
      setRefreshVersion((v) => v + 1);
    }
  }, [draft, spec, persist]);

  const remove = useCallback(async () => {
    if (!draft || draft.index === null || draft.originSectionId === null) {
      return;
    }
    const origin = sectionById(draft.originSectionId);
    if (origin.single || origin.read(spec).length <= 1) {
      toast.error("Cette section doit garder au moins un canal.");
      return;
    }
    const next = structuredClone(spec);
    origin.write(
      next,
      origin.read(next).filter((_, i) => i !== draft.index),
    );
    if (await persist(next, `Canal « ${draft.name} » retiré de la spécification.`)) {
      setDraft(null);
      setRefreshVersion((v) => v + 1);
    }
  }, [draft, spec, persist]);

  return {
    spec,
    saving,
    unknownCombos,
    loading,
    draft,
    errors,
    updateDraft,
    selectChannel,
    createChannel,
    createFromCombo,
    duplicate,
    save,
    remove,
    closeDraft: () => setDraft(null),
    refresh: () => setRefreshVersion((v) => v + 1),
  };
}
