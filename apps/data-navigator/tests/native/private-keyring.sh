#!/usr/bin/env bash
# Real-keyring custody proof against a THROWAWAY gnome-keyring. It must never reach the desktop's
# keyring or show a prompt on the desktop. Isolation is established and asserted (paths and
# endpoints only, no secrets) BEFORE the daemon starts or any keyring client runs, and the script
# never calls `gnome-keyring-daemon --unlock/--login` (those talk to the login session's daemon).
# Run it on a developer machine only if you accept that; CI uses its own ephemeral runner session.
set -euo pipefail

root="$(cd "$(dirname "$0")/../../src-tauri" && pwd)"
real_runtime="/run/user/$(id -u)"
snapshot() { ls -lniR --time-style=full-iso "$real_runtime/keyring" 2>/dev/null | sha256sum | cut -d" " -f1; }
before="$(snapshot)"

private="$(mktemp -d /tmp/dn-private-keyring.XXXXXX)"
chmod 700 "$private"
daemon=""; bus=""
cleanup() {
  [ -n "$daemon" ] && kill "$daemon" 2>/dev/null || true
  [ -n "$bus" ] && kill "$bus" 2>/dev/null || true
  rm -rf "$private"
}
trap cleanup EXIT

cargo_home="${CARGO_HOME:-$HOME/.cargo}"; rustup_home="${RUSTUP_HOME:-$HOME/.rustup}"
# Build first, outside the isolation (no keyring involved), so the isolated phases only run tests.
( cd "$root" && cargo test --lib --no-run >/dev/null )

# Private environment: nothing inherited that could point at the login session.
unset DISPLAY WAYLAND_DISPLAY GNOME_KEYRING_CONTROL GNOME_KEYRING_PID SSH_AUTH_SOCK \
      DBUS_SESSION_BUS_ADDRESS DBUS_SYSTEM_BUS_ADDRESS XDG_SESSION_ID XDG_SESSION_TYPE
export CARGO_HOME="$cargo_home" RUSTUP_HOME="$rustup_home"
export HOME="$private/home" XDG_RUNTIME_DIR="$private/run" XDG_DATA_HOME="$private/home/.local/share" \
       XDG_CONFIG_HOME="$private/home/.config" XDG_CACHE_HOME="$private/home/.cache"
mkdir -p "$XDG_RUNTIME_DIR" "$XDG_DATA_HOME/keyrings" "$XDG_CONFIG_HOME" "$XDG_CACHE_HOME" "$private/ctl"
chmod 700 "$XDG_RUNTIME_DIR" "$private/ctl"
# A pre-seeded, unencrypted default keyring: no unlock and no "create keyring" prompt are ever needed.
printf 'login' > "$XDG_DATA_HOME/keyrings/default"
printf '[keyring]\ndisplay-name=login\nctime=0\nmtime=0\nlock-on-idle=false\nlock-after=false\n' \
  > "$XDG_DATA_HOME/keyrings/login.keyring"

fail() { echo "ISOLATION FAILED: $1 - nothing was started" >&2; exit 1; }
case "$XDG_RUNTIME_DIR" in "$private"/*) ;; *) fail "runtime dir is not private";; esac
[ "$XDG_RUNTIME_DIR" != "$real_runtime" ] || fail "runtime dir is the login session"
[ -z "${GNOME_KEYRING_CONTROL:-}${DISPLAY:-}${WAYLAND_DISPLAY:-}" ] || fail "inherited session variables"

# Private session bus on an explicit path inside the private dir.
dbus-daemon --session --nofork --address="unix:path=$private/bus" --print-pid=3 3>"$private/bus.pid" >/dev/null 2>&1 &
bus=$!
for _ in $(seq 50); do [ -S "$private/bus" ] && break; sleep 0.1; done
export DBUS_SESSION_BUS_ADDRESS="unix:path=$private/bus"
[ -S "$private/bus" ] || fail "private bus did not start"
case "$DBUS_SESSION_BUS_ADDRESS" in "unix:path=$private/"*) ;; *) fail "bus address not private";; esac

start_daemon() {
  gnome-keyring-daemon --foreground --components=secrets --control-directory="$private/ctl" \
    >"$private/daemon.log" 2>&1 &
  daemon=$!
  for _ in $(seq 100); do busctl --user list 2>/dev/null | grep -q '^org.freedesktop.secrets' && break; sleep 0.1; done
  # The name owner on the PRIVATE bus must be this daemon, and its sockets must be private.
  owner="$(busctl --user call org.freedesktop.DBus /org/freedesktop/DBus org.freedesktop.DBus \
           GetConnectionUnixProcessID s org.freedesktop.secrets 2>/dev/null | awk '{print $2}')"
  [ "$owner" = "$daemon" ] || fail "secret service owner pid $owner is not the private daemon $daemon"
  [ -S "$private/ctl/control" ] || fail "private control socket missing"
  ! ss -xlp 2>/dev/null | grep "pid=$daemon," | grep -q "$real_runtime" || fail "daemon listens in the login runtime dir"
}
stop_daemon() { kill "$daemon" 2>/dev/null || true; wait "$daemon" 2>/dev/null || true; daemon=""; }

export DN_TEST_PRIVATE_KEYRING=1 DN_KEYRING_TEST_USER="dn-test-$(head -c6 /dev/urandom | od -An -tx1 | tr -d ' \n')" \
       DN_KEYRING_RECORD="$private/record"
phase() { ( cd "$root" && DN_KEYRING_PHASE="$1" cargo test -p dn-security --lib real_keyring_custody_phase -- --ignored 2>&1 | grep -E "^test |test result|panicked" ); }

start_daemon
echo "isolation verified: bus=$DBUS_SESSION_BUS_ADDRESS owner_pid=$daemon runtime=$XDG_RUNTIME_DIR"
echo "== process 1: generate and store";            phase write
echo "== process 2: separate process reads it back"; phase read
echo "== daemon restart on the same storage";       stop_daemon; start_daemon
echo "== process 3: after restart";                  phase read
echo "== no secret service reachable: fail closed, no file, fast"; stop_daemon
# A dead bus address also prevents D-Bus activation from starting a replacement service.
real_bus="$DBUS_SESSION_BUS_ADDRESS"; export DBUS_SESSION_BUS_ADDRESS="unix:path=$private/no-such-bus"
phase absent
export DBUS_SESSION_BUS_ADDRESS="$real_bus"
start_daemon; phase cleanup; stop_daemon

[ "$before" = "$(snapshot)" ] || { echo "REAL KEYRING RUNTIME DIR CHANGED" >&2; exit 1; }
echo "real login keyring runtime directory unchanged"
