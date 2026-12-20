from __future__ import annotations

import ctypes
import errno
import hashlib
import os
import resource
import stat
import sys
from pathlib import Path


LOW_RESOURCE_MEMORY_BYTES = 8 * 1024**3
NETWORK_SYSCALLS = (
    "socket", "socketpair", "connect", "accept", "accept4", "bind", "listen",
    "sendto", "recvfrom", "sendmsg", "recvmsg", "shutdown",
)


def apply_limits() -> None:
    resource.setrlimit(resource.RLIMIT_AS, (LOW_RESOURCE_MEMORY_BYTES, LOW_RESOURCE_MEMORY_BYTES))
    try:
        available = sorted(os.sched_getaffinity(0))
        os.sched_setaffinity(0, set(available[:8]))
    except (AttributeError, OSError):
        pass

    library = ctypes.CDLL("libseccomp.so.2", use_errno=True)
    library.seccomp_init.argtypes = [ctypes.c_uint32]
    library.seccomp_init.restype = ctypes.c_void_p
    library.seccomp_syscall_resolve_name.argtypes = [ctypes.c_char_p]
    library.seccomp_syscall_resolve_name.restype = ctypes.c_int
    # Declare the fixed prefix of the variadic API, including its pointer.
    library.seccomp_rule_add.argtypes = [
        ctypes.c_void_p, ctypes.c_uint32, ctypes.c_int, ctypes.c_uint,
    ]
    library.seccomp_rule_add.restype = ctypes.c_int
    library.seccomp_load.argtypes = [ctypes.c_void_p]
    library.seccomp_load.restype = ctypes.c_int
    library.seccomp_release.argtypes = [ctypes.c_void_p]
    library.seccomp_release.restype = None
    context = library.seccomp_init(ctypes.c_uint32(0x7FFF0000))
    if not context:
        raise OSError("seccomp_init failed")
    try:
        deny = ctypes.c_uint32(0x00050000 | errno.EPERM)
        for name in NETWORK_SYSCALLS:
            number = library.seccomp_syscall_resolve_name(name.encode("ascii"))
            if number < 0 or library.seccomp_rule_add(context, deny, number, 0) != 0:
                raise OSError(f"seccomp rule failed: {name}")
        if library.seccomp_load(context) != 0:
            raise OSError("seccomp_load failed")
    finally:
        library.seccomp_release(context)


def main() -> int:
    if len(sys.argv) < 2:
        return 125
    args = sys.argv[1:]
    pinned = args[0] == "--sha256"
    if pinned and len(args) < 3:
        return 125
    command = args[2:] if pinned else args
    executable = Path(command[0])
    if not executable.is_absolute() or not executable.is_file() or executable.is_symlink():
        return 125
    try:
        apply_limits()
    except OSError:
        return 126
    if pinned:
        # Execute the same open file that was hashed, even if its path is replaced.
        try:
            directory = os.open(executable.parent, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
            try:
                fd = os.open(executable.name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
            finally:
                os.close(directory)
            with os.fdopen(fd, "rb") as binary:
                metadata = os.fstat(fd)
                if not stat.S_ISREG(metadata.st_mode) or metadata.st_nlink != 1:
                    return 125
                if hashlib.file_digest(binary, "sha256").hexdigest() != args[1]:
                    return 125
                os.execve(fd, command, dict(os.environ))
        except OSError:
            return 125
        return 127
    os.execve(str(executable), command, dict(os.environ))
    return 127


if __name__ == "__main__":
    raise SystemExit(main())
