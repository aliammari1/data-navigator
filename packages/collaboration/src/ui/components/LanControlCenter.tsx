"use client";

import {
  CheckCircle,
  ChevronDown,
  Copy,
  Globe,
  KeyRound,
  Loader2,
  Network,
  Power,
  Radio,
  RefreshCw,
  Shield,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { copyTextToClipboard } from "../../crdt/index.js";
import type { LANPeer, LANRole, LANSettings, LANStatus } from "../../model/lan.js";

/** Scan outcome for one candidate hub URL. */
export interface LanScanResult {
  url: string;
  status: "found" | "miss" | "error";
}

/** Host TLS setup state for the in-app hub. */
export interface CollabTlsSetupStatus {
  directory: string;
  hasCert: boolean;
  hasKey: boolean;
  hasRootCa: boolean;
  ready: boolean;
  mkcertOnPath: boolean;
  insecureTransportAllowed: boolean;
}

interface InAppHubInfo {
  url: string;
  pairingCode: string;
  guestCode: string;
  room: string;
  websocketUrls: string[];
  ips?: Array<{ name: string; address: string }>;
}

/** Native LAN transport the control center drives; bound by the host adapter. */
export interface LanControlCenterHost {
  buildLANCommand(settings: LANSettings): string;
  connectLAN(settings: LANSettings): Promise<void>;
  disconnectLAN(): Promise<void>;
  exportCollabGuestTrust(): Promise<{ ok: true; path: string } | { ok: false; canceled?: boolean }>;
  generatePairingCode(): string;
  getCollabTlsStatus(): Promise<CollabTlsSetupStatus | null>;
  getInAppHubStatus(): Promise<{
    running: boolean;
    port: number | null;
    guestCode: string | null;
    websocketUrls: string[];
    ips: Array<{ name: string; address: string }>;
  } | null>;
  getLANAuthError(): string | null;
  getLANPeers(): LANPeer[];
  getLANStatus(): LANStatus;
  hasCollabHubBridge(): boolean;
  makeJoinHttpUrl(settings: LANSettings): Promise<string>;
  provisionCollabTls(): Promise<CollabTlsSetupStatus>;
  readLANSettings(): LANSettings;
  saveLANSettings(settings: LANSettings): void;
  scanLANSubnet(input: { sampleUrl: string }): Promise<LanScanResult[]>;
  startInAppHub(input?: { pairingCode?: string; room?: string }): Promise<InAppHubInfo | null>;
  stopInAppHub(): Promise<void>;
  subscribeHubDiscovery(
    listener: (event: { type: "up" | "down"; hub: { url: string } }) => void,
  ): () => void;
  subscribeLAN(listener: () => void): () => void;
}

export interface LanControlCenterProps {
  host: LanControlCenterHost;
  workspaceOnline: boolean;
  /** `null` while connectivity is still being probed. */
  internetOnline: boolean | null;
  onNavigate: (path: string) => void;
  /** Keeps the app-wide display name in sync when it is edited here. */
  onUsernameChange: (name: string) => void;
}

function formatInterfaceLabel(name: string, address: string): string {
  const lower = name.toLowerCase();
  let type = "Network";
  if (lower.startsWith("wl") || lower.includes("wifi") || lower.includes("wi-fi")) {
    type = "Wi-Fi";
  } else if (lower.startsWith("eth") || lower.startsWith("enp")) {
    type = "Ethernet";
  } else if (lower.startsWith("tailscale")) {
    type = "Tailscale";
  } else if (lower.startsWith("docker") || lower.startsWith("br-")) {
    type = "Bridge/Docker";
  } else if (lower.startsWith("tun") || lower.startsWith("tap") || lower.includes("vpn")) {
    type = "VPN";
  }
  return `${type} (${name}) — ${address}`;
}

function getHostFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname;
  } catch {
    const m = url.match(/:\/\/([^:/]+)/);
    return m ? m[1] : "";
  }
}

function getPortFromUrl(url: string, fallback = 1234): number {
  try {
    const parsed = new URL(url);
    if (parsed.port) return Number(parsed.port);
  } catch {
    const m = url.match(/:(\d+)/);
    if (m?.[1]) return Number(m[1]);
  }
  return fallback;
}

function getWsSchemeFromUrl(url: string): "ws" | "wss" {
  if (url.startsWith("wss://")) return "wss";
  try {
    return new URL(url).protocol === "wss:" ? "wss" : "ws";
  } catch {
    return "ws";
  }
}

export function LanControlCenter({
  host,
  workspaceOnline,
  internetOnline,
  onNavigate,
  onUsernameChange,
}: LanControlCenterProps) {
  const {
    buildLANCommand,
    connectLAN,
    disconnectLAN,
    exportCollabGuestTrust,
    generatePairingCode,
    getCollabTlsStatus,
    getInAppHubStatus,
    getLANAuthError,
    getLANPeers,
    getLANStatus,
    hasCollabHubBridge,
    makeJoinHttpUrl,
    provisionCollabTls,
    readLANSettings,
    saveLANSettings,
    scanLANSubnet,
    startInAppHub,
    stopInAppHub,
    subscribeHubDiscovery,
    subscribeLAN,
  } = host;
  const [settings, setSettings] = useState(() => readLANSettings());
  const [status, setStatus] = useState(getLANStatus());
  const [peers, setPeers] = useState<LANPeer[]>(getLANPeers());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [scanResults, setScanResults] = useState<LanScanResult[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [availableIps, setAvailableIps] = useState<Array<{ name: string; address: string }>>([]);
  // View-only guest code of the in-app hub (Electron) — shown next to the full
  // access code so hosts can hand guests a code that can never grant writes.
  const [guestCode, setGuestCode] = useState("");
  // Whether the embedded Electron-main hub is currently running/advertising.
  // Independent of `connected` (the renderer's own websocket client) — the
  // hub keeps broadcasting over mDNS even after this device disconnects its
  // own client, so "Stop hosting" must track the hub's lifecycle, not ours.
  const [hubRunning, setHubRunning] = useState(false);
  const [tlsStatus, setTlsStatus] = useState<CollabTlsSetupStatus | null>(null);
  const [tlsBusy, setTlsBusy] = useState(false);
  const [tlsNotice, setTlsNotice] = useState("");
  const scanRef = useRef(false);

  const refreshTlsStatus = () => {
    if (!hasCollabHubBridge()) return;
    getCollabTlsStatus().then((st) => {
      if (st) setTlsStatus(st);
    });
  };

  useEffect(() => {
    refreshTlsStatus();
  }, []);

  useEffect(() => {
    return subscribeLAN(() => {
      const next = getLANStatus();
      setStatus(next);
      setPeers(getLANPeers());
      // Surface async auth rejections (wrong code, guests disabled).
      if (next === "error") {
        const reason = getLANAuthError();
        if (reason) setError(reason);
      }
    });
  }, []);

  // Sync hub-running state on mount: this panel can unmount/remount (e.g. a
  // popover toggled closed/open) while the in-app hub keeps running in the
  // Electron main process, so local state alone would go stale.
  useEffect(() => {
    if (!hasCollabHubBridge()) return;
    let cancelled = false;
    getInAppHubStatus().then((st) => {
      if (cancelled || !st) return;
      if (st.running) setHubRunning(true);
      if (st.guestCode) setGuestCode(st.guestCode);
      if (st.ips && st.ips.length > 0) {
        setAvailableIps(st.ips);
        setSettings((prev) => {
          const currentHost = getHostFromUrl(prev.url);
          const isCurrentHostValid = st.ips.some((ip) => ip.address === currentHost);

          if (!prev.url || !isCurrentHostValid) {
            const port = getPortFromUrl(prev.url, st.port ?? 1234);
            const sample =
              st.websocketUrls.find((u) => getHostFromUrl(u) === st.ips[0]?.address) ??
              st.websocketUrls[0];
            const scheme = sample ? getWsSchemeFromUrl(sample) : getWsSchemeFromUrl(prev.url);
            const initial = sample ?? `${scheme}://${st.ips[0].address}:${port}`;
            const next = { ...prev, url: initial };
            saveLANSettings(next);
            return next;
          }
          return prev;
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Live mDNS discovery: merge push up/down events into the discovered-hub
  // list instead of relying solely on the one-shot scanLANSubnet/discoverHubs
  // snapshot, which can race ahead of mDNS responses on the very first call
  // and come back empty. This subscription naturally backfills that gap a
  // moment later once the "up" events arrive, so no extra retry is needed.
  useEffect(() => {
    return subscribeHubDiscovery(({ type, hub }) => {
      setScanResults((prev) => {
        if (type === "down") {
          return prev.filter((r) => r.url !== hub.url);
        }
        if (prev.some((r) => r.url === hub.url)) {
          return prev.map((r) => (r.url === hub.url ? { ...r, status: "found" as const } : r));
        }
        return [...prev, { url: hub.url, status: "found" as const }];
      });
    });
  }, []);

  // Generate the signed join URL asynchronously whenever settings change.
  const [joinUrl, setJoinUrl] = useState("");

  useEffect(() => {
    if (status !== "connected" || !settings.url) {
      setJoinUrl("");
      return;
    }
    let cancelled = false;
    makeJoinHttpUrl(settings)
      .then((url) => {
        if (!cancelled) setJoinUrl(url);
      })
      .catch(() => {
        if (!cancelled) setJoinUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [settings, status]);

  useEffect(() => {
    if (!joinUrl) {
      setQrDataUrl("");
      return;
    }
    QRCode.toDataURL(joinUrl, { width: 180, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [joinUrl]);

  const persist = (patch: Partial<typeof settings>) => {
    const next = {
      ...settings,
      ...patch,
      peer: { ...settings.peer, ...(patch.peer ?? {}) },
    };
    setSettings(next);
    saveLANSettings(next);
    // Keep the app-wide display name (Settings > Account, PresenceBar) in sync
    // when it's changed from here instead of there.
    if (patch.peer?.name && patch.peer.name !== settings.peer.name) {
      onUsernameChange(patch.peer.name);
    }
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(String((err as Error).message ?? err));
    } finally {
      setBusy(false);
    }
  };

  const copyText = async (text: string) => {
    try {
      await copyTextToClipboard(text);
      setError("");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      setCopied(false);
      setError((error as Error).message);
    }
  };

  const autoFind = async () => {
    if (scanRef.current || !settings.url) return;
    scanRef.current = true;
    await run(async () => {
      const results = await scanLANSubnet({ sampleUrl: settings.url });
      setScanResults(results);
      if (results[0]?.url) persist({ url: results[0].url });
    });
    scanRef.current = false;
  };

  const connected = status === "connected";
  const serverCommand = buildLANCommand(settings);
  const canStartInAppHub = hasCollabHubBridge();

  // One-click host path (Electron): boot the embedded Hocuspocus hub in the
  // main process — no separate terminal — then connect to it as host.
  const startHubAndConnect = () =>
    run(async () => {
      const hub = await startInAppHub({
        pairingCode: settings.pairingCode || undefined,
        room: settings.room,
      });
      if (!hub) throw new Error("Built-in hub unavailable");
      setGuestCode(hub.guestCode);
      setHubRunning(true);
      if (hub.ips && hub.ips.length > 0) {
        setAvailableIps(hub.ips);
      }
      // Preserve a chosen LAN interface when it belongs to the running hub.
      let chosenUrl = hub.url;
      if (settings.url) {
        try {
          const currentHost = getHostFromUrl(settings.url);
          const matchingUrl = hub.websocketUrls.find((u) => {
            try {
              return getHostFromUrl(u) === currentHost;
            } catch {
              return false;
            }
          });
          if (matchingUrl) {
            chosenUrl = matchingUrl;
          }
        } catch {}
      }
      const next = {
        ...settings,
        url: chosenUrl,
        pairingCode: hub.pairingCode,
        room: hub.room,
        peer: { ...settings.peer, role: "host" as LANRole },
      };
      setSettings(next);
      saveLANSettings(next);
      await connectLAN(next);
    });

  // Tear down the embedded hub + mDNS advertisement itself (not just this
  // device's own websocket connection to it) — "End session" alone leaves the
  // hub running and still broadcasting for other peers to find.
  const stopHosting = () =>
    run(async () => {
      await stopInAppHub();
      await disconnectLAN();
      setHubRunning(false);
      setGuestCode("");
    });

  const currentHost = getHostFromUrl(settings.url);
  const matchedIpOption = availableIps.some((ip) => ip.address === currentHost)
    ? currentHost
    : currentHost === "127.0.0.1" || currentHost === "localhost"
      ? "127.0.0.1"
      : "custom";

  const handleSelectInterface = (val: string) => {
    if (val === "custom") return;
    const port = getPortFromUrl(settings.url, 1234);
    const scheme = getWsSchemeFromUrl(settings.url);
    persist({ url: `${scheme}://${val}:${port}` });
  };

  const runTls = (action: () => Promise<void>) => {
    setTlsBusy(true);
    setError("");
    setTlsNotice("");
    action()
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        setTlsBusy(false);
        refreshTlsStatus();
      });
  };

  const setupHostTls = () =>
    runTls(async () => {
      await provisionCollabTls();
    });

  const sendTrustToBrowsers = () =>
    runTls(async () => {
      const result = await exportCollabGuestTrust();
      if (result.ok) {
        setTlsNotice(
          "rootCA.pem exporté. Installez ce certificat dans le magasin « autorités de certification » du système " +
            "sur cette machine (webview de l’hôte) et sur chaque poste invité, puis rouvrez le lien ou QR d’invitation.",
        );
        return;
      }
      if (!result.canceled) {
        throw new Error("Export failed.");
      }
    });

  if (!workspaceOnline) return null;

  return (
    <div className="w-[min(480px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-border bg-background shadow-2xl">
      {/* Header */}
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <Radio className="h-4 w-4 text-cyan-500" />
        <span className="text-sm font-semibold">Inviter sur le réseau local</span>
        <span className="ml-auto flex items-center gap-2 text-[11px]">
          {internetOnline !== null && (
            <span
              className="flex items-center gap-1 text-muted-foreground"
              title={
                internetOnline
                  ? "Internet connectivity active"
                  : "Local LAN only (no internet required for collaboration)"
              }
            >
              <Globe
                className={`h-3 w-3 ${internetOnline ? "text-emerald-500" : "text-amber-500"}`}
              />
              <span className="text-[10px]">{internetOnline ? "Internet" : "LAN seul"}</span>
            </span>
          )}
          {connected ? (
            <span className="flex items-center gap-1 font-medium text-emerald-600">
              <Wifi className="h-3.5 w-3.5 text-emerald-500" />
              Connecté
            </span>
          ) : (
            <span className="flex items-center gap-1 text-muted-foreground">
              <WifiOff className="h-3.5 w-3.5" />
              Déconnecté
            </span>
          )}
        </span>
      </div>

      {!connected && (
        <p className="border-b border-border bg-muted/30 px-4 py-2 text-[10px] leading-relaxed text-muted-foreground">
          Cet ordinateur est la source des données. Démarrez une session ici pour que des collègues
          rejoignent via leur navigateur (lien ou QR dans Collaboration → Inviter). Aucune autre
          installation de Data Navigator n’est requise.
        </p>
      )}

      <div className="p-4 space-y-4">
        <>
          {/* Step 1: run server */}
          {!connected && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-cyan-100 text-[10px] font-bold text-cyan-700">
                  1
                </span>
                Start the server on this computer
              </div>
              {canStartInAppHub && (
                <button
                  type="button"
                  onClick={startHubAndConnect}
                  disabled={busy}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-600 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Radio className="h-3.5 w-3.5" />
                  )}
                  Start built-in hub (no terminal needed)
                </button>
              )}
              <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2">
                <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground">
                  {serverCommand}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(serverCommand)}
                  aria-label="Copy server command"
                  className="shrink-0 text-muted-foreground hover:text-foreground"
                >
                  {copied ? (
                    <CheckCircle className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              <p className="text-[10px] text-muted-foreground">
                {canStartInAppHub
                  ? "Or open a terminal and run this command, then come back here."
                  : "Open a terminal and run this command, then come back here."}
              </p>
            </div>
          )}

          {canStartInAppHub && !tlsStatus?.insecureTransportAllowed && (
            <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Shield className="h-3.5 w-3.5 text-cyan-600" />
                Confiance LAN sécurisée (TLS)
              </div>
              <p className="text-[10px] leading-relaxed text-muted-foreground">
                Le mode production exige <span className="font-mono">wss://</span>. Les collègues
                rejoignent via le navigateur : le certificat{" "}
                <span className="font-mono">rootCA.pem</span> doit être approuvé sur{" "}
                <span className="font-medium">cette machine</span> (webview de l’hôte) et sur chaque
                poste invité.
              </p>
              {tlsStatus && (
                <p className="text-[10px] text-muted-foreground">
                  {tlsStatus.ready
                    ? "Certificats prêts sur l’hôte — vous pouvez démarrer le hub."
                    : "Générez les certificats TLS locaux avant de démarrer le hub."}
                </p>
              )}
              {tlsNotice ? (
                <p className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[10px] leading-relaxed text-emerald-900 dark:border-emerald-900/40 dark:bg-emerald-950/40 dark:text-emerald-100">
                  {tlsNotice}
                </p>
              ) : null}
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={setupHostTls}
                  disabled={busy || tlsBusy}
                  className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium hover:bg-muted disabled:opacity-50"
                >
                  {tlsBusy ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Shield className="h-3 w-3" />
                  )}
                  Configurer l’hôte (certificat local)
                </button>
                <button
                  type="button"
                  onClick={sendTrustToBrowsers}
                  disabled={busy || tlsBusy || !tlsStatus?.hasRootCa}
                  className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-border bg-background px-2 text-[11px] font-medium hover:bg-muted disabled:opacity-50"
                >
                  Exporter rootCA (navigateurs invités)
                </button>
              </div>
            </div>
          )}

          {/* Step 2: settings */}
          {!connected && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-cyan-100 text-[10px] font-bold text-cyan-700">
                  2
                </span>
                Configure your session
              </div>

              {/* Host network address & interface selector */}
              <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[11px] font-medium text-foreground">
                    <Network className="h-3.5 w-3.5 text-cyan-500" />
                    Server network address
                  </span>
                  {internetOnline !== null && (
                    <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                      <Globe
                        className={`h-3 w-3 ${
                          internetOnline ? "text-emerald-500" : "text-amber-500"
                        }`}
                      />
                      {internetOnline ? "Internet active" : "Local LAN only"}
                    </span>
                  )}
                </div>

                {availableIps.length > 0 && (
                  <div>
                    <span className="mb-1 block text-[10px] text-muted-foreground">
                      Network interface to share on:
                    </span>
                    <select
                      value={matchedIpOption}
                      onChange={(e) => handleSelectInterface(e.target.value)}
                      className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-cyan-500"
                    >
                      {availableIps.map((ip) => (
                        <option key={ip.address} value={ip.address}>
                          {formatInterfaceLabel(ip.name, ip.address)}
                        </option>
                      ))}
                      <option value="127.0.0.1">Localhost (127.0.0.1 — This device only)</option>
                      <option value="custom">Custom address / URL...</option>
                    </select>
                  </div>
                )}

                <div>
                  <div className="mb-1 flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>WebSocket endpoint URL</span>
                    {availableIps.length > 0 && matchedIpOption !== "custom" && (
                      <span className="font-mono text-[10px]">
                        Port: {getPortFromUrl(settings.url, 1234)}
                      </span>
                    )}
                  </div>
                  <input
                    value={settings.url}
                    onChange={(e) => persist({ url: e.target.value })}
                    placeholder="wss://192.168.1.10:1234"
                    className="h-8 w-full rounded-md border border-border bg-background px-2 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label>
                  <span className="mb-1 block text-[10px] text-muted-foreground">Room name</span>
                  <input
                    value={settings.room}
                    onChange={(e) => persist({ room: e.target.value })}
                    className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
                  />
                </label>
                <label>
                  <span className="mb-1 block text-[10px] text-muted-foreground">Your name</span>
                  <input
                    value={settings.peer.name}
                    onChange={(e) =>
                      persist({
                        peer: { ...settings.peer, name: e.target.value },
                      })
                    }
                    className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
                  />
                </label>
                <label className="col-span-2">
                  <span className="mb-1 block text-[10px] text-muted-foreground">Access code</span>
                  <div className="flex gap-1">
                    <input
                      value={settings.pairingCode}
                      onChange={(e) => persist({ pairingCode: e.target.value })}
                      className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => persist({ pairingCode: generatePairingCode() })}
                      title="Generate new code"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border hover:bg-muted"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </button>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* Step 3: QR / share */}
          {connected && qrDataUrl && (
            <div className="space-y-1.5">
              {!connected && (
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-cyan-100 text-[10px] font-bold text-cyan-700">
                    3
                  </span>
                  Share this QR — others scan to join
                </div>
              )}
              {connected && (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                  <CheckCircle className="h-3.5 w-3.5" /> Session active — share QR to invite
                </div>
              )}
              <div className="flex gap-4 items-start">
                <img
                  src={qrDataUrl}
                  alt="Join QR"
                  width={180}
                  height={180}
                  className="border border-border"
                />
                <div className="flex-1 space-y-2 pt-1">
                  <div className="space-y-1">
                    <div className="text-[10px] text-muted-foreground">Room</div>
                    <div className="text-xs font-medium">{settings.room}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[10px] text-muted-foreground">Access code (can edit)</div>
                    <div className="font-mono text-sm font-bold tracking-widest">
                      {settings.pairingCode}
                    </div>
                  </div>
                  {guestCode && (
                    <div className="space-y-1">
                      <div className="text-[10px] text-muted-foreground">
                        Guest code (view-only)
                      </div>
                      <div className="font-mono text-sm font-bold tracking-widest text-muted-foreground">
                        {guestCode}
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => copyText(joinUrl)}
                    disabled={!joinUrl}
                    className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border px-2 text-xs hover:bg-muted"
                  >
                    {copied ? (
                      <CheckCircle className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    Copy link
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Peers */}
          {connected && peers.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1 text-xs font-semibold">
                <Users className="h-3.5 w-3.5" /> {peers.length} connected
              </div>
              <div className="flex flex-wrap gap-1.5">
                {peers.map((peer) => {
                  const canJump = Boolean(peer.page?.startsWith("/dashboard"));
                  return (
                    <button
                      key={peer.id}
                      type="button"
                      disabled={!canJump}
                      onClick={() => {
                        if (peer.page) onNavigate(peer.page);
                      }}
                      title={canJump ? `Go to ${peer.name}'s page (${peer.page})` : undefined}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-[11px] enabled:cursor-pointer enabled:hover:bg-muted"
                    >
                      <span className="h-2 w-2 rounded-full" style={{ background: peer.color }} />
                      {peer.name}
                      <span className="text-muted-foreground">· {peer.role}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2">
            {connected ? (
              <button
                type="button"
                onClick={() => run(disconnectLAN)}
                disabled={busy}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-border text-sm font-semibold hover:bg-muted disabled:opacity-50"
              >
                <WifiOff className="h-4 w-4" /> End session
              </button>
            ) : (
              <button
                type="button"
                onClick={() => run(() => connectLAN(settings))}
                disabled={!settings.url || !settings.pairingCode || busy}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-cyan-600 text-sm font-semibold text-white hover:bg-cyan-700 disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <KeyRound className="h-4 w-4" />
                )}
                Start & connect
              </button>
            )}
            {hubRunning && (
              <button
                type="button"
                onClick={stopHosting}
                disabled={busy}
                title="Stop the built-in hub so it no longer advertises on the network"
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-300 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Power className="h-4 w-4" />
                )}
                Stop hosting
              </button>
            )}
          </div>
        </>

        {error && (
          <div className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-600">{error}</div>
        )}

        {!connected && (
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex w-full items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground"
          >
            <ChevronDown
              className={`h-3 w-3 transition-transform ${showAdvanced ? "rotate-180" : ""}`}
            />
            Advanced
          </button>
        )}
        {showAdvanced && !connected && (
          <div className="space-y-1">
            <label>
              <span className="mb-1 block text-[10px] text-muted-foreground">Role</span>
              <select
                value={settings.peer.role}
                onChange={(e) =>
                  persist({
                    peer: { ...settings.peer, role: e.target.value as LANRole },
                  })
                }
                className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
              >
                <option value="host">Host — full control</option>
                <option value="editor">Editor — can make changes</option>
              </select>
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
