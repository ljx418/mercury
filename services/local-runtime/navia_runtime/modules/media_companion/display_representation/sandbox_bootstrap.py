"""Child side bootstrap for the GC-B6AE decode sandbox.

The parent Runtime starts this module as a short lived script inside a fresh
user/mount/network/pid namespace.  It builds a minimal chroot that contains
only the sealed interpreter, the sealed runtime libraries, the worker code and
the staging directory, applies the hard resource limits and the network
denial, and finally ``exec``s the decode worker.

Enforced boundaries (all kernel enforced, none of them a log claim):

* **network** -- the process runs in a fresh network namespace that has no
  interface (loopback stays down) and a seccomp filter that makes every
  socket creating syscall fail with ``EPERM``;
* **file system** -- the process runs in a fresh mount namespace and is
  ``chroot``ed into a tmpfs root that contains only the sealed paths, so no
  media file other than the inherited read-only descriptor can be opened;
* **memory / cpu / output size / descriptors / processes** -- ``setrlimit``
  limits that the kernel enforces and that a child cannot raise;
* **parent death** -- ``PR_SET_PDEATHSIG`` makes the worker die when its
  launcher dies, and the pid namespace makes the kernel kill every remaining
  descendant when the namespace init exits.

The module is package agnostic on purpose: it is executed by path inside the
sandbox and must not use relative imports.
"""

from __future__ import annotations

import ctypes
import json
import os
import resource
import shutil
import signal
import struct
import sys

MS_RDONLY = 1
MS_BIND = 4096
MS_REC = 16384
MS_REMOUNT = 32

# seccomp return actions.
SECCOMP_RET_KILL = 0x00000000
SECCOMP_RET_ERRNO = 0x00050001
SECCOMP_RET_ALLOW = 0x7FFF0000

# BPF opcodes (classic BPF).
_BPF_LD_W_ABS = 0x20
_BPF_JMP_JEQ_K = 0x15
_BPF_JMP_JGE_K = 0x35
_BPF_RET_K = 0x06

_AUDIT_ARCH_X86_64 = 0xC000003E
_X32_SYSCALL_BIT = 0x40000000

#: Syscall numbers that are refused inside the decode sandbox.
#:
#: The socket family denies every network path; the namespace family denies
#: escaping the mount/pid/user namespace; the remaining entries deny
#: privilege escalation and process injection.
BLOCKED_SYSCALLS = (
    # network
    41,  # socket
    42,  # connect
    43,  # accept
    44,  # sendto
    45,  # recvfrom
    46,  # sendmsg
    47,  # recvmsg
    49,  # bind
    50,  # listen
    53,  # socketpair
    # namespace / mount escape
    155,  # pivot_root
    161,  # chroot
    165,  # mount
    166,  # umount2
    272,  # unshare
    308,  # setns
    # process injection / privilege escalation
    101,  # ptrace
    246,  # kexec_load
    248,  # add_key
    249,  # request_key
    250,  # keyctl
    298,  # perf_event_open
    303,  # name_to_handle_at
    304,  # open_by_handle_at
    310,  # process_vm_readv
    311,  # process_vm_writev
    313,  # finit_module
    321,  # bpf
    323,  # userfaultfd
)


class BootstrapError(RuntimeError):
    """Raised when the sandbox cannot be established."""


def _libc() -> ctypes.CDLL:
    return ctypes.CDLL("libc.so.6", use_errno=True)


def _mount(libc, source, target, fstype, flags=0, data=None):
    result = libc.mount(
        source.encode() if source else None,
        target.encode(),
        fstype.encode() if fstype else None,
        flags,
        data,
    )
    if result != 0:
        errno = ctypes.get_errno()
        raise BootstrapError(f"mount {source!r} -> {target!r} failed: errno {errno}")


def _bind(libc, source, target, read_only):
    _mount(libc, source, target, None, MS_BIND | MS_REC)
    if read_only:
        try:
            _mount(libc, None, target, None, MS_REMOUNT | MS_BIND | MS_RDONLY)
        except BootstrapError:
            # A filesystem that refuses a read-only remount is not fatal for the
            # sandbox boundary (the chroot and the network denial still hold),
            # but the caller is told so it can refuse to publish.
            raise


def _symlink(link_path, target):
    if os.path.islink(link_path) or os.path.exists(link_path):
        return
    os.symlink(target, link_path)


def _statement(code, k, jt=0, jf=1):
    # ``jf`` is never 0: the seccomp verifier of the current WSL2 kernel
    # crashes the installer for a zero false offset.
    return struct.pack("HBBI", code, jt, jf, k)


def install_seccomp(libc):
    """Install the socket/namespace denial filter.

    ``NO_NEW_PRIVS`` is set first so the filter cannot be relaxed later.
    """

    program = [
        _statement(_BPF_LD_W_ABS, 4),
        _statement(_BPF_JMP_JEQ_K, _AUDIT_ARCH_X86_64, 1, 0),
        _statement(_BPF_RET_K, SECCOMP_RET_KILL),
        _statement(_BPF_LD_W_ABS, 0),
        _statement(_BPF_JMP_JGE_K, _X32_SYSCALL_BIT, 0, 1),
        _statement(_BPF_RET_K, SECCOMP_RET_KILL),
    ]
    for number in BLOCKED_SYSCALLS:
        program.append(_statement(_BPF_JMP_JEQ_K, number, 0, 1))
        program.append(_statement(_BPF_RET_K, SECCOMP_RET_ERRNO))
    program.append(_statement(_BPF_RET_K, SECCOMP_RET_ALLOW))

    class SockFprog(ctypes.Structure):
        _fields_ = [("len", ctypes.c_ushort), ("filter", ctypes.c_void_p)]

    buffer = ctypes.create_string_buffer(b"".join(program), len(program) * 8)
    fprog = SockFprog(len(program), ctypes.cast(buffer, ctypes.c_void_p))

    libc.prctl.restype = ctypes.c_int
    libc.prctl.argtypes = [
        ctypes.c_int,
        ctypes.c_ulong,
        ctypes.c_ulong,
        ctypes.c_ulong,
        ctypes.c_ulong,
    ]
    if libc.prctl(38, 1, 0, 0, 0) != 0:  # PR_SET_NO_NEW_PRIVS
        raise BootstrapError("PR_SET_NO_NEW_PRIVS failed")
    if libc.prctl(22, 2, ctypes.addressof(fprog), 0, 0) != 0:  # PR_SET_SECCOMP
        raise BootstrapError(f"PR_SET_SECCOMP failed: errno {ctypes.get_errno()}")


def apply_rlimits(limits):
    """Apply the hard resource limits (kernel enforced, not raisable)."""

    mapping = {
        "addressSpaceBytes": resource.RLIMIT_AS,
        "cpuSeconds": resource.RLIMIT_CPU,
        "fileSizeBytes": resource.RLIMIT_FSIZE,
        "openFiles": resource.RLIMIT_NOFILE,
        "processes": resource.RLIMIT_NPROC,
    }
    for key, limit in mapping.items():
        value = limits.get(key)
        if value is None:
            continue
        _soft, hard = resource.getrlimit(limit)
        if hard != resource.RLIM_INFINITY:
            value = min(int(value), hard)
        resource.setrlimit(limit, (int(value), int(value)))


def build_sandbox(config):
    """Create the tmpfs root, bind the sealed paths and chroot into it."""

    libc = _libc()
    root = config["sandboxRoot"]
    os.makedirs(root, exist_ok=True)
    _mount(libc, "tmpfs", root, "tmpfs", 0)

    for relative in ("usr", "proc", "etc", "venv", "venv/lib", "venv/bin", "dp", "work"):
        os.makedirs(os.path.join(root, relative), exist_ok=True)

    _bind(libc, "/usr", os.path.join(root, "usr"), read_only=True)
    _symlink(os.path.join(root, "lib"), "usr/lib")
    _symlink(os.path.join(root, "lib64"), "usr/lib64")
    _symlink(os.path.join(root, "bin"), "usr/bin")
    _symlink(os.path.join(root, "sbin"), "usr/sbin")
    _mount(libc, "proc", os.path.join(root, "proc"), "proc", 0)

    loader_cache = os.path.join(root, "etc", "ld.so.cache")
    open(loader_cache, "wb").close()
    _bind(libc, "/etc/ld.so.cache", loader_cache, read_only=True)

    _bind(libc, config["venvLibDir"], os.path.join(root, "venv", "lib"), read_only=True)
    _bind(libc, config["packageDir"], os.path.join(root, "dp"), read_only=True)
    _bind(libc, config["workDir"], os.path.join(root, "work"), read_only=False)

    interpreter_target = os.path.join(root, "venv", "bin", "python3")
    shutil.copyfile(config["interpreterSource"], interpreter_target)
    os.chmod(interpreter_target, 0o755)
    _symlink(os.path.join(root, "venv", "bin", "python3.12"), "python3")
    with open(os.path.join(root, "venv", "pyvenv.cfg"), "w", encoding="utf-8") as handle:
        handle.write(config["pyvenvCfg"])
    return libc


def main(argv):
    if len(argv) != 2:
        print("usage: sandbox_bootstrap.py <config.json>", file=sys.stderr)
        return 2
    with open(argv[1], "r", encoding="utf-8") as handle:
        config = json.load(handle)

    libc = build_sandbox(config)
    os.chroot(config["sandboxRoot"])
    os.chdir("/work")
    apply_rlimits(config.get("rlimits", {}))
    if config.get("seccomp", True):
        install_seccomp(libc)
    # PR_SET_PDEATHSIG: die with the launcher, so a parent death cannot leave
    # an orphan decoder behind.
    libc.prctl(1, signal.SIGKILL, 0, 0, 0)
    os.execv(config["interpreterTarget"], config["execArgv"])
    return 1  # pragma: no cover - execv does not return


if __name__ == "__main__":
    sys.exit(main(sys.argv))
