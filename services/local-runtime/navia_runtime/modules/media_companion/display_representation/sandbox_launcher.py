"""Single-threaded post-exec parent-death setup for the fixed sandbox chain.

Never run Python callbacks between fork and exec in the multithreaded Runtime.
This standalone script runs only after a fresh interpreter has exec'd.
"""

from __future__ import annotations

import ctypes
import os
import signal
import sys
from pathlib import Path


class LauncherError(RuntimeError):
    """The parent-death boundary could not be established."""


def arm_parent_death(expected_parent: int) -> None:
    if expected_parent <= 1 or os.getppid() != expected_parent:
        raise LauncherError("sandbox parent identity changed")
    libc = ctypes.CDLL("libc.so.6", use_errno=True)
    libc.prctl.restype = ctypes.c_int
    libc.prctl.argtypes = [
        ctypes.c_int, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_ulong,
    ]
    if libc.prctl(1, int(signal.SIGKILL), 0, 0, 0) != 0:  # PR_SET_PDEATHSIG
        raise LauncherError("sandbox parent-death setup failed")
    # Close the race where the Runtime died before the signal was armed.
    if os.getppid() != expected_parent:
        raise LauncherError("sandbox parent identity changed")


def unshare_command(config_path: str) -> list[str]:
    config = Path(config_path)
    if not config.is_absolute() or config.name != "sandbox-config.json":
        raise LauncherError("invalid sandbox configuration path")
    return [
        "/usr/bin/unshare",
        "--user", "--map-root-user", "--mount", "--net", "--pid",
        "--fork", "--kill-child=SIGKILL", "--mount-proc",
        "--propagation", "private",
        sys.executable, "-I",
        str(Path(__file__).resolve().with_name("sandbox_bootstrap.py")),
        str(config),
    ]


def main(argv: list[str]) -> int:
    try:
        if len(argv) != 3:
            raise LauncherError("invalid sandbox launcher arguments")
        expected_parent = int(argv[1])
        if str(expected_parent) != argv[1]:
            raise LauncherError("invalid sandbox parent identity")
        command = unshare_command(argv[2])
        arm_parent_death(expected_parent)
        os.execv(command[0], command)
    except (LauncherError, OSError, ValueError):
        # Never echo owned paths, ambient values or caller-supplied arguments.
        print("sandbox launcher boundary failed", file=sys.stderr)
        return 1
    return 1  # pragma: no cover - execv never returns


if __name__ == "__main__":
    sys.exit(main(sys.argv))
