"""Pair only the bundled UX preview; invoked by the current-user setup UI."""
import os
import sys
import tempfile
from pathlib import Path

from navia_runtime.companion import read_config, write_config

EXTENSION_ID = "jmjganemebepphmnhidpgfkflgbpeapf"


def pair(home: Path) -> None:
    directory = home / ".navia"
    config = directory / "navia-managed.json"
    if directory.is_symlink() or config.is_symlink():
        raise ValueError("unsafe location")
    directory.mkdir(mode=0o700, exist_ok=True)
    if config.exists():
        previous = read_config(config)
        if previous["extensionId"] != EXTENSION_ID or previous["port"] != 17861:
            raise ValueError("different pairing")
        return
    with tempfile.TemporaryDirectory(dir=directory) as scratch:
        candidate = Path(scratch) / "pair.json"
        write_config(candidate, EXTENSION_ID, 17861)
        os.link(candidate, config)


if __name__ == "__main__":
    if len(sys.argv) != 1:
        sys.exit(2)
    try:
        import uvicorn  # noqa: F401
        import fastapi  # noqa: F401
        pair(Path.home())
    except (ImportError, OSError, ValueError, TypeError):
        sys.exit(1)
