"use client";

/**
 * Moudir mascot — a small animated companion living on every dashboard screen.
 *
 * FACTS
 *  - Moods come from the chat store, the same state the chat screen renders:
 *    `thinking` while a turn streams, `happy` briefly after a turn completes,
 *    `sad` when the last turn was interrupted, `waiting` while Moudir has an
 *    unanswered clarification. Otherwise `idle` (bobs, blinks, eyes follow the
 *    pointer). Reduced motion keeps expressions but drops movement.
 *  - Drag it anywhere; on release it snaps to the nearest side edge and the
 *    position is remembered per viewer (localStorage, best effort). Dragging
 *    starts only from the mascot itself so its speech bubble stays clickable.
 *  - Click or Ctrl/⌘+J opens a command card: go to any page the user may see
 *    (same role/guest filtering as the sidebar), quick actions, or hand a
 *    question to Moudir. Asking stages the prompt in the chat store and routes
 *    to the Moudir screen, which consumes `pendingPrompt`.
 */

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@dn/ui/command";
import { cn } from "@dn/ui/utils";
import { ArrowRight, Database, Eye, MessageCirclePlus, Moon, Sparkles, Sun, X } from "lucide-react";
import {
  AnimatePresence,
  animate,
  motion,
  type PanInfo,
  useDragControls,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type MascotUser, useMascotHost } from "./mascot-host.js";
import {
  buildScreenContextPrompt,
  useAnomalyNudge,
  useMascotScope,
  useToastAvoidance,
} from "./moudir-mascot-awareness.js";
import {
  getPageSuggestions,
  getPageSummaryPrompt,
  useAutoTuck,
  useDatasetImportCelebration,
} from "./moudir-mascot-context.js";
import { handleMascotDroppedFiles, useMascotFileDrop } from "./moudir-mascot-drop.js";
import { MoudirQuickMenu } from "./moudir-mascot-menu.js";
import { useMascotDictation } from "./moudir-mascot-voice.js";

const MASCOT_SIZE = 68;
const EDGE_GAP = 16;
const TOP_CLEARANCE = 72;
const PANEL_WIDTH = 380;
const STORAGE_KEY = "dn:moudir-mascot-position";
const CALM_STORAGE_KEY = "dn:moudir-mascot-calm";
const MOUDIR_HREF = "/dashboard/moudir";
const UPLOAD_HREF = "/dashboard/upload";
const HAPPY_MS = 4000;
const GREETING_MS = 4500;
const DIZZY_MS = 2800;
const GRUMPY_MS = 2400;
const NOTICE_MS = 3800;
const HOVER_LEAVE_MS = 220;
const LONG_PRESS_MS = 520;
const SLEEP_AFTER_MS = 45_000;
const FLING_THRESHOLD = 260;

type Side = "left" | "right";
type MascotPosition = { side: Side; yFraction: number };
type Mood =
  | "idle"
  | "thinking"
  | "happy"
  | "sad"
  | "waiting"
  | "dizzy"
  | "sleepy"
  | "excited"
  | "grumpy";
type Trick = "hop" | "spin" | "wave" | null;
type Look = { x: number; y: number };

const DEFAULT_POSITION: MascotPosition = { side: "right", yFraction: 0.85 };

function readCalmMode(): boolean {
  try {
    return window.localStorage.getItem(CALM_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeCalmMode(calm: boolean) {
  try {
    window.localStorage.setItem(CALM_STORAGE_KEY, calm ? "1" : "0");
  } catch {
    // Private mode or blocked storage: calm mode lasts for this session only.
  }
}

function readPosition(): MascotPosition {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_POSITION;
    }
    const parsed = JSON.parse(raw) as Partial<MascotPosition>;
    const side = parsed.side === "left" ? "left" : "right";
    const yFraction =
      typeof parsed.yFraction === "number"
        ? Math.min(Math.max(parsed.yFraction, 0), 1)
        : DEFAULT_POSITION.yFraction;
    return { side, yFraction };
  } catch {
    return DEFAULT_POSITION;
  }
}

function writePosition(position: MascotPosition) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(position));
  } catch {
    // Private mode or blocked storage: the mascot simply forgets its spot.
  }
}

function verticalRange() {
  const minY = TOP_CLEARANCE;
  const maxY = Math.max(minY, window.innerHeight - MASCOT_SIZE - EDGE_GAP);
  return { minY, maxY };
}

/** Pixel coordinates of the mascot's top-left corner for a snapped position. */
function toPixels(position: MascotPosition) {
  const { minY, maxY } = verticalRange();
  const x =
    position.side === "left"
      ? EDGE_GAP
      : Math.max(EDGE_GAP, window.innerWidth - MASCOT_SIZE - EDGE_GAP);
  return { x, y: minY + position.yFraction * (maxY - minY) };
}

function toPosition(x: number, y: number): MascotPosition {
  const { minY, maxY } = verticalRange();
  const side: Side = x + MASCOT_SIZE / 2 < window.innerWidth / 2 ? "left" : "right";
  const yFraction = maxY === minY ? 0 : Math.min(Math.max((y - minY) / (maxY - minY), 0), 1);
  return { side, yFraction };
}

const MOUTHS: Record<Mood, string> = {
  idle: "M28 41 Q32 45 36 41",
  thinking: "M29.5 42 H34.5",
  happy: "M26.5 39.5 Q32 47.5 37.5 39.5 Z",
  excited: "M26 39 Q32 48 38 39 Z",
  sad: "M28 43.5 Q32 40 36 43.5",
  grumpy: "M27.5 43 Q32 40 36.5 43",
  waiting: "M30.4 42 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0",
  dizzy: "M27.5 42.5 Q30 40 32 42.5 T36.5 42.5",
  sleepy: "M30 42.2 Q32 44 34 42.2",
};

/**
 * The character: a soft gradient body with a glowing antenna, expressive visor,
 * and lively arms. Expression follows `mood`; `look` nudges the eyes toward the pointer.
 */
function MascotFigure({
  mood,
  look,
  blinking,
  still,
  waving = false,
}: {
  mood: Mood;
  look: Look;
  blinking: boolean;
  still: boolean;
  waving?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const bodyGradId = `moudir-body-${uid}`;
  const glowGradId = `moudir-glow-${uid}`;
  const visorGradId = `moudir-visor-${uid}`;
  const eyeShift =
    mood === "thinking" ? { x: 1.5, y: -2 } : mood === "sleepy" ? { x: 0, y: 1 } : look;
  const eyeHeight = mood === "waiting" || mood === "excited" ? 10 : mood === "sad" ? 5 : 8;
  const eyeY = mood === "sad" ? 30 : 27;
  const antennaFast = mood === "thinking" || mood === "excited";
  const armWaving = !still && (mood === "happy" || mood === "excited" || waving);
  return (
    <svg viewBox="0 0 64 64" className="size-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id={bodyGradId} x1="0" y1="0" x2="0.4" y2="1">
          <stop
            offset="0%"
            style={{ stopColor: "color-mix(in oklch, var(--primary) 68%, white)" }}
          />
          <stop offset="52%" style={{ stopColor: "var(--primary)" }} />
          <stop offset="100%" style={{ stopColor: "color-mix(in oklch, var(--ai) 78%, black)" }} />
        </linearGradient>
        <radialGradient id={glowGradId}>
          <stop offset="0%" style={{ stopColor: "var(--ai)", stopOpacity: 1 }} />
          <stop offset="100%" style={{ stopColor: "var(--ai)", stopOpacity: 0 }} />
        </radialGradient>
        <linearGradient id={visorGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="oklch(0.24 0.04 260)" />
          <stop offset="100%" stopColor="oklch(0.15 0.03 260)" />
        </linearGradient>
      </defs>

      {/* Antenna with a glowing data spark. */}
      <line
        x1="32"
        y1="14"
        x2="32"
        y2="6.5"
        strokeWidth="2.2"
        strokeLinecap="round"
        className="stroke-primary"
      />
      <motion.circle
        cx="32"
        cy="5"
        r="7.5"
        fill={`url(#${glowGradId})`}
        animate={
          still ? undefined : { opacity: antennaFast ? [0.35, 1, 0.35] : [0.35, 0.78, 0.35] }
        }
        transition={{ duration: antennaFast ? 0.7 : 2.2, repeat: Number.POSITIVE_INFINITY }}
      />
      <circle cx="32" cy="5" r="3" className="fill-white" />

      {/* Little arms; bounce and wave with Moudir's mood. */}
      <motion.ellipse
        cx="8.5"
        cy="38"
        rx="3.4"
        ry="5.8"
        fill={`url(#${bodyGradId})`}
        style={{ originX: 0.5, originY: 0.15 }}
        animate={
          !still && (mood === "excited" || mood === "happy")
            ? { rotate: [0, 35, 10, 35, 0] }
            : !still && mood === "thinking"
              ? { rotate: [0, 12, -6, 0] }
              : { rotate: 0 }
        }
        transition={{
          duration: mood === "thinking" ? 1.4 : 1.1,
          repeat: mood === "thinking" ? Number.POSITIVE_INFINITY : 0,
          ease: "easeInOut",
        }}
      />
      <motion.ellipse
        cx="55.5"
        cy="38"
        rx="3.4"
        ry="5.8"
        fill={`url(#${bodyGradId})`}
        style={{ originX: 0.5, originY: 0.15 }}
        animate={armWaving ? { rotate: [0, -140, -105, -140, -105, 0] } : { rotate: 0 }}
        transition={{ duration: 1.5, ease: "easeInOut" }}
      />

      {/* Plump pill body with specular highlight and rim. */}
      <rect x="9" y="13" width="46" height="45" rx="22" fill={`url(#${bodyGradId})`} />
      <rect
        x="9"
        y="13"
        width="46"
        height="45"
        rx="22"
        className="fill-none stroke-white/30"
        strokeWidth="1.2"
      />
      <ellipse cx="22" cy="19.5" rx="7.5" ry="3.2" className="fill-white/35" />

      {/* Visor face with subtle top sheen. */}
      <rect x="15" y="22" width="34" height="26" rx="12" fill={`url(#${visorGradId})`} />
      <path d="M20 24.5 H35" strokeWidth="1.5" strokeLinecap="round" className="stroke-white/15" />

      <g transform={`translate(${eyeShift.x} ${eyeShift.y})`}>
        {mood === "happy" || mood === "excited" ? (
          <>
            <path
              d="M21 32 Q25 26 29 32"
              strokeWidth="2.8"
              strokeLinecap="round"
              className="fill-none stroke-cyan-200"
            />
            <path
              d="M35 32 Q39 26 43 32"
              strokeWidth="2.8"
              strokeLinecap="round"
              className="fill-none stroke-cyan-200"
            />
          </>
        ) : mood === "dizzy" ? (
          <>
            <motion.g
              style={{ transformBox: "fill-box", transformOrigin: "center" }}
              animate={still ? undefined : { rotate: 360 }}
              transition={{ duration: 0.7, repeat: Number.POSITIVE_INFINITY, ease: "linear" }}
            >
              <circle
                cx="25"
                cy="31"
                r="4"
                strokeWidth="2"
                className="fill-none stroke-amber-200"
              />
              <circle cx="26.5" cy="30" r="1.4" className="fill-amber-200" />
            </motion.g>
            <motion.g
              style={{ transformBox: "fill-box", transformOrigin: "center" }}
              animate={still ? undefined : { rotate: -360 }}
              transition={{ duration: 0.7, repeat: Number.POSITIVE_INFINITY, ease: "linear" }}
            >
              <circle
                cx="39"
                cy="31"
                r="4"
                strokeWidth="2"
                className="fill-none stroke-amber-200"
              />
              <circle cx="37.5" cy="30" r="1.4" className="fill-amber-200" />
            </motion.g>
          </>
        ) : mood === "sleepy" ? (
          <>
            <path
              d="M21.5 31.5 Q25 34.5 28.5 31.5"
              strokeWidth="2.4"
              strokeLinecap="round"
              className="fill-none stroke-cyan-200/80"
            />
            <path
              d="M35.5 31.5 Q39 34.5 42.5 31.5"
              strokeWidth="2.4"
              strokeLinecap="round"
              className="fill-none stroke-cyan-200/80"
            />
          </>
        ) : mood === "grumpy" ? (
          <>
            <path
              d="M21 27 L29 30"
              strokeWidth="2.4"
              strokeLinecap="round"
              className="fill-none stroke-amber-300"
            />
            <path
              d="M43 27 L35 30"
              strokeWidth="2.4"
              strokeLinecap="round"
              className="fill-none stroke-amber-300"
            />
            <rect x="22.5" y="30.5" width="5.5" height="5" rx="2.5" className="fill-amber-200" />
            <rect x="36" y="30.5" width="5.5" height="5" rx="2.5" className="fill-amber-200" />
          </>
        ) : (
          <>
            <motion.g
              style={{ transformBox: "fill-box", transformOrigin: "center" }}
              animate={{ scaleY: blinking ? 0.12 : 1 }}
              transition={{ duration: 0.09 }}
            >
              <rect x="22" y={eyeY} width="6" height={eyeHeight} rx="3" className="fill-cyan-200" />
              <circle cx="26.2" cy={eyeY + 2} r="1.1" className="fill-white/90" />
            </motion.g>
            <motion.g
              style={{ transformBox: "fill-box", transformOrigin: "center" }}
              animate={{ scaleY: blinking ? 0.12 : 1 }}
              transition={{ duration: 0.09 }}
            >
              <rect x="36" y={eyeY} width="6" height={eyeHeight} rx="3" className="fill-cyan-200" />
              <circle cx="40.2" cy={eyeY + 2} r="1.1" className="fill-white/90" />
            </motion.g>
          </>
        )}
      </g>

      <path
        d={MOUTHS[mood]}
        strokeWidth="2.1"
        strokeLinecap="round"
        className={cn(
          mood === "dizzy" ? "stroke-amber-200" : "stroke-cyan-200",
          mood === "happy" || mood === "excited" || mood === "waiting"
            ? "fill-cyan-200"
            : "fill-none",
        )}
      />

      {mood === "idle" || mood === "happy" || mood === "excited" || mood === "sleepy" ? (
        <>
          <ellipse cx="18.5" cy="42" rx="2.8" ry="1.7" className="fill-pink-400/55" />
          <ellipse cx="45.5" cy="42" rx="2.8" ry="1.7" className="fill-pink-400/55" />
        </>
      ) : null}

      {/* Floating Zzz when sleepy. */}
      {!still && mood === "sleepy" ? (
        <motion.text
          x="49"
          y="16"
          className="fill-cyan-200/80 text-[9px] font-bold"
          animate={{ y: [16, 8, 2], opacity: [0, 1, 0] }}
          transition={{ duration: 2.2, repeat: Number.POSITIVE_INFINITY, ease: "easeOut" }}
        >
          z
        </motion.text>
      ) : null}
    </svg>
  );
}

/** Celebration sparks that burst out of the mascot when an answer is ready. */
function Sparks() {
  const sparks = [
    { x: -30, y: -26, color: "var(--primary)" },
    { x: 30, y: -30, color: "var(--ai)" },
    { x: -36, y: 4, color: "oklch(0.85 0.16 85)" },
    { x: 36, y: 0, color: "oklch(0.8 0.15 160)" },
    { x: 0, y: -42, color: "oklch(0.85 0.16 85)" },
  ];
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {sparks.map((spark, index) => (
        <motion.span
          key={`${spark.x}:${spark.y}`}
          className="absolute top-1/2 left-1/2 size-2 rounded-full"
          style={{ backgroundColor: spark.color }}
          initial={{ x: -4, y: -4, opacity: 0, scale: 0.4 }}
          animate={{ x: spark.x - 4, y: spark.y - 4, opacity: [0, 1, 0], scale: [0.4, 1.2, 0.6] }}
          transition={{ duration: 0.9, delay: index * 0.05, ease: "easeOut" }}
        />
      ))}
    </span>
  );
}

const BUBBLES: Record<Exclude<Mood, "idle" | "sleepy" | "excited">, string> = {
  thinking: "Je réfléchis…",
  happy: "C'est prêt !",
  sad: "Oups, ma réponse a été interrompue.",
  waiting: "J'ai une question pour vous.",
  dizzy: "Whoa, ça tourne !",
  grumpy: "Hé, je travaille !",
};

/**
 * Floating Moudir mascot: a draggable character that reacts to Moudir's work,
 * plus a command card for navigation, quick actions and questions.
 */
export function MoudirMascot({ user }: { user?: MascotUser }) {
  const host = useMascotHost();
  const pathname = host.usePathname();
  const router = host.useRouter();
  const { resolvedTheme, setTheme } = host.useTheme();
  const reduceMotion = useReducedMotion() ?? false;

  const { status, busy, pendingQuestions, activeFilters } = host.chat.useSummary();

  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [calmMode, setCalmMode] = useState(false);
  const [hiddenForSession, setHiddenForSession] = useState(false);
  const [query, setQuery] = useState("");
  const [position, setPosition] = useState<MascotPosition>(DEFAULT_POSITION);
  const [celebrating, setCelebrating] = useState(false);
  const [greeting, setGreeting] = useState(false);
  const [blinking, setBlinking] = useState(false);
  const [dizzy, setDizzy] = useState(false);
  const [grumpy, setGrumpy] = useState(false);
  const [sleepy, setSleepy] = useState(false);
  const [trick, setTrick] = useState<Trick>(null);
  const [customNotice, setCustomNotice] = useState<string | null>(null);
  const [look, setLook] = useState<Look>({ x: 0, y: 0 });
  const squashX = useMotionValue(1);
  const squashY = useMotionValue(1);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const dragControls = useDragControls();
  const draggedRef = useRef(false);
  const wasBusyRef = useRef(false);
  const flingFrameRef = useRef(0);
  const lastActivityRef = useRef(Date.now());
  const shakeRef = useRef({ lastDir: 0, flips: 0, since: 0 });
  const rapidPokeRef = useRef<number[]>([]);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);
  const noticeTimerRef = useRef<number | null>(null);
  const hoverLeaveTimerRef = useRef<number | null>(null);

  const isGuest = user?.isGuest === true;
  const canAsk = !isGuest || (user?.permissions?.includes("useAI") ?? false);
  const canUpload = host.useCanUpload();
  const onMoudirScreen = pathname?.startsWith(MOUDIR_HREF) ?? false;
  const still = reduceMotion || calmMode;

  const showNotice = useCallback((message: string, durationMs = NOTICE_MS) => {
    setCustomNotice(message);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setCustomNotice(null);
      noticeTimerRef.current = null;
    }, durationMs);
  }, []);

  const wakeUp = useCallback(() => {
    lastActivityRef.current = Date.now();
    setSleepy(false);
  }, []);

  const triggerSquash = useCallback(() => {
    if (reduceMotion) {
      return;
    }
    animate(squashX, [1.22, 1], { type: "spring", stiffness: 520, damping: 11 });
    animate(squashY, [0.78, 1], { type: "spring", stiffness: 520, damping: 11 });
  }, [reduceMotion, squashX, squashY]);

  const clearHoverLeave = useCallback(() => {
    if (hoverLeaveTimerRef.current !== null) {
      window.clearTimeout(hoverLeaveTimerRef.current);
      hoverLeaveTimerRef.current = null;
    }
  }, []);

  const triggerTrick = useCallback(
    (nextTrick: Exclude<Trick, null>, durationMs = 1400) => {
      if (reduceMotion) {
        return;
      }
      wakeUp();
      setTrick(nextTrick);
      triggerSquash();
      window.setTimeout(() => {
        setTrick((current) => (current === nextTrick ? null : current));
      }, durationMs);
    },
    [reduceMotion, triggerSquash, wakeUp],
  );

  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const run = useCallback((action: () => void) => {
    setOpen(false);
    setMenuOpen(false);
    action();
  }, []);

  const goTo = useCallback(
    (href: string) =>
      run(() => {
        if (pathname === href) {
          showNotice("Vous êtes déjà sur cette page.");
          return;
        }
        router.push(href);
      }),
    [pathname, router, run, showNotice],
  );

  const ask = useCallback(
    (prompt: string) =>
      run(() => {
        host.chat.setPendingPrompt(prompt);
        router.push(MOUDIR_HREF);
      }),
    [router, run],
  );

  const { dropActive, dragHandlers } = useMascotFileDrop({
    onDropFiles: (files) => {
      wakeUp();
      const result = handleMascotDroppedFiles(files, {
        canUpload,
        canAsk,
        isSupportedImportPath: host.isSupportedImportPath,
        onNavigateUpload: () => goTo(UPLOAD_HREF),
        onAskAboutFile: (prompt) => ask(prompt),
      });
      showNotice(result.message);
      if (result.ok) {
        triggerTrick("hop", 1200);
      } else {
        triggerSquash();
      }
    },
  });

  useDatasetImportCelebration(
    useCallback(
      (datasetName: string) => {
        wakeUp();
        setCelebrating(true);
        showNotice(`Nouvelles données prêtes : ${datasetName}`);
        window.setTimeout(() => setCelebrating(false), HAPPY_MS);
      },
      [showNotice, wakeUp],
    ),
  );

  const scope = useMascotScope();
  const { anomaly, dismiss: dismissAnomaly } = useAnomalyNudge({
    enabled: canAsk && !hiddenForSession,
  });

  const explainScreen = useCallback(() => {
    ask(
      buildScreenContextPrompt({
        pathname,
        datasetName: scope.datasetName,
        periodLabel: scope.periodLabel,
        activeFilters: activeFilters.map((filter) => ({
          field: filter.field,
          value: String(filter.value),
        })),
      }),
    );
  }, [activeFilters, ask, pathname, scope.datasetName, scope.periodLabel]);

  const dictation = useMascotDictation({
    onTranscript: (text) => {
      wakeUp();
      ask(text);
    },
    onError: (message) => {
      showNotice(message);
    },
  });

  const toastLift = useToastAvoidance({
    enabled: mounted && !dragging && !open && !hiddenForSession,
    side: position.side,
    inLowerHalf: mounted
      ? y.get() + MASCOT_SIZE / 2 > window.innerHeight / 2
      : position.yFraction > 0.5,
  });

  const tucked = useAutoTuck({
    enabled: !menuOpen && !dropActive && !hiddenForSession && !dictation.listening,
    hovered,
    open,
    dragging,
    pathname,
  });

  const mood: Mood =
    dropActive || dictation.listening
      ? "excited"
      : busy
        ? "thinking"
        : status === "error"
          ? "sad"
          : pendingQuestions > 0
            ? "waiting"
            : grumpy
              ? "grumpy"
              : dizzy
                ? "dizzy"
                : celebrating
                  ? "happy"
                  : trick === "hop" || trick === "spin"
                    ? "excited"
                    : sleepy
                      ? "sleepy"
                      : "idle";

  const pageSuggestions = useMemo(() => getPageSuggestions(pathname), [pathname]);

  const destinations = host.useDestinations(user);

  // Place the mascot once the viewport is known, say hello once.
  useEffect(() => {
    const initial = readPosition();
    setPosition(initial);
    setCalmMode(readCalmMode());
    const pixels = toPixels(initial);
    x.set(pixels.x);
    y.set(pixels.y);
    setMounted(true);
    const show = window.setTimeout(() => setGreeting(true), 1200);
    const hide = window.setTimeout(() => setGreeting(false), 1200 + GREETING_MS);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [x, y]);

  useEffect(() => {
    if (!mounted) {
      return;
    }
    const onResize = () => {
      const pixels = toPixels(position);
      x.set(pixels.x);
      y.set(pixels.y);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [mounted, position, x, y]);

  // Celebrate when a turn finishes cleanly.
  useEffect(() => {
    if (wasBusyRef.current && status === "idle") {
      setCelebrating(true);
      const timer = window.setTimeout(() => setCelebrating(false), HAPPY_MS);
      wasBusyRef.current = false;
      return () => window.clearTimeout(timer);
    }
    wasBusyRef.current = busy;
    return undefined;
  }, [busy, status]);

  // Natural blinking at irregular intervals.
  useEffect(() => {
    if (reduceMotion) {
      return;
    }
    let timer: number;
    const schedule = () => {
      timer = window.setTimeout(
        () => {
          setBlinking(true);
          window.setTimeout(() => setBlinking(false), 140);
          schedule();
        },
        2400 + Math.random() * 3600,
      );
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [reduceMotion]);

  // Eyes follow the pointer, gently.
  useEffect(() => {
    if (reduceMotion || !mounted) {
      return;
    }
    let frame = 0;
    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const dx = event.clientX - (x.get() + MASCOT_SIZE / 2);
        const dy = event.clientY - (y.get() + MASCOT_SIZE / 2);
        const distance = Math.max(1, Math.hypot(dx, dy));
        const reach = Math.min(1, distance / 240) * 2.2;
        setLook({ x: (dx / distance) * reach, y: (dy / distance) * reach });
      });
    };
    window.addEventListener("pointermove", onMove);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
    };
  }, [mounted, reduceMotion, x, y]);

  // Autonomous idle tricks (hops, spins, waves) and gentle nap after inactivity.
  useEffect(() => {
    if (still || !mounted || open || menuOpen || busy || hiddenForSession) {
      return;
    }
    const tricks: Exclude<Trick, null>[] = ["hop", "wave", "spin", "hop"];
    const interval = window.setInterval(() => {
      const idleFor = Date.now() - lastActivityRef.current;
      if (idleFor >= SLEEP_AFTER_MS) {
        setSleepy(true);
        return;
      }
      if (hovered || dizzy || grumpy || celebrating) {
        return;
      }
      const pick = tricks[Math.floor(Math.random() * tricks.length)] ?? "hop";
      setTrick(pick);
      window.setTimeout(
        () => {
          setTrick((current) => (current === pick ? null : current));
        },
        pick === "spin" ? 1100 : 1450,
      );
    }, 11_000);
    return () => window.clearInterval(interval);
  }, [busy, celebrating, dizzy, grumpy, hiddenForSession, hovered, menuOpen, mounted, open, still]);

  // Cancel any in-flight bounce simulation and timers on unmount.
  useEffect(
    () => () => {
      cancelAnimationFrame(flingFrameRef.current);
      clearLongPress();
      clearHoverLeave();
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    },
    [clearHoverLeave, clearLongPress],
  );

  // Ctrl/⌘+J summons Moudir (even if hidden for the session) and toggles the card.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "j") {
        event.preventDefault();
        wakeUp();
        setHiddenForSession(false);
        setMenuOpen(false);
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [wakeUp]);

  useEffect(() => {
    if (!open) {
      setQuery("");
    }
  }, [open]);

  const snap = useCallback(() => {
    const next = toPosition(x.get(), y.get());
    const pixels = toPixels(next);
    const spring = reduceMotion
      ? { duration: 0 }
      : { type: "spring" as const, stiffness: 360, damping: 18, mass: 0.9 };
    animate(x, pixels.x, spring);
    animate(y, pixels.y, spring);
    setPosition(next);
    writePosition(next);
    triggerSquash();
  }, [reduceMotion, triggerSquash, x, y]);

  // Gemmy-style fling physics: toss Moudir and let it bounce off all four edges
  // before settling springily onto the nearest side.
  const handleDrag = useCallback(
    (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      if (Math.hypot(info.offset.x, info.offset.y) > 4) {
        draggedRef.current = true;
      }
      if (reduceMotion) {
        return;
      }
      const now = Date.now();
      const vx = info.velocity.x;
      if (Math.abs(vx) > 280) {
        const dir = Math.sign(vx);
        const tracker = shakeRef.current;
        if (now - tracker.since > 900) {
          tracker.flips = 0;
          tracker.since = now;
        }
        if (tracker.lastDir !== 0 && dir !== tracker.lastDir) {
          tracker.flips += 1;
          if (tracker.flips >= 4) {
            tracker.flips = 0;
            setDizzy(true);
            window.setTimeout(() => setDizzy(false), DIZZY_MS);
          }
        }
        tracker.lastDir = dir;
      }
    },
    [reduceMotion],
  );

  const handleDragEnd = useCallback(
    (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      setDragging(false);
      wakeUp();
      cancelAnimationFrame(flingFrameRef.current);
      const speed = Math.hypot(info.velocity.x, info.velocity.y);
      if (reduceMotion || speed < FLING_THRESHOLD) {
        snap();
        return;
      }
      let px = x.get();
      let py = y.get();
      let vx = Math.max(-1800, Math.min(1800, info.velocity.x));
      let vy = Math.max(-1800, Math.min(1800, info.velocity.y));
      let lastTime = performance.now();
      let bounces = 0;

      const step = (now: number) => {
        const dt = Math.min(0.032, (now - lastTime) / 1000);
        lastTime = now;

        const minX = EDGE_GAP;
        const maxX = Math.max(EDGE_GAP, window.innerWidth - MASCOT_SIZE - EDGE_GAP);
        const { minY, maxY } = verticalRange();

        vy += 980 * dt;
        px += vx * dt;
        py += vy * dt;
        vx *= 0.985 ** (dt * 60);
        vy *= 0.985 ** (dt * 60);

        let hitWall = false;
        if (px <= minX) {
          px = minX;
          vx = Math.abs(vx) * 0.74;
          hitWall = true;
        } else if (px >= maxX) {
          px = maxX;
          vx = -Math.abs(vx) * 0.74;
          hitWall = true;
        }
        if (py <= minY) {
          py = minY;
          vy = Math.abs(vy) * 0.74;
          hitWall = true;
        } else if (py >= maxY) {
          py = maxY;
          vy = -Math.abs(vy) * 0.72;
          vx *= 0.9;
          hitWall = true;
        }

        if (hitWall) {
          bounces += 1;
          triggerSquash();
        }

        x.set(px);
        y.set(py);

        const settled = (Math.abs(vx) < 75 && Math.abs(vy) < 110 && py >= maxY - 2) || bounces >= 6;
        if (settled) {
          snap();
          return;
        }
        flingFrameRef.current = requestAnimationFrame(step);
      };

      flingFrameRef.current = requestAnimationFrame(step);
    },
    [reduceMotion, snap, triggerSquash, wakeUp, x, y],
  );

  if (!mounted) {
    return null;
  }

  const activeAnomaly =
    !busy &&
    !open &&
    !menuOpen &&
    !dropActive &&
    !customNotice &&
    !dictation.listening &&
    pendingQuestions === 0
      ? anomaly
      : null;

  const bubbleText = dictation.listening
    ? dictation.interimText || "Je vous écoute…"
    : dropActive
      ? "Déposez pour importer !"
      : customNotice
        ? customNotice
        : mood === "thinking" ||
            mood === "happy" ||
            mood === "sad" ||
            mood === "waiting" ||
            mood === "dizzy" ||
            mood === "grumpy"
          ? BUBBLES[mood]
          : activeAnomaly
            ? activeAnomaly.title
            : greeting
              ? "Bonjour ! Je suis Moudir."
              : hovered
                ? "Besoin d'aide ?"
                : null;
  // On the chat screen the answer is already in view; elsewhere the bubble
  // takes the user to it.
  const bubbleOpensChat =
    !onMoudirScreen &&
    !customNotice &&
    !dropActive &&
    !dictation.listening &&
    !activeAnomaly &&
    (mood === "happy" || mood === "sad" || mood === "waiting");
  const showGlance =
    !open &&
    !menuOpen &&
    !dropActive &&
    !dictation.listening &&
    hovered &&
    ((busy && !onMoudirScreen) || pendingQuestions > 0);
  const showBubble =
    !showGlance &&
    !menuOpen &&
    bubbleText !== null &&
    !open &&
    !(onMoudirScreen && mood === "thinking" && !customNotice);

  const bodyAnimation = still
    ? {}
    : trick === "spin"
      ? { y: [0, -18, 0], rotate: [0, 360], scaleX: [1, 0.92, 1.1, 1], scaleY: [1, 1.1, 0.9, 1] }
      : trick === "hop" || dropActive
        ? {
            y: [0, -20, 0, -11, 0],
            scaleX: [1, 0.9, 1.12, 0.94, 1.06, 1],
            scaleY: [1, 1.12, 0.88, 1.08, 0.94, 1],
            rotate: [0, -5, 0, 5, 0],
          }
        : mood === "grumpy"
          ? { x: [-3, 3, -3, 3, 0], y: 0, rotate: [-4, 4, 0] }
          : mood === "dizzy"
            ? { rotate: [-12, 12, -10, 10, 0], y: [0, -3, 0] }
            : mood === "thinking"
              ? {
                  y: [0, -8, 0],
                  rotate: [-5, 5, -5],
                  scaleX: [1, 0.95, 1.05, 1],
                  scaleY: [1, 1.05, 0.95, 1],
                }
              : mood === "happy"
                ? {
                    y: [0, -22, 0, -12, 0],
                    scaleX: [1, 0.9, 1.14, 0.94, 1],
                    scaleY: [1, 1.12, 0.86, 1.08, 1],
                    rotate: 0,
                  }
                : mood === "sad"
                  ? { y: 3, rotate: -6, scaleX: 1.04, scaleY: 0.95 }
                  : mood === "waiting"
                    ? {
                        y: [0, -12, 0, -5, 0],
                        scaleX: [1, 0.93, 1.08, 1],
                        scaleY: [1, 1.08, 0.92, 1],
                        rotate: [0, 4, -4, 0],
                      }
                    : mood === "sleepy"
                      ? { y: [0, 2, 0], scaleX: [1, 1.04, 1], scaleY: [1, 0.96, 1], rotate: 0 }
                      : {
                          // Lively elastic idle bounce with landing squash-and-stretch.
                          y: [0, -11, 0, -4, 0],
                          scaleX: [1, 0.93, 1.08, 0.97, 1],
                          scaleY: [1, 1.08, 0.91, 1.03, 1],
                          rotate: [0, -2, 0, 2, 0],
                        };

  const bodyTransition =
    trick === "spin"
      ? { duration: 0.95, ease: "easeInOut" as const }
      : trick === "hop" || mood === "happy"
        ? { duration: 0.95, ease: "easeOut" as const }
        : mood === "grumpy"
          ? { duration: 0.45, repeat: 2, ease: "easeInOut" as const }
          : mood === "sad"
            ? { type: "spring" as const, stiffness: 120, damping: 12 }
            : {
                duration:
                  mood === "dizzy"
                    ? 0.65
                    : mood === "thinking"
                      ? 1.1
                      : mood === "waiting"
                        ? 1.05
                        : mood === "sleepy"
                          ? 3.2
                          : 1.9,
                repeat: Number.POSITIVE_INFINITY,
                ease: "easeInOut" as const,
              };

  const shadowAnimation = still
    ? {}
    : mood === "sleepy" || mood === "sad"
      ? { scaleX: 1.06, opacity: 0.32 }
      : { scaleX: [1, 0.68, 1.08, 0.86, 1], opacity: [0.3, 0.14, 0.34, 0.22, 0.3] };

  const moodLabel =
    mood === "thinking" ||
    mood === "happy" ||
    mood === "sad" ||
    mood === "waiting" ||
    mood === "dizzy" ||
    mood === "grumpy"
      ? `, ${BUBBLES[mood].replace(/[.…!]+$/, "").toLowerCase()}`
      : "";

  const tuckShift = tucked
    ? position.side === "right"
      ? Math.round(MASCOT_SIZE * 0.52)
      : -Math.round(MASCOT_SIZE * 0.52)
    : 0;

  const trimmed = query.trim();
  const mascotX = x.get();
  const mascotY = y.get();
  const inLowerHalf = mascotY + MASCOT_SIZE / 2 > window.innerHeight / 2;
  const narrow = window.innerWidth < PANEL_WIDTH + MASCOT_SIZE + EDGE_GAP * 3;
  const panelStyle: React.CSSProperties = {
    width: `min(${PANEL_WIDTH}px, calc(100vw - ${EDGE_GAP * 2}px))`,
    maxHeight: `calc(100vh - ${EDGE_GAP * 2}px)`,
    ...(narrow
      ? { left: EDGE_GAP }
      : position.side === "right"
        ? { right: Math.max(EDGE_GAP, window.innerWidth - mascotX + 12) }
        : { left: Math.max(EDGE_GAP, mascotX + MASCOT_SIZE + 12) }),
    ...(inLowerHalf
      ? { bottom: Math.max(EDGE_GAP, window.innerHeight - mascotY - MASCOT_SIZE) }
      : { top: Math.max(EDGE_GAP, mascotY) }),
  };

  return createPortal(
    <>
      {!hiddenForSession ? (
        <motion.div
          className="fixed top-0 left-0 z-[65]"
          style={{ x, y, width: MASCOT_SIZE, height: MASCOT_SIZE }}
          drag
          dragListener={false}
          dragControls={dragControls}
          dragMomentum={false}
          dragElastic={0}
          onDragStart={() => {
            cancelAnimationFrame(flingFrameRef.current);
            clearLongPress();
            clearHoverLeave();
            draggedRef.current = false;
            setDragging(true);
            setMenuOpen(false);
            wakeUp();
            setHovered(false);
          }}
          onDrag={handleDrag}
          onDragEnd={handleDragEnd}
          whileDrag={reduceMotion ? undefined : { scale: 1.12, rotate: 9 }}
          onMouseEnter={() => {
            clearHoverLeave();
            wakeUp();
            setHovered(true);
          }}
          onMouseLeave={() => {
            clearHoverLeave();
            hoverLeaveTimerRef.current = window.setTimeout(() => {
              setHovered(false);
              hoverLeaveTimerRef.current = null;
            }, HOVER_LEAVE_MS);
          }}
          {...dragHandlers}
        >
          <motion.div
            className="relative size-full"
            animate={{ x: tuckShift, y: toastLift, opacity: tucked ? 0.68 : 1 }}
            transition={
              reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 320, damping: 26 }
            }
          >
            {/* Grounded shadow that shrinks and softens as Moudir bounces up. */}
            <motion.span
              aria-hidden
              className="pointer-events-none absolute -bottom-1 left-1/2 h-2.5 w-10 -translate-x-1/2 rounded-full bg-black/35 blur-[2px]"
              animate={shadowAnimation}
              transition={bodyTransition}
            />

            {/* Subtle spinning progress ring while local model weights load, or pulsing ring while dictating. */}
            {status === "loading-model" ? (
              <motion.svg
                aria-hidden
                viewBox="0 0 80 80"
                className="pointer-events-none absolute -inset-1.5 size-[calc(100%+12px)]"
                animate={reduceMotion ? undefined : { rotate: 360 }}
                transition={{ duration: 1.4, repeat: Number.POSITIVE_INFINITY, ease: "linear" }}
              >
                <circle
                  cx="40"
                  cy="40"
                  r="36"
                  fill="none"
                  stroke="var(--primary)"
                  strokeWidth="2.5"
                  strokeDasharray="64 160"
                  strokeLinecap="round"
                  opacity="0.85"
                />
              </motion.svg>
            ) : dictation.listening ? (
              <motion.span
                aria-hidden
                className="pointer-events-none absolute -inset-1.5 rounded-full border-2 border-rose-400/80"
                animate={
                  reduceMotion ? undefined : { scale: [1, 1.14, 1], opacity: [0.85, 0.35, 0.85] }
                }
                transition={{ duration: 1, repeat: Number.POSITIVE_INFINITY, ease: "easeInOut" }}
              />
            ) : null}

            <motion.button
              type="button"
              aria-label={`Moudir${moodLabel}. ${open ? "Fermer" : "Ouvrir"} le copilote (Ctrl+J)`}
              aria-expanded={open}
              aria-haspopup="dialog"
              className={cn(
                "relative size-full cursor-grab touch-none rounded-full outline-none focus-visible:ring-4 focus-visible:ring-ring/50 active:cursor-grabbing",
                dropActive && "ring-4 ring-primary/70 ring-offset-2 ring-offset-background",
              )}
              onPointerDown={(event) => {
                if (event.button === 2) {
                  return;
                }
                longPressedRef.current = false;
                clearLongPress();
                longPressTimerRef.current = window.setTimeout(() => {
                  longPressedRef.current = true;
                  setOpen(false);
                  setMenuOpen(true);
                }, LONG_PRESS_MS);
                dragControls.start(event);
              }}
              onPointerUp={clearLongPress}
              onPointerCancel={clearLongPress}
              onContextMenu={(event) => {
                event.preventDefault();
                clearLongPress();
                wakeUp();
                setOpen(false);
                setMenuOpen((value) => !value);
              }}
              onClick={() => {
                if (draggedRef.current) {
                  draggedRef.current = false;
                  return;
                }
                if (longPressedRef.current) {
                  longPressedRef.current = false;
                  return;
                }
                if (dictation.listening) {
                  dictation.stop();
                  return;
                }
                wakeUp();
                setMenuOpen(false);

                // Track 5 rapid pokes within 1.8s → playful brief grumpy reaction.
                const now = Date.now();
                rapidPokeRef.current = [...rapidPokeRef.current.filter((t) => now - t < 1800), now];
                if (rapidPokeRef.current.length >= 5) {
                  rapidPokeRef.current = [];
                  setGrumpy(true);
                  triggerSquash();
                  window.setTimeout(() => setGrumpy(false), GRUMPY_MS);
                  return;
                }

                triggerSquash();
                setOpen((value) => !value);
              }}
              onDoubleClick={() => {
                triggerTrick("spin", 1000);
              }}
              onHoverStart={() => {
                if (!still) {
                  triggerSquash();
                }
              }}
            >
              <motion.span className="block size-full" style={{ scaleX: squashX, scaleY: squashY }}>
                <motion.span
                  className="block size-full"
                  animate={bodyAnimation}
                  transition={bodyTransition}
                  style={{ originY: 1 }}
                >
                  <MascotFigure
                    mood={mood}
                    look={look}
                    blinking={blinking}
                    still={still}
                    waving={trick === "wave" || dropActive}
                  />
                </motion.span>
              </motion.span>
              {pendingQuestions > 0 ? (
                <span className="absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full border-2 border-background bg-amber-500 px-1 text-[11px] font-semibold text-black">
                  {pendingQuestions}
                </span>
              ) : activeAnomaly ? (
                <span
                  aria-hidden
                  className="absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-background bg-amber-400"
                />
              ) : null}
            </motion.button>

            <AnimatePresence>
              {(mood === "happy" || trick === "hop" || trick === "spin") && !reduceMotion ? (
                <Sparks key={`sparks-${trick ?? mood}`} />
              ) : null}
            </AnimatePresence>

            <AnimatePresence>
              {showGlance ? (
                <host.chat.GlanceCard
                  key="glance"
                  side={position.side}
                  scopeLabel={scope.scopeLabel}
                  onOpenChat={() => goTo(MOUDIR_HREF)}
                  onAnswered={() => showNotice("Réponse envoyée à Moudir !")}
                />
              ) : null}
            </AnimatePresence>

            <AnimatePresence>
              {menuOpen ? (
                <MoudirQuickMenu
                  key="quick-menu"
                  side={position.side}
                  inLowerHalf={inLowerHalf}
                  canAsk={canAsk}
                  calmMode={calmMode}
                  onSummarizePage={() => ask(getPageSummaryPrompt(pathname))}
                  onExplainScreen={explainScreen}
                  canDictate={dictation.supported}
                  listening={dictation.listening}
                  onToggleDictation={() => {
                    setMenuOpen(false);
                    dictation.toggle();
                  }}
                  onNewConversation={() =>
                    run(() => {
                      host.chat.newConversation();
                      router.push(MOUDIR_HREF);
                    })
                  }
                  onDoTrick={() => {
                    setMenuOpen(false);
                    triggerTrick("spin", 1000);
                  }}
                  onToggleCalmMode={() => {
                    setCalmMode((prev) => {
                      const next = !prev;
                      writeCalmMode(next);
                      showNotice(next ? "Mode calme activé" : "Rebonds réactivés !");
                      return next;
                    });
                    setMenuOpen(false);
                  }}
                  onHideSession={() => {
                    setMenuOpen(false);
                    setOpen(false);
                    setHiddenForSession(true);
                  }}
                  onClose={() => setMenuOpen(false)}
                />
              ) : null}
            </AnimatePresence>

            <AnimatePresence>
              {showBubble ? (
                <motion.div
                  key={bubbleText}
                  role="status"
                  aria-live="polite"
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.6, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ type: "spring", stiffness: 420, damping: 26 }}
                  style={{ originX: position.side === "right" ? 1 : 0, originY: 1 }}
                  className={cn(
                    "absolute bottom-[70%] w-max max-w-[220px]",
                    position.side === "right" ? "right-[78%]" : "left-[78%]",
                  )}
                >
                  {activeAnomaly ? (
                    <div
                      className={cn(
                        "flex items-start gap-2 rounded-2xl border border-amber-400/50 bg-popover/95 px-3 py-2 text-left text-sm text-popover-foreground shadow-xl backdrop-blur",
                        position.side === "right" ? "rounded-br-md" : "rounded-bl-md",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          dismissAnomaly();
                          ask(activeAnomaly.prompt);
                        }}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <span className="block text-xs font-medium text-foreground">
                          {activeAnomaly.title}
                        </span>
                        <span className="mt-0.5 block text-[11px] font-medium text-amber-400">
                          Analyser avec Moudir
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label="Ignorer cette alerte"
                        onClick={dismissAnomaly}
                        className="rounded-md p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ) : bubbleOpensChat ? (
                    <button
                      type="button"
                      onClick={() => router.push(MOUDIR_HREF)}
                      className={cn(
                        "block cursor-pointer rounded-2xl border border-border/70 bg-popover/95 px-3.5 py-2 text-left text-sm text-popover-foreground shadow-xl backdrop-blur transition-colors hover:border-primary/40",
                        position.side === "right" ? "rounded-br-md" : "rounded-bl-md",
                      )}
                    >
                      {bubbleText}
                      <span className="mt-0.5 block text-xs font-medium text-primary">
                        {mood === "happy" ? "Voir la réponse" : "Ouvrir Moudir"}
                      </span>
                    </button>
                  ) : (
                    <p
                      className={cn(
                        "pointer-events-none rounded-2xl border border-border/70 bg-popover/95 px-3.5 py-2 text-sm text-popover-foreground shadow-xl backdrop-blur",
                        position.side === "right" ? "rounded-br-md" : "rounded-bl-md",
                      )}
                    >
                      {mood === "thinking" ? (
                        <span className="inline-flex items-center gap-1.5">
                          {bubbleText}
                          <span className="inline-flex gap-0.5">
                            {[0, 1, 2].map((dot) => (
                              <motion.span
                                key={dot}
                                className="size-1 rounded-full bg-muted-foreground"
                                animate={reduceMotion ? undefined : { opacity: [0.3, 1, 0.3] }}
                                transition={{
                                  duration: 1,
                                  repeat: Number.POSITIVE_INFINITY,
                                  delay: dot * 0.18,
                                }}
                              />
                            ))}
                          </span>
                        </span>
                      ) : (
                        <>
                          {bubbleText}
                          {hovered && mood === "idle" && !greeting && !customNotice ? (
                            <kbd className="ml-1.5 rounded border border-border bg-muted px-1 font-mono text-[10px] text-muted-foreground">
                              Ctrl J
                            </kbd>
                          ) : null}
                        </>
                      )}
                    </p>
                  )}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      ) : null}

      <AnimatePresence>
        {open ? (
          <>
            <motion.div
              aria-hidden
              className="fixed inset-0 z-[60] bg-background/30 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.div
              role="dialog"
              aria-label="Moudir, votre copilote"
              className="fixed z-[70] flex flex-col overflow-hidden rounded-3xl border border-border/70 bg-popover/95 text-popover-foreground shadow-2xl backdrop-blur-xl"
              style={{
                ...panelStyle,
                transformOrigin: `${position.side === "right" ? "right" : "left"} ${inLowerHalf ? "bottom" : "top"}`,
              }}
              initial={
                reduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.9, y: inLowerHalf ? 12 : -12 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
              transition={
                reduceMotion ? { duration: 0.1 } : { type: "spring", stiffness: 380, damping: 30 }
              }
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  setOpen(false);
                }
              }}
            >
              <div className="flex items-center gap-3 px-5 pt-5 pb-3">
                <span className="size-11 shrink-0">
                  <MascotFigure mood={mood} look={{ x: 0, y: 0 }} blinking={false} still />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">Moudir</p>
                  <p className="text-xs text-muted-foreground">
                    {busy
                      ? "Je termine une réponse…"
                      : "Où voulez-vous aller, que voulez-vous savoir ?"}
                  </p>
                  {scope.scopeLabel ? (
                    <p className="mt-1 inline-block max-w-full truncate rounded-full bg-muted/70 px-2 py-0.5 text-[11px] text-muted-foreground">
                      {scope.scopeLabel}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  aria-label="Fermer"
                  onClick={() => setOpen(false)}
                  className="cursor-pointer rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:scale-95"
                >
                  <X className="size-4" />
                </button>
              </div>

              <Command className="min-h-0 flex-1 bg-transparent" loop>
                <div className="px-3">
                  <CommandInput
                    autoFocus
                    value={query}
                    onValueChange={setQuery}
                    placeholder={canAsk ? "Tapez une page ou une question…" : "Tapez une page…"}
                    className="text-base"
                  />
                </div>
                <CommandList className="min-h-0 flex-1 max-h-[min(360px,50vh)] px-2 pb-2">
                  {canAsk ? null : <CommandEmpty>Aucune page ne correspond.</CommandEmpty>}

                  {canAsk && trimmed ? (
                    <CommandGroup forceMount heading="Demander à Moudir">
                      <CommandItem
                        forceMount
                        value={`ask ${trimmed}`}
                        onSelect={() => ask(trimmed)}
                        className="cursor-pointer gap-3 rounded-xl py-2.5"
                      >
                        <Sparkles className="text-primary" />
                        <span className="min-w-0 flex-1 truncate">« {trimmed} »</span>
                        <ArrowRight className="text-muted-foreground" />
                      </CommandItem>
                    </CommandGroup>
                  ) : null}

                  {canAsk && !trimmed ? (
                    <CommandGroup heading="Suggestions">
                      <CommandItem
                        value="expliquer cet écran contexte"
                        onSelect={explainScreen}
                        className="cursor-pointer gap-3 rounded-xl py-2.5"
                      >
                        <Eye className="text-primary" />
                        Expliquer ce que je vois
                      </CommandItem>
                      {pageSuggestions.map((suggestion) => (
                        <CommandItem
                          key={suggestion.label}
                          value={`ask ${suggestion.label}`}
                          onSelect={() => ask(suggestion.prompt)}
                          className="cursor-pointer gap-3 rounded-xl py-2.5"
                        >
                          <Sparkles className="text-primary" />
                          {suggestion.label}
                        </CommandItem>
                      ))}
                      <CommandItem
                        value="nouvelle conversation"
                        onSelect={() =>
                          run(() => {
                            host.chat.newConversation();
                            router.push(MOUDIR_HREF);
                          })
                        }
                        className="cursor-pointer gap-3 rounded-xl py-2.5"
                      >
                        <MessageCirclePlus />
                        Nouvelle conversation
                      </CommandItem>
                    </CommandGroup>
                  ) : null}

                  {!trimmed && scope.datasets.length > 1 ? (
                    <CommandGroup heading="Jeu de données actif">
                      {scope.datasets.slice(0, 5).map((ds) => (
                        <CommandItem
                          key={ds.id}
                          value={`dataset ${ds.name}`}
                          onSelect={() =>
                            run(() => {
                              scope.selectDataset(ds.id);
                              showNotice(`Jeu de données : ${ds.name}`);
                            })
                          }
                          className="cursor-pointer gap-3 rounded-xl py-2"
                        >
                          <Database className="text-primary" />
                          <span className="min-w-0 flex-1 truncate">{ds.name}</span>
                          {ds.id === scope.datasetId ? (
                            <span className="text-[11px] text-muted-foreground">Actif</span>
                          ) : null}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  ) : null}

                  <CommandGroup heading="Aller à">
                    {destinations.map((item) => {
                      const Icon = item.icon;
                      const current = pathname === item.href;
                      return (
                        <CommandItem
                          key={item.href}
                          value={`${item.title} ${item.description}`}
                          keywords={item.keywords}
                          onSelect={() => goTo(item.href)}
                          className="cursor-pointer gap-3 rounded-xl py-2"
                        >
                          <Icon />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{item.title}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {item.description}
                            </span>
                          </span>
                          {current ? (
                            <span className="text-[11px] text-muted-foreground">Ici</span>
                          ) : null}
                        </CommandItem>
                      );
                    })}
                  </CommandGroup>

                  <CommandGroup heading="Réglages rapides">
                    <CommandItem
                      value="thème clair sombre theme dark light"
                      onSelect={() =>
                        run(() => setTheme(resolvedTheme === "dark" ? "light" : "dark"))
                      }
                      className="cursor-pointer gap-3 rounded-xl py-2.5"
                    >
                      {resolvedTheme === "dark" ? <Sun /> : <Moon />}
                      {resolvedTheme === "dark"
                        ? "Passer en thème clair"
                        : "Passer en thème sombre"}
                    </CommandItem>
                  </CommandGroup>
                </CommandList>
              </Command>

              <div className="flex items-center justify-between border-t border-border/60 px-5 py-2.5 text-[11px] text-muted-foreground">
                <span>↵ pour valider · Échap pour fermer</span>
                <span>Lancez ou glissez Moudir où vous voulez</span>
              </div>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>
    </>,
    document.body,
  );
}
