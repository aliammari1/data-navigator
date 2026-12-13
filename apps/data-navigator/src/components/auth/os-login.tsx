import {
  ArrowBigUp,
  Check,
  Clock,
  Eye,
  EyeOff,
  Info,
  Lock,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sun,
  UserRound,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useAnimate } from "motion/react";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  login as authIpcLogin,
  logout as authIpcLogout,
  signUp as authIpcSignUp,
  getAuthDbStatus,
  getOwnerInfo,
  recoverAuthKey,
  retryLocalVault,
} from "@/adapters/auth/auth-ipc-client";
import { type RuntimeMode, setLocalRuntimeMode, setRuntimeMode } from "@/adapters/runtime-mode";
import { scorePassword } from "@/components/auth/password-strength";
import { useAppTheme } from "@/hooks/use-app-theme";

/* ─── Theme tokens ──────────────────────────────────────────────────────── */

const DARK = {
  pageBg: "radial-gradient(ellipse 150% 80% at 50% 0%, #131c32 0%, #0d1117 60%)",
  text: "#e5eaf3",
  textSub: "#7a8394",
  textMuted: "#3b4556",
  inputBg: "rgba(255,255,255,0.045)",
  inputBorder: "rgba(255,255,255,0.09)",
  inputText: "#e5eaf3",
  inputPH: "#38435a",
  cardBg: "rgba(255,255,255,0.035)",
  cardBorder: "rgba(255,255,255,0.075)",
  cardShadow: "0 0 0 1px rgba(255,255,255,0.06)",
  toggleBg: "rgba(255,255,255,0.07)",
  errColor: "#f87171",
  avaShadow: "0 0 0 4px rgba(47,107,255,0.18), 0 8px 30px rgba(47,107,255,0.22)",
  linkColor: "#3b4556",
  linkHover: "#7a8394",
};

const LIGHT = {
  pageBg: "radial-gradient(ellipse 150% 80% at 50% 0%, #d9e5ff 0%, #eceff5 55%)",
  text: "#18202e",
  textSub: "#586070",
  textMuted: "#9aa3b0",
  inputBg: "#ffffff",
  inputBorder: "#d8dde8",
  inputText: "#18202e",
  inputPH: "#9aa3b0",
  cardBg: "#ffffff",
  cardBorder: "#e0e5ef",
  cardShadow: "0 4px 28px rgba(0,0,0,0.07), 0 1px 4px rgba(0,0,0,0.04)",
  toggleBg: "rgba(0,0,0,0.07)",
  errColor: "#dc2626",
  avaShadow: "0 0 0 4px rgba(47,107,255,0.12), 0 8px 24px rgba(47,107,255,0.18)",
  linkColor: "#9aa3b0",
  linkHover: "#586070",
};

/* ─── localStorage ──────────────────────────────────────────────────────── */

const USER_KEY = "dn.auth.user";
interface StoredUser {
  email: string;
  name: string;
}

function readUser(): StoredUser | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(localStorage.getItem(USER_KEY) ?? "null");
    return typeof parsed?.email === "string" && typeof parsed?.name === "string" ? parsed : null;
  } catch {
    return null;
  }
}
// The remembered-user hint is a convenience: storage can be full or blocked, and that must never
// turn a successful sign-in into an error.
function saveUser(u: StoredUser) {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(u));
  } catch {
    // best-effort
  }
}
function dropUser() {
  try {
    localStorage.removeItem(USER_KEY);
  } catch {
    // best-effort
  }
}
function initials(n: string) {
  const parts = n.trim().split(/\s+/);
  return parts.length >= 2
    ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
    : n.slice(0, 2).toUpperCase();
}

/* ─── Clock ─────────────────────────────────────────────────────────────── */

function useClock() {
  const [c, setC] = useState({ h: "", m: "", date: "", greeting: "" });
  useEffect(() => {
    const tick = () => {
      const d = new Date(),
        h = d.getHours();
      const raw = d.toLocaleDateString(undefined, {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
      setC({
        h: String(h).padStart(2, "0"),
        m: String(d.getMinutes()).padStart(2, "0"),
        date: raw.charAt(0).toUpperCase() + raw.slice(1),
        greeting: h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening",
      });
    };
    tick();
    const id = setInterval(tick, 10_000);
    return () => clearInterval(id);
  }, []);
  return c;
}

/* ─── Spinner ───────────────────────────────────────────────────────────── */

function Spin() {
  return (
    <span
      aria-hidden
      className="inline-block size-[18px] shrink-0 animate-spin rounded-full
                 border-2 border-white/20 border-t-white"
    />
  );
}

/* ─── OsLogin ───────────────────────────────────────────────────────────── */

type Mode = "boot" | "lock" | "setup";
type Submit = "idle" | "pending" | "success";

function LaunchModeSelector({
  value,
  onChange,
  dark,
}: {
  value: RuntimeMode;
  onChange: (mode: RuntimeMode) => void;
  dark: boolean;
}) {
  return (
    <div className="space-y-2.5">
      <p
        className={`text-xs font-semibold uppercase tracking-wide ${dark ? "text-slate-400" : "text-slate-600"}`}
      >
        Workspace mode
      </p>
      <div role="group" aria-label="Workspace mode" className="grid grid-cols-2 gap-2.5">
        {[
          {
            mode: "offline" as const,
            icon: WifiOff,
            title: "Offline",
            detail: "This device only",
          },
          {
            mode: "online" as const,
            icon: Wifi,
            title: "Online",
            detail: "Local network sharing",
          },
        ].map((option) => {
          const Icon = option.icon;
          const selected = value === option.mode;
          return (
            <button
              key={option.mode}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.mode)}
              className={`rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                selected
                  ? "border-blue-500 bg-blue-500/10"
                  : dark
                    ? "border-white/10 bg-white/[0.03] hover:bg-white/[0.07]"
                    : "border-slate-200 bg-white hover:bg-blue-50"
              }`}
            >
              <Icon
                className={`mb-2 size-4 ${selected ? "text-blue-500" : dark ? "text-slate-400" : "text-slate-500"}`}
              />
              <span
                className={`block text-sm font-semibold ${dark ? "text-slate-100" : "text-slate-900"}`}
              >
                {option.title}
              </span>
              <span
                className={`mt-0.5 block text-[11px] ${dark ? "text-slate-400" : "text-slate-600"}`}
              >
                {option.detail}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const REDIRECT_PROBE_ORIGIN = "https://redirect-validation.invalid";

function sanitizeRedirect(raw: string | undefined): string {
  if (!raw) return "/dashboard";
  try {
    // Parsing normalizes tabs and backslashes, so check the resolved origin, not just the prefix.
    const target = new URL(raw, REDIRECT_PROBE_ORIGIN);
    return raw.startsWith("/") && !raw.startsWith("//") && target.origin === REDIRECT_PROBE_ORIGIN
      ? raw
      : "/dashboard";
  } catch {
    return "/dashboard";
  }
}

interface OsLoginProps {
  /** Why the user landed on the login screen, from the validated `/login` search params. */
  reason?: "expired" | "locked";
  /** Requested post-login path; only same-origin paths are honored. */
  redirect?: string;
}

/**
 * Desktop-style login and owner setup screen.
 */
export function OsLogin({ reason, redirect }: OsLoginProps) {
  const redirectTo = sanitizeRedirect(redirect);
  const clock = useClock();
  const [launchMode, setLaunchMode] = useState<RuntimeMode>("offline");
  const [hasRuntime, setHasRuntime] = useState(false);

  useEffect(() => {
    // The native mode switch is refused while locked; this only resets the
    // renderer copy. The chosen mode is applied natively after sign-in.
    setLocalRuntimeMode("offline");
    setLaunchMode("offline");
    const bridge = (window as Window & { desktopRuntime?: { getMode: () => Promise<RuntimeMode> } })
      .desktopRuntime;
    setHasRuntime(Boolean(bridge));
  }, []);

  const onLaunchModeChange = (mode: RuntimeMode) => {
    setLaunchMode(mode);
    // Applied natively after sign-in: the backend refuses mode changes while locked.
    setLocalRuntimeMode(mode);
  };

  const applyLaunchMode = async () => {
    await setRuntimeMode(launchMode);
  };

  /* ── theme toggle — synced to the global ThemeProvider ── */
  const { resolvedTheme, setTheme } = useAppTheme();
  const isDark = resolvedTheme === "dark";
  const T = isDark ? DARK : LIGHT;

  /* ── boot → resolve mode ── */
  const [mode, setMode] = useState<Mode>("boot");
  const [stored, setStored] = useState<StoredUser | null>(null);
  const [dbLocked, setDbLocked] = useState<string | null>(null);
  const [dbRetry, setDbRetry] = useState<"idle" | "pending">("idle");
  const [recoveryKey, setRecoveryKey] = useState("");
  const [recoverErr, setRecoverErr] = useState("");
  const [recoverSt, setRecoverSt] = useState<"idle" | "pending">("idle");
  const probeOwner = useCallback(async (isActive: () => boolean = () => true) => {
    const ownerInfo = await getOwnerInfo();
    const u = readUser();
    if (!isActive()) return;
    if (ownerInfo.unavailable) {
      // The owner lookup failed (server/database error). Never fall through to account
      // creation: an existing owner would be told to register again.
      if (u) setStored(u);
      const status = await getAuthDbStatus();
      if (!isActive()) return;
      const locked = status && status !== "ready" ? status.replace(/^locked:\s*/, "") : null;
      setDbLocked(locked);
      setLockErr(
        locked ?? "Could not reach the local account database. Restart the app and try again.",
      );
      setMode("lock");
      return;
    }
    if (ownerInfo.exists && ownerInfo.email) {
      const admin: StoredUser = {
        email: ownerInfo.email,
        name: ownerInfo.name || "Administrator",
      };
      saveUser(admin);
      setStored(admin);
      setMode("lock");
    } else if (ownerInfo.exists) {
      if (u) setStored(u);
      setMode("lock");
    } else {
      dropUser();
      setStored(null);
      setMode("setup");
    }
  }, []);
  useEffect(() => {
    let active = true;
    void probeOwner(() => active);
    return () => {
      active = false;
    };
  }, [probeOwner]);

  /* ── lock ── */
  const [pw, setPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [altEmail, setAltEmail] = useState("");
  const [lockErr, setLockErr] = useState("");
  const [lockSt, setLockSt] = useState<Submit>("idle");
  const [shakeRef, doShake] = useAnimate();
  const [capsLockOn, setCapsLockOn] = useState(false);

  const handleKeyModifier = (e: React.KeyboardEvent) => {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  async function handleSignIn(e: FormEvent) {
    e.preventDefault();
    setLockErr("");
    const email = (stored?.email ?? altEmail).trim();
    if (!email) {
      setLockErr("Enter the administrator email address.");
      return;
    }
    setLockSt("pending");
    try {
      // Authenticate first: the native runtime mode switch is refused until the app is unlocked.
      await authIpcLogin({ email, password: pw });
      saveUser({ email, name: stored?.name ?? email.split("@")[0] });
      setLockSt("success");
      // The session is open; apply the workspace mode the user picked. Best-effort: a mode
      // failure must not block entry, it can be changed later in Settings → Connection.
      await applyLaunchMode().catch(() => undefined);
      // Tauri native auth commits the session cookie in Chromium before resolving.
      // Navigate to destination.
      window.location.assign(redirectTo);
    } catch (err) {
      setPw("");
      setLockErr(
        err instanceof Error ? err.message : "That password did not work. Check it and try again.",
      );
      if (shakeRef.current)
        void doShake(shakeRef.current, { x: [0, -10, 10, -7, 7, -3, 3, 0] }, { duration: 0.4 });
      setLockSt("idle");
    }
  }

  /* ── account database recovery ── */
  async function handleRetryAuthDb() {
    setDbRetry("pending");
    try {
      const status = await retryLocalVault();
      if (status && status !== "ready") {
        const locked = status.replace(/^locked:\s*/, "");
        setDbLocked(locked);
        setLockErr(locked);
        return;
      }
      setLockErr("");
      setDbLocked(null);
      await probeOwner();
    } finally {
      setDbRetry("idle");
    }
  }

  async function handleRecoverKey() {
    const key = recoveryKey.trim();
    if (!key) return;
    setRecoverErr("");
    setRecoverSt("pending");
    try {
      await recoverAuthKey(key);
      setRecoveryKey("");
      setLockErr("");
      setDbLocked(null);
      await probeOwner();
    } catch (err) {
      setRecoverErr(err instanceof Error ? err.message : "That recovery key did not work.");
    } finally {
      setRecoverSt("idle");
    }
  }

  /* ── setup ── */
  const [sName, setSName] = useState("");
  const [sEmail, setSEmail] = useState("");
  const [sPw, setSPw] = useState("");
  const [sConfirmPw, setSConfirmPw] = useState("");
  const [sShowPw, setSShowPw] = useState(false);
  const [sShowConfirmPw, setSShowConfirmPw] = useState(false);
  const [sErr, setSErr] = useState("");
  const [sSt, setSSt] = useState<Submit>("idle");
  const [created, setCreated] = useState(false);
  const strength = useMemo(() => scorePassword(sPw), [sPw]);
  const passwordsMismatch = sConfirmPw.length > 0 && sPw !== sConfirmPw;

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSErr("");
    if (sPw.length < 8) {
      setSErr("Use at least 8 characters for the password.");
      return;
    }
    if (sPw !== sConfirmPw) {
      setSErr("The passwords do not match. Check the confirmation field.");
      return;
    }
    setSSt("pending");
    const name = sName.trim() || "Administrator";
    try {
      // No runtime mode switch here: creating the owner unlocks the app only briefly (the
      // session is closed right after), and the mode chosen above is applied at sign-in.
      await authIpcSignUp({
        name,
        email: sEmail,
        password: sPw,
      });
    } catch (err) {
      // The account can exist even though opening its session failed. Re-check, so the owner is
      // sent to sign in instead of being asked to register again.
      const owner = await getOwnerInfo();
      if (owner.exists) {
        const existing: StoredUser = {
          email: owner.email ?? sEmail.trim().toLowerCase(),
          name: owner.name ?? name,
        };
        saveUser(existing);
        setStored(existing);
        setLockErr(err instanceof Error ? err.message : "");
        setSSt("idle");
        setMode("lock");
        return;
      }
      setSErr(
        err instanceof Error
          ? err.message
          : "We could not create the administrator account. Try again.",
      );
      setSSt("idle");
      return;
    }
    // Signup also opens a session; end it so the new owner confirms the password at login.
    // Ending it is best-effort: the account already exists either way.
    await authIpcLogout().catch(() => undefined);
    const owner: StoredUser = { email: sEmail.trim().toLowerCase(), name };
    saveUser(owner);
    setStored(owner);
    setCreated(true);
    setSSt("idle");
    setMode("lock");
  }

  /* ── shared input style ── */
  const inputBase: React.CSSProperties = {
    height: 48,
    width: "100%",
    borderRadius: 10,
    border: `1.5px solid ${T.inputBorder}`,
    background: T.inputBg,
    padding: "0 16px",
    fontSize: 15,
    color: T.inputText,
    outline: "none",
    transition: "border-color .15s, box-shadow .15s",
  };
  const onFocus: React.FocusEventHandler<HTMLInputElement> = (e) => {
    e.currentTarget.style.borderColor = "#2f6bff";
    e.currentTarget.style.boxShadow = "0 0 0 3px rgba(47,107,255,0.13)";
  };
  const onBlur: React.FocusEventHandler<HTMLInputElement> = (e) => {
    e.currentTarget.style.borderColor = T.inputBorder;
    e.currentTarget.style.boxShadow = "none";
  };

  /* ─── render ─── */
  if (mode === "boot") return <div className="fixed inset-0" style={{ background: T.pageBg }} />;

  return (
    <div
      className="fixed inset-0 overflow-auto"
      style={{ background: T.pageBg, userSelect: "none" }}
    >
      {/* ── theme toggle ── */}
      <button
        type="button"
        onClick={() => setTheme(isDark ? "light" : "dark")}
        aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        className="absolute right-5 top-5 z-10 grid size-9 place-items-center rounded-full
                   transition-opacity hover:opacity-90"
        style={{ background: T.toggleBg, color: T.textSub }}
      >
        {isDark ? <Sun className="size-[15px]" /> : <Moon className="size-[15px]" />}
      </button>

      {/* ── clock ── */}
      {mode === "lock" && (
        <motion.div
          className="absolute left-1/2 top-[8vh] -translate-x-1/2 text-center"
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
        >
          <p
            className="tabular-nums leading-none"
            style={{
              fontSize: "clamp(60px, 12.5vw, 106px)",
              fontWeight: 200,
              letterSpacing: "-0.025em",
              color: T.text,
            }}
          >
            {clock.h || "--"}
            <span style={{ opacity: 0.35 }}>:</span>
            {clock.m || "--"}
          </p>
          {clock.date && (
            <p
              className="mt-2.5 text-[13px] font-normal"
              style={{ color: T.textSub, letterSpacing: "0.02em" }}
            >
              {clock.date}
            </p>
          )}
        </motion.div>
      )}

      {/* ── main (vertically centered in remaining space below clock) ── */}
      <div
        className={`flex min-h-dvh items-center justify-center px-4 ${mode === "setup" ? "py-4" : "pb-16 pt-[28vh]"}`}
      >
        <AnimatePresence mode="wait">
          {/* ════════════ LOCK SCREEN ════════════ */}
          {mode === "lock" && (
            <motion.div
              key="lock"
              className="flex w-full max-w-[320px] flex-col items-center"
              initial={{ opacity: 0, scale: 0.96, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -12 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* Avatar */}
              <div
                className="mb-4 grid place-items-center rounded-full
                           text-[20px] font-semibold text-white"
                style={{
                  width: 80,
                  height: 80,
                  background: "linear-gradient(145deg, #3f7aff 0%, #1030bc 100%)",
                  boxShadow: T.avaShadow,
                }}
              >
                {stored ? initials(stored.name) : <UserRound className="size-8" />}
              </div>

              {/* Status Reason Banner */}
              {reason === "expired" && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-4 flex w-full items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs text-left"
                  style={{
                    background: "rgba(245, 158, 11, 0.12)",
                    border: "1px solid rgba(245, 158, 11, 0.28)",
                    color: "#f59e0b",
                  }}
                >
                  <Clock className="size-4 shrink-0" />
                  <span>Your session ended at midnight. Sign in to continue.</span>
                </motion.div>
              )}
              {(reason === "locked" || created) && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-4 flex w-full items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs text-left"
                  style={{
                    background: "rgba(47, 107, 255, 0.12)",
                    border: "1px solid rgba(47, 107, 255, 0.28)",
                    color: "#60a5fa",
                  }}
                >
                  <Lock className="size-4 shrink-0" />
                  <span>
                    {created
                      ? "Account created. Sign in to continue."
                      : "Enter your password to unlock this workspace."}
                  </span>
                </motion.div>
              )}

              {/* Administrator Identity */}
              <div className="mb-6 text-center">
                <div
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium mb-1.5"
                  style={{
                    background: "rgba(47,107,255,0.12)",
                    color: isDark ? "#82aaff" : "#2563eb",
                    border: "1px solid rgba(47,107,255,0.25)",
                  }}
                >
                  <ShieldCheck className="size-3" />
                  <span>Administrator</span>
                </div>
                <p className="text-[21px] font-semibold" style={{ color: T.text }}>
                  {stored?.name || "Administrator"}
                </p>
                <p className="mt-0.5 text-[13px]" style={{ color: T.textSub }}>
                  {stored?.email || altEmail || clock.greeting}
                </p>
              </div>

              {/* Form */}
              <div ref={shakeRef} className="w-full">
                <form onSubmit={handleSignIn} className="flex flex-col gap-3">
                  {!stored?.email && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="login-email"
                        className="block text-[13px] font-medium"
                        style={{ color: T.textSub }}
                      >
                        Administrator email
                      </label>
                      <input
                        id="login-email"
                        type="email"
                        required
                        value={altEmail}
                        onChange={(e) => setAltEmail(e.target.value)}
                        autoComplete="email"
                        placeholder="name@example.com"
                        style={{ ...inputBase }}
                        onFocus={onFocus}
                        onBlur={onBlur}
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="login-password"
                      className="block text-[13px] font-medium"
                      style={{ color: T.textSub }}
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPw ? "text" : "password"}
                        required
                        autoFocus
                        autoCapitalize="off"
                        autoCorrect="off"
                        spellCheck={false}
                        value={pw}
                        onChange={(e) => {
                          setPw(e.target.value);
                          setLockErr("");
                        }}
                        onKeyDown={handleKeyModifier}
                        onKeyUp={handleKeyModifier}
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        style={{ ...inputBase, paddingRight: 48 }}
                        onFocus={onFocus}
                        onBlur={onBlur}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        aria-label={showPw ? "Hide password" : "Show password"}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2"
                        style={{ color: T.textMuted, opacity: 0.9 }}
                      >
                        {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </div>

                  <AnimatePresence>
                    {capsLockOn && (
                      <motion.div
                        role="status"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.15 }}
                        className="flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium text-amber-500 bg-amber-500/10 border border-amber-500/20"
                      >
                        <ArrowBigUp className="size-3.5 shrink-0" />
                        <span>Caps Lock is on</span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {hasRuntime && (
                    <LaunchModeSelector
                      value={launchMode}
                      onChange={onLaunchModeChange}
                      dark={isDark}
                    />
                  )}

                  <AnimatePresence>
                    {lockErr && (
                      <motion.p
                        role="alert"
                        data-testid="auth-error-message"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.15 }}
                        className="text-center text-[13px] leading-snug"
                        style={{ color: T.errColor }}
                      >
                        {lockErr}
                      </motion.p>
                    )}
                  </AnimatePresence>

                  {dbLocked && (
                    <div
                      className="rounded-xl border p-3 text-left"
                      style={{ background: T.cardBg, borderColor: T.cardBorder }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[11px] font-semibold uppercase tracking-wide"
                          style={{ color: T.textSub }}
                        >
                          Account database
                        </span>
                        <button
                          type="button"
                          onClick={handleRetryAuthDb}
                          disabled={dbRetry !== "idle"}
                          className="rounded-lg px-2.5 py-1 text-[12px] font-semibold transition-colors disabled:opacity-60"
                          style={{
                            background: "rgba(47,107,255,0.12)",
                            color: isDark ? "#82aaff" : "#2563eb",
                          }}
                        >
                          {dbRetry === "pending" ? "Checking…" : "Retry"}
                        </button>
                      </div>
                      {/recover with/i.test(dbLocked) && (
                        <div className="mt-2.5 space-y-1.5">
                          <label
                            htmlFor="recovery-key"
                            className="block text-[12px]"
                            style={{ color: T.textSub }}
                          >
                            Exported recovery key
                          </label>
                          <div className="flex gap-1.5">
                            <input
                              id="recovery-key"
                              type="password"
                              value={recoveryKey}
                              onChange={(e) => setRecoveryKey(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void handleRecoverKey();
                                }
                              }}
                              autoComplete="off"
                              spellCheck={false}
                              placeholder="64 hexadecimal characters"
                              style={{ ...inputBase, flex: 1, height: 40, fontSize: 13 }}
                              onFocus={onFocus}
                              onBlur={onBlur}
                            />
                            <button
                              type="button"
                              onClick={handleRecoverKey}
                              disabled={recoverSt !== "idle" || !recoveryKey.trim()}
                              className="shrink-0 rounded-[10px] px-3 text-[12px] font-semibold text-white transition-colors disabled:opacity-60"
                              style={{ background: "#2f6bff" }}
                            >
                              {recoverSt === "pending" ? "…" : "Unlock"}
                            </button>
                          </div>
                          {recoverErr && (
                            <p className="text-[11px] leading-snug" style={{ color: T.errColor }}>
                              {recoverErr}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <motion.button
                    type="submit"
                    disabled={lockSt !== "idle"}
                    data-testid="auth-submit-btn"
                    whileTap={lockSt === "idle" ? { scale: 0.98 } : {}}
                    className="mt-1 flex h-12 w-full items-center justify-center gap-2
                               rounded-[10px] text-[15px] font-semibold text-white
                               transition-colors disabled:cursor-default"
                    style={{
                      background: lockSt === "success" ? "#16a34a" : "#2f6bff",
                      opacity: lockSt === "pending" ? 0.8 : 1,
                    }}
                  >
                    {lockSt === "pending" ? (
                      <Spin />
                    ) : lockSt === "success" ? (
                      <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}>
                        <Check className="size-5" strokeWidth={2.5} />
                      </motion.span>
                    ) : (
                      "Unlock workspace"
                    )}
                  </motion.button>
                </form>
              </div>

              <p className="mt-5 text-center text-xs" style={{ color: T.textSub }}>
                Your work stays on this device until you choose to share it.
              </p>
            </motion.div>
          )}

          {/* ════════════ SETUP — CREATE ADMINISTRATOR ════════════ */}
          {mode === "setup" && (
            <motion.div
              key="setup"
              className="w-full max-w-2xl"
              initial={{ opacity: 0, scale: 0.96, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -12 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* Card */}
              <div
                className="rounded-2xl px-5 py-5 sm:px-8"
                style={{
                  background: T.cardBg,
                  border: `1px solid ${T.cardBorder}`,
                  boxShadow: T.cardShadow,
                }}
              >
                {/* Header */}
                <div className="mb-6 flex flex-col items-center text-center">
                  <div
                    className="mb-4 grid size-[52px] place-items-center rounded-2xl text-white"
                    style={{
                      background: "linear-gradient(145deg, #3f7aff 0%, #1030bc 100%)",
                      boxShadow: "0 4px 20px rgba(47,107,255,0.28)",
                    }}
                  >
                    <ShieldCheck className="size-[24px]" />
                  </div>
                  <span
                    className="mb-1 text-[11px] font-semibold uppercase tracking-[0.16em]"
                    style={{ color: T.textSub }}
                  >
                    Data Navigator
                  </span>
                  <h1
                    className="text-[22px] font-semibold"
                    style={{ color: T.text, letterSpacing: "-0.01em" }}
                  >
                    Set up your workspace
                  </h1>
                  <p className="mt-1.5 text-[13px] leading-relaxed" style={{ color: T.textSub }}>
                    Create an administrator account to protect your files.
                  </p>
                </div>

                {/* Form */}
                <form
                  onSubmit={handleCreate}
                  className="grid grid-cols-1 gap-4 sm:grid-cols-2 [&>*:nth-child(n+5)]:col-span-full"
                >
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="setup-name"
                      className="text-[13px] font-medium"
                      style={{ color: T.textSub }}
                    >
                      Your name
                    </label>
                    <input
                      id="setup-name"
                      type="text"
                      value={sName}
                      onChange={(e) => setSName(e.target.value)}
                      autoComplete="name"
                      placeholder="Name (optional)"
                      style={{ ...inputBase }}
                      onFocus={onFocus}
                      onBlur={onBlur}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="setup-email"
                      className="text-[13px] font-medium"
                      style={{ color: T.textSub }}
                    >
                      Email address
                    </label>
                    <input
                      id="setup-email"
                      type="email"
                      required
                      value={sEmail}
                      onChange={(e) => {
                        setSEmail(e.target.value);
                        setSErr("");
                      }}
                      autoComplete="email"
                      placeholder="admin@example.com"
                      style={{ ...inputBase }}
                      onFocus={onFocus}
                      onBlur={onBlur}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="setup-password"
                      className="text-[13px] font-medium"
                      style={{ color: T.textSub }}
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="setup-password"
                        type={sShowPw ? "text" : "password"}
                        required
                        minLength={8}
                        autoCapitalize="off"
                        autoCorrect="off"
                        spellCheck={false}
                        value={sPw}
                        onChange={(e) => {
                          setSPw(e.target.value);
                          setSErr("");
                        }}
                        onKeyDown={handleKeyModifier}
                        onKeyUp={handleKeyModifier}
                        autoComplete="new-password"
                        placeholder="At least 8 characters"
                        style={{ ...inputBase, paddingRight: 48 }}
                        onFocus={onFocus}
                        onBlur={onBlur}
                      />
                      <button
                        type="button"
                        onClick={() => setSShowPw((v) => !v)}
                        aria-label={sShowPw ? "Hide password" : "Show password"}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2"
                        style={{ color: T.textMuted, opacity: 0.9 }}
                      >
                        {sShowPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>

                    <AnimatePresence>
                      {capsLockOn && (
                        <motion.div
                          role="status"
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.15 }}
                          className="flex items-center gap-1.5 rounded-lg py-1 px-2 text-[11px] font-medium text-amber-500 bg-amber-500/10 border border-amber-500/20"
                        >
                          <ArrowBigUp className="size-3.5 shrink-0" />
                          <span>Caps Lock is on</span>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Strength meter with zxcvbn feedback */}
                    <AnimatePresence>
                      {sPw && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.15 }}
                          className="space-y-1.5 pt-1"
                        >
                          <div className="flex items-center gap-2">
                            <div className="flex flex-1 gap-1">
                              {[0, 1, 2, 3].map((i) => {
                                const filled = strength.score > i;
                                return (
                                  <div
                                    key={i}
                                    className={`h-[3.5px] flex-1 rounded-full transition-all duration-300 ${
                                      filled ? strength.tone : ""
                                    }`}
                                    style={
                                      filled
                                        ? undefined
                                        : {
                                            background: isDark
                                              ? "rgba(255,255,255,0.07)"
                                              : "#e0e5ef",
                                          }
                                    }
                                  />
                                );
                              })}
                            </div>
                            <span
                              className="min-w-[48px] text-right text-[12px] font-medium capitalize"
                              style={{
                                color:
                                  strength.score >= 3
                                    ? "#10b981"
                                    : strength.score === 2
                                      ? "#f59e0b"
                                      : "#f43f5e",
                              }}
                            >
                              {strength.label}
                            </span>
                          </div>

                          {strength.warning && (
                            <motion.div
                              initial={{ opacity: 0, y: -2 }}
                              animate={{ opacity: 1, y: 0 }}
                              className="flex items-start gap-1.5 text-[11px] text-amber-500 bg-amber-500/10 border border-amber-500/20 rounded-md px-2.5 py-1.5 leading-snug"
                            >
                              <Info className="size-3.5 shrink-0 mt-0.5" />
                              <span>{strength.warning}</span>
                            </motion.div>
                          )}

                          {strength.suggestions && strength.suggestions.length > 0 && (
                            <div className="text-[11px] text-muted-foreground px-1 space-y-0.5">
                              {strength.suggestions.map((hint, idx) => (
                                <div key={idx} className="flex items-center gap-1.5">
                                  <span className="text-cyan-500">•</span>
                                  <span>{hint}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Confirm password */}
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="setup-confirm-password"
                      className="text-[13px] font-medium"
                      style={{ color: T.textSub }}
                    >
                      Confirm password
                    </label>
                    <div className="relative">
                      <input
                        id="setup-confirm-password"
                        type={sShowConfirmPw ? "text" : "password"}
                        required
                        minLength={8}
                        autoCapitalize="off"
                        autoCorrect="off"
                        spellCheck={false}
                        value={sConfirmPw}
                        onChange={(e) => {
                          setSConfirmPw(e.target.value);
                          setSErr("");
                        }}
                        onKeyDown={handleKeyModifier}
                        onKeyUp={handleKeyModifier}
                        autoComplete="new-password"
                        placeholder="Enter the password again"
                        style={{ ...inputBase, paddingRight: 48 }}
                        onFocus={onFocus}
                        onBlur={onBlur}
                      />
                      <button
                        type="button"
                        onClick={() => setSShowConfirmPw((v) => !v)}
                        aria-label={sShowConfirmPw ? "Hide password" : "Show password"}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2"
                        style={{ color: T.textMuted, opacity: 0.9 }}
                      >
                        {sShowConfirmPw ? (
                          <EyeOff className="size-4" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                      </button>
                    </div>

                    {sConfirmPw.length > 0 && (
                      <AnimatePresence mode="wait">
                        {passwordsMismatch ? (
                          <motion.div
                            key="mismatch"
                            initial={{ opacity: 0, y: -2 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -2 }}
                            className="flex items-center gap-1.5 text-[12px] text-rose-500 font-medium"
                          >
                            <X className="size-3.5 shrink-0" />
                            <span>Passwords do not match</span>
                          </motion.div>
                        ) : (
                          <motion.div
                            key="match"
                            initial={{ opacity: 0, y: -2 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -2 }}
                            className="flex items-center gap-1.5 text-[12px] text-emerald-500 font-medium"
                          >
                            <Check className="size-3.5 shrink-0" />
                            <span>Passwords match</span>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    )}
                  </div>

                  {/* Offline security callout */}
                  <div
                    className="rounded-xl p-3 text-xs leading-relaxed flex gap-2.5 items-start text-left"
                    style={{
                      background: isDark ? "rgba(245, 158, 11, 0.08)" : "rgba(245, 158, 11, 0.08)",
                      border: isDark
                        ? "1px solid rgba(245, 158, 11, 0.2)"
                        : "1px solid rgba(245, 158, 11, 0.25)",
                      color: isDark ? "#fbbf24" : "#b45309",
                    }}
                  >
                    <ShieldAlert className="size-4 shrink-0 mt-0.5 text-amber-500" />
                    <span>
                      Your password cannot be reset by email. Store it somewhere safe so you can get
                      back into this workspace.
                    </span>
                  </div>

                  <AnimatePresence>
                    {sErr && (
                      <motion.p
                        role="alert"
                        data-testid="auth-error-message"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.15 }}
                        className="text-[13px] leading-snug"
                        style={{ color: T.errColor }}
                      >
                        {sErr}
                      </motion.p>
                    )}
                  </AnimatePresence>

                  {hasRuntime && (
                    <LaunchModeSelector
                      value={launchMode}
                      onChange={onLaunchModeChange}
                      dark={isDark}
                    />
                  )}

                  <motion.button
                    type="submit"
                    disabled={sSt !== "idle" || passwordsMismatch}
                    data-testid="auth-submit-btn"
                    whileTap={sSt === "idle" ? { scale: 0.98 } : {}}
                    className="flex h-12 w-full items-center justify-center gap-2
                               rounded-[10px] text-[15px] font-semibold text-white
                               transition-colors disabled:cursor-default"
                    style={{
                      background: sSt === "success" ? "#16a34a" : "#2f6bff",
                      opacity: sSt === "pending" || passwordsMismatch ? 0.7 : 1,
                    }}
                  >
                    {sSt === "pending" ? (
                      <Spin />
                    ) : sSt === "success" ? (
                      <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}>
                        <Check className="size-5" strokeWidth={2.5} />
                      </motion.span>
                    ) : (
                      "Create workspace"
                    )}
                  </motion.button>
                </form>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── footer ── */}
      {mode === "lock" && (
        <motion.p
          className="absolute bottom-5 left-1/2 -translate-x-1/2 text-[11px] tracking-wide"
          style={{ color: T.textMuted }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1, delay: 1.2 }}
        >
          Data Navigator
        </motion.p>
      )}
    </div>
  );
}
