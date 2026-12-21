import asyncio
import json
import math
import os
import subprocess
import shutil
import re
import signal
import time
from pathlib import Path


def query(args):
    if not os.access(args[0], os.X_OK):
        return None
    try:
        env = {**os.environ, "LC_ALL": "C"}
        if args[0] == "/usr/bin/busctl":
            session = gaming_env()
            if session:
                for key in ("XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS"):
                    if key in session:
                        env[key] = session[key]
        return subprocess.run(args, capture_output=True, text=True, timeout=3,
                              env=env, check=False)
    except (OSError, subprocess.TimeoutExpired):
        return None


def detect():
    sources = []
    package = query(["/usr/bin/dpkg-query", "-W", "-f=${db:Status-Status}", "spotify-client"])
    if package and package.returncode == 0 and package.stdout.strip() == "installed":
        sources.append("DEB")
    flatpak = query(["/usr/bin/flatpak", "list", "--app", "--columns=application"])
    if flatpak and flatpak.returncode == 0 and "com.spotify.Client" in flatpak.stdout.splitlines():
        sources.append("Flatpak")
    if os.access("/snap/bin/spotify", os.X_OK) and Path("/snap/spotify/current/meta/snap.yaml").is_file():
        sources.append("Snap")
    if not sources and shutil.which("spotify"):
        sources.append("Nativo")
    player = active_player()
    return {"installed": bool(sources or player), "sources": sources,
            "running": bool(player), **player_state(player)}


BUS = ["/usr/bin/busctl", "--user", "--no-pager"]
PLAYER_PATH = "/org/mpris/MediaPlayer2"
INTERFACE = "org.mpris.MediaPlayer2.Player"
ACTIONS = {"play": "Play", "pause": "Pause", "toggle": "PlayPause",
           "next": "Next", "previous": "Previous"}


def active_player():
    result = query(BUS + ["--acquired", "--no-legend", "list"])
    if not result or result.returncode:
        return None
    names = {line.split()[0] for line in result.stdout.splitlines() if line.strip()}
    base = "org.mpris.MediaPlayer2.spotify"
    if base in names:
        return base
    instances = sorted(n for n in names if re.fullmatch(re.escape(base) + r"\.instance[0-9]+", n))
    return instances[0] if len(instances) == 1 else None


def properties(player):
    if not player:
        return {}
    r = query(BUS + ["--json=short", "call", player, PLAYER_PATH,
                     "org.freedesktop.DBus.Properties", "GetAll", "s", INTERFACE])
    if r and r.returncode == 0:
        try:
            reply = json.loads(r.stdout)
            signature, (data,) = reply["type"], reply["data"]
            if signature == "a{sv}" and isinstance(data, dict):
                return data
        except (ValueError, KeyError, TypeError):
            pass
    return {}


def player_state(player):
    props = properties(player)

    def value(key, signature, types):
        entry = props.get(key)
        if isinstance(entry, dict) and entry.get("type") == signature:
            data = entry.get("data")
            if type(data) in types:
                return data
        return None

    state = value("PlaybackStatus", "s", (str,))
    level = value("Volume", "d", (float, int))
    return {
        "playing": {"Playing": True, "Paused": False, "Stopped": False}.get(state),
        "volume": round(min(1, max(0, level)) * 100)
        if level is not None and math.isfinite(level) else None,
        "can_next": value("CanGoNext", "b", (bool,)) is True,
        "can_previous": value("CanGoPrevious", "b", (bool,)) is True,
        "shuffle": value("Shuffle", "b", (bool,)),
    }


def confirm_state(player, field, expected):
    # Spotify can acknowledge a command before publishing its new state.
    deadline = time.monotonic() + 1.2
    while True:
        observed = player_state(player)[field]
        if observed is expected:
            return {"ok": True}
        if time.monotonic() >= deadline:
            return {"ok": False, "reason": "unconfirmed"}
        time.sleep(0.08)


def playback(action):
    if not isinstance(action, str) or action not in ACTIONS:
        return {"ok": False, "reason": "invalid"}
    player = active_player()
    if not player:
        return {"ok": False, "reason": "not_running"}
    if action in ("next", "previous") and not player_state(player)[f"can_{action}"]:
        return {"ok": False, "reason": "unavailable"}
    result = query(BUS + ["call", player, PLAYER_PATH, INTERFACE, ACTIONS[action]])
    if not result or result.returncode != 0:
        return {"ok": False}
    if action in ("play", "pause"):
        return confirm_state(player, "playing", action == "play")
    return {"ok": True}


def set_shuffle(enabled):
    if type(enabled) is not bool:
        return {"ok": False, "reason": "invalid"}
    player = active_player()
    if not player:
        return {"ok": False, "reason": "not_running"}
    current = player_state(player)["shuffle"]
    if current is None:
        return {"ok": False, "reason": "unavailable"}
    if current is enabled:
        return {"ok": True}
    result = query(BUS + ["set-property", player, PLAYER_PATH, INTERFACE,
                          "Shuffle", "b", "true" if enabled else "false"])
    if not result or result.returncode != 0:
        return {"ok": False, "reason": "unavailable"}
    return confirm_state(player, "shuffle", enabled)


def volume(player):
    if not player:
        return None
    r = query(BUS + ["get-property", player, PLAYER_PATH, INTERFACE, "Volume"])
    if r and r.returncode == 0:
        match = re.fullmatch(r"d (\d+(?:\.\d+)?)", r.stdout.strip())
        if match:
            return round(float(match[1]) * 100)
    return None


def adjust_volume(step):
    if type(step) is not int or step not in (-5, 5):
        return {"ok": False}
    player = active_player()
    current = volume(player)
    if current is None:
        return {"ok": False}
    target = max(0, min(100, current + step))
    r = query(BUS + ["set-property", player, PLAYER_PATH, INTERFACE, "Volume", "d", str(target / 100)])
    return {"ok": bool(r and r.returncode == 0)}


def wait_for_close(player):
    for _ in range(12):
        if active_player() != player:
            return {"ok": True}
        time.sleep(0.25)
    return {"ok": False}


def close_spotify():
    player = active_player()
    if not player:
        return {"ok": True}
    r = query(BUS + ["call", player, PLAYER_PATH, "org.mpris.MediaPlayer2", "Quit"])
    if r and r.returncode == 0 and wait_for_close(player)["ok"]:
        return {"ok": True}
    r = query(BUS + ["call", "org.freedesktop.DBus", "/org/freedesktop/DBus",
                     "org.freedesktop.DBus", "GetConnectionUnixProcessID", "s", player])
    m = re.fullmatch(r"u ([1-9][0-9]*)", r.stdout.strip()) if r and r.returncode == 0 else None
    if not m:
        return {"ok": False}
    pid = int(m[1])
    try:
        fd = os.pidfd_open(pid)
        try:
            proc = Path("/proc") / str(pid)
            if proc.stat().st_uid != os.getuid() or Path(os.readlink(proc / "exe")).name != "spotify":
                return {"ok": False}
            check = query(BUS + ["call", "org.freedesktop.DBus", "/org/freedesktop/DBus",
                                 "org.freedesktop.DBus", "GetConnectionUnixProcessID", "s", player])
            if not check or check.returncode or check.stdout.strip() != r.stdout.strip():
                return {"ok": False}
            signal.pidfd_send_signal(fd, signal.SIGTERM)
        finally:
            os.close(fd)
    except (AttributeError, OSError):
        return {"ok": False}
    return wait_for_close(player)


def launch_args(sources):
    if any(x in sources for x in ("DEB", "Nativo")) and shutil.which("spotify"):
        return [shutil.which("spotify"), "--ozone-platform=x11"]
    if "Flatpak" in sources:
        return ["/usr/bin/flatpak", "run", "com.spotify.Client", "--ozone-platform=x11"]
    if "Snap" in sources:
        return ["/snap/bin/spotify", "--ozone-platform=x11"]
    return None


def gaming_env():
    for proc in Path("/proc").glob("[0-9]*"):
        try:
            if proc.stat().st_uid != os.getuid() or (proc / "comm").read_text().strip() != "steam":
                continue
            if b"-gamepadui" not in (proc / "cmdline").read_bytes().split(b"\0"):
                continue
            if "gamescope-session-plus@steam.service" not in (proc / "cgroup").read_text():
                continue
            vals = dict(item.split(b"=", 1) for item in (proc / "environ").read_bytes().split(b"\0") if b"=" in item)
            if not re.fullmatch(rb":[0-9]+(?:\.0)?", vals.get(b"DISPLAY", b"")):
                continue
            env = dict(os.environ)
            for key in ("DISPLAY", "XAUTHORITY", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS"):
                env.pop(key, None)
                if key.encode() in vals:
                    env[key] = os.fsdecode(vals[key.encode()])
            env.pop("WAYLAND_DISPLAY", None)
            return env
        except OSError:
            continue
    return None


def open_spotify():
    if active_player():
        return {"ok": True, "reason": "already_running"}
    env = gaming_env()
    args = launch_args(detect()["sources"])
    if not env or not args:
        return {"ok": False}
    try:
        # Keep the child owned by the user; never run it through sudo.
        child = subprocess.Popen(args, env=env, stdin=subprocess.DEVNULL,
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                 start_new_session=True)
        try:
            child.wait(timeout=0.8)
        except subprocess.TimeoutExpired:
            import threading
            threading.Thread(target=child.wait, daemon=True).start()
        for _ in range(16):
            if active_player():
                return {"ok": True}
            time.sleep(0.5)
        return {"ok": False}
    except OSError:
        return {"ok": False}


class Plugin:
    async def spotify_status(self):
        return await asyncio.to_thread(detect)


    async def spotify_playback(self, action):
        return await asyncio.to_thread(playback, action)

    async def spotify_shuffle(self, enabled):
        return await asyncio.to_thread(set_shuffle, enabled)

    async def spotify_close(self):
        return await asyncio.to_thread(close_spotify)

    async def spotify_volume(self, step):
        return await asyncio.to_thread(adjust_volume, step)

    async def spotify_open(self):
        return await asyncio.to_thread(open_spotify)
