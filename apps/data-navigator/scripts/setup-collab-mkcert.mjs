#!/usr/bin/env node
/**
 * Generate mkcert TLS material for LAN collaboration (wss://).
 *
 * Usage:
 *   pnpm run collab:mkcert
 *   pnpm run collab:mkcert -- --out ~/.config/data-navigator/collab-tls
 *
 * Requires mkcert on PATH: https://github.com/FiloSottile/mkcert
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const outFlag = args.indexOf("--out");
const outDir =
  outFlag >= 0 && args[outFlag + 1]
    ? path.resolve(args[outFlag + 1])
    : path.join(os.homedir(), ".config", "data-navigator", "collab-tls");

function lanIpv4Hosts() {
  const nets = os.networkInterfaces();
  const hosts = new Set(["localhost", "127.0.0.1"]);
  for (const list of Object.values(nets)) {
    for (const net of list ?? []) {
      if (net.family === "IPv4" && !net.internal) hosts.add(net.address);
    }
  }
  return [...hosts];
}

function run(cmd, cmdArgs) {
  execFileSync(cmd, cmdArgs, { stdio: "inherit" });
}

fs.mkdirSync(outDir, { recursive: true });

try {
  run("mkcert", ["-install"]);
} catch {
  console.error("mkcert -install failed (install mkcert first).");
  process.exit(1);
}

const certPath = path.join(outDir, "cert.pem");
const keyPath = path.join(outDir, "key.pem");

run("mkcert", ["-cert-file", certPath, "-key-file", keyPath, ...lanIpv4Hosts()]);

const caroot = execFileSync("mkcert", ["-CAROOT"], { encoding: "utf8" }).trim();
const rootCa = path.join(caroot, "rootCA.pem");
if (fs.existsSync(rootCa)) {
  fs.copyFileSync(rootCa, path.join(outDir, "rootCA.pem"));
}

console.log("\nCollab TLS ready:");
console.log(`  cert: ${certPath}`);
console.log(`  key:  ${keyPath}`);
console.log("\nElectron host reads:");
console.log(`  <userData>/data-navigator/collab-tls/{cert.pem,key.pem,rootCA.pem}`);
console.log("Export rootCA.pem from the LAN panel for browser guests to install on their OS.\n");
