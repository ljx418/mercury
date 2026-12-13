from __future__ import annotations

import ctypes
import errno
from unittest.mock import Mock

import pytest

from navia_runtime.modules.media_companion.asr import asr_sandbox_launcher as sandbox


@pytest.fixture
def library(monkeypatch):
    library = Mock()
    library.seccomp_init.return_value = 0x123456789ABC
    library.seccomp_syscall_resolve_name.return_value = 1
    library.seccomp_rule_add.return_value = 0
    library.seccomp_load.return_value = 0
    factory = Mock(return_value=library)
    monkeypatch.setattr(sandbox.ctypes, "CDLL", factory)
    monkeypatch.setattr(sandbox.resource, "setrlimit", Mock())
    monkeypatch.setattr(sandbox.os, "sched_getaffinity", lambda _pid: set(range(12)))
    monkeypatch.setattr(sandbox.os, "sched_setaffinity", Mock())
    library.factory = factory
    return library


def test_native_context_has_pointer_width_and_keeps_the_frozen_limits(library):
    sandbox.apply_limits()
    library.factory.assert_called_once_with("libseccomp.so.2", use_errno=True)
    assert library.seccomp_init.argtypes == [ctypes.c_uint32]
    assert library.seccomp_init.restype is ctypes.c_void_p
    assert library.seccomp_rule_add.argtypes == [
        ctypes.c_void_p, ctypes.c_uint32, ctypes.c_int, ctypes.c_uint,
    ]
    assert library.seccomp_rule_add.restype is ctypes.c_int
    assert library.seccomp_load.argtypes == [ctypes.c_void_p]
    assert library.seccomp_load.restype is ctypes.c_int
    assert library.seccomp_release.argtypes == [ctypes.c_void_p]
    assert library.seccomp_release.restype is None
    assert library.seccomp_syscall_resolve_name.argtypes == [ctypes.c_char_p]
    assert library.seccomp_syscall_resolve_name.restype is ctypes.c_int
    context = library.seccomp_init.return_value
    library.seccomp_load.assert_called_once_with(context)
    library.seccomp_release.assert_called_once_with(context)
    assert [call.args[0] for call in library.seccomp_syscall_resolve_name.call_args_list] == [
        name.encode("ascii") for name in sandbox.NETWORK_SYSCALLS
    ]
    for call in library.seccomp_rule_add.call_args_list:
        assert call.args[0] == context
        assert call.args[1].value == 0x00050000 | errno.EPERM
        assert call.args[2:] == (1, 0)
    sandbox.resource.setrlimit.assert_called_once_with(
        sandbox.resource.RLIMIT_AS, (8 * 1024**3, 8 * 1024**3),
    )
    sandbox.os.sched_setaffinity.assert_called_once_with(0, set(range(8)))


def test_absent_native_context_never_loads_or_releases_an_invalid_pointer(library):
    library.seccomp_init.return_value = None
    with pytest.raises(OSError, match="seccomp_init failed"):
        sandbox.apply_limits()
    library.seccomp_rule_add.assert_not_called()
    library.seccomp_load.assert_not_called()
    library.seccomp_release.assert_not_called()


@pytest.mark.parametrize("operation", ["seccomp_rule_add", "seccomp_load"])
def test_native_refusal_releases_the_same_context_without_weakening_rules(library, operation):
    getattr(library, operation).return_value = -1
    with pytest.raises(OSError, match="seccomp[ _](rule|load)"):
        sandbox.apply_limits()
    library.seccomp_release.assert_called_once_with(library.seccomp_init.return_value)
    if operation == "seccomp_rule_add":
        library.seccomp_load.assert_not_called()
