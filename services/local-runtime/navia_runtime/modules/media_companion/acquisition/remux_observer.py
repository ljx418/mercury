"""Observe owned downloaded inputs before the existing FFmpeg merge deletes them.

The wrapper never copies media or changes the transform. Only bounded timeline
facts cross the wrapper boundary through a Runtime-owned memfd, never a file.
Unsupported inputs retain legacy acquisition but cannot acquire a display proof.
"""

from __future__ import annotations

import fcntl
import json
import os
import re
import stat
import sys
from pathlib import Path

from ..source_producer_diagnostics import (
    PREMUX_FAILURE_MAXIMUM_BYTES, encode_premux_failure, premux_failure_is_admissible,
)


MAXIMUM_FACT_BYTES = 16 * 1024**2
MEMFD_TARGET = "/memfd:navia-acquisition-proof (deleted)"
INVALID_FACTS = b"INVALID"
_PROBES = {("-version",), ("-bsfs",), ("-formats",), ("-codecs",)}
LEGACY_CONFIG_KEYS = {"executable", "mediaRoot", "factsOwnerPid", "factsOwnerStart", "factsDescriptor"}
CURRENT_CONFIG_KEYS = LEGACY_CONFIG_KEYS | {"invocationId"}
BOUNDED_CONFIG_KEYS = CURRENT_CONFIG_KEYS | {"schemaVersion", "audioTimingProfile"}


def parse_copy_remux(arguments: list[str], *, media_root: Path) -> tuple[list[Path], dict]:
    """Exact supported FFmpeg option grammar; no denylist or guessed config."""
    inputs = []
    configuration = {"overwrite": False, "stdinDisabled": False, "hideBanner": False, "logLevel": None,
                     "codec": None, "maps": [], "faststart": False, "container": "mp4"}
    flags = {"-y": "overwrite", "-nostdin": "stdinDisabled", "-hide_banner": "hideBanner"}
    seen = set()
    argument_shape = []
    output_options = False
    if not arguments or any(not isinstance(value, str) or "\x00" in value for value in arguments):
        raise ValueError("invalid merge arguments")
    index = 0
    while index < len(arguments) - 1:
        flag = arguments[index]
        if flag in flags:
            if flag in seen:
                raise ValueError("duplicate merge option")
            configuration[flags[flag]] = True
            seen.add(flag)
            argument_shape.append(flag)
            index += 1
            continue
        if flag not in {"-i", "-loglevel", "-v", "-c", "-map", "-movflags"} or index + 1 >= len(arguments) - 1:
            raise ValueError("unsupported merge option")
        value = arguments[index + 1]
        index += 2
        if flag == "-i":
            if output_options:
                raise ValueError("input follows an output option")
            raw = value[5:] if value.startswith("file:") else value
            candidate = Path(raw)
            if not candidate.is_absolute() or candidate.parent.resolve() != media_root.resolve():
                raise ValueError("merge input is outside the owned download root")
            metadata = candidate.lstat()
            if not stat.S_ISREG(metadata.st_mode) or metadata.st_nlink != 1:
                raise ValueError("merge input is not an owned regular file")
            inputs.append(candidate)
            protocol = "file:" if value.startswith("file:") else ""
            argument_shape.extend([flag, f"{protocol}<input:{len(inputs) - 1}>"])
        elif flag == "-map":
            output_options = True
            if re.fullmatch(r"[01]:[av]:0", value) is None or value in configuration["maps"]:
                raise ValueError("unsupported stream selection")
            configuration["maps"].append(value)
            argument_shape.extend([flag, value])
        else:
            key = {"-loglevel": "logLevel", "-v": "logLevel", "-c": "codec", "-movflags": "faststart"}[flag]
            if key in seen:
                raise ValueError("duplicate merge option")
            seen.add(key)
            if key in {"codec", "faststart"}:
                if not inputs:
                    raise ValueError("output option precedes inputs")
                output_options = True
            if key == "logLevel" and value in {"error", "warning", "info", "repeat+info"}:
                configuration[key] = value
            elif key == "codec" and value == "copy":
                configuration[key] = value
            elif key == "faststart" and value == "+faststart":
                configuration[key] = True
            else:
                raise ValueError("unsupported merge option value")
            argument_shape.extend([flag, value])
    if not 1 <= len(inputs) <= 2:
        raise ValueError("unsupported merge input count")
    if configuration["codec"] != "copy":
        raise ValueError("the transform is not a copy remux")
    if any(int(value[0]) >= len(inputs) for value in configuration["maps"]):
        raise ValueError("the selected input is absent")
    if len([value for value in configuration["maps"] if ":v:" in value]) != 1 or len([value for value in configuration["maps"] if ":a:" in value]) > 1:
        raise ValueError("the merge has no unique selected video/audio track")
    output = Path(arguments[-1].removeprefix("file:"))
    if not output.is_absolute() or output.parent.resolve() != media_root.resolve() or output.suffix != ".mp4":
        raise ValueError("unsupported merge output")
    if any(output.resolve() == path.resolve() for path in inputs):
        raise ValueError("merge output aliases an input")
    if output.is_symlink():
        raise ValueError("merge output is a symlink")
    if output.exists() and (not output.is_file() or output.stat().st_nlink != 1):
        raise ValueError("merge output is not an owned regular file")
    output_protocol = "file:" if arguments[-1].startswith("file:") else ""
    configuration["argumentShape"] = [*argument_shape, f"{output_protocol}<output:mp4>"]
    return inputs, configuration


#: The EXACT inner phases of ONE observation.  They are the inner
#: boundaries of the merge and they are the operations of a private
#: refusal.
OBSERVATION_PHASES = (
    "merge_observation", "video_observation", "video_serialization",
    "audio_observation", "audio_serialization", "merge_document_encoding",
)


def observe_merge_inputs(
    arguments: list[str], *, media_root: Path, _budget=None, _phase_observer=None,
    audio_timing_profile="exact-v1"
) -> dict:
    """Observe the ACTUAL merge inputs of ONE remux.

    The optional private observer is PER CALL and it is ABSENT by
    default: it is the only path by which a caller learns the phase that
    was really entered and it is never retained between invocations.  The
    phase is marked BEFORE the existing call of that boundary, it never
    performs IO, it never reads, it never retries and it never changes a
    budget.  No phase is ever inferred from an exception code, a message
    or a nearest line.
    """

    from .timeline_provenance import (
        observe_container, start_observation_budget,
        export_observation_budget,
    )

    def _mark(phase: str) -> None:
        if _phase_observer is None or phase not in OBSERVATION_PHASES:
            return
        _phase_observer(phase)

    budget = _budget if _budget is not None else start_observation_budget()
    budget.check()
    initial = export_observation_budget(budget)
    inputs, configuration = parse_copy_remux(arguments, media_root=media_root)
    selected_video = next(value for value in configuration["maps"] if ":v:" in value)
    _mark("video_observation")
    video_observation, observation = observe_container(
        inputs[int(selected_video[0])], stream_index=0, _budget=budget,
        _return_serialized=True, _on_serialize=lambda: _mark("video_serialization"),
    )
    selected_audio = next((value for value in configuration["maps"] if ":a:" in value), None)
    audio = None
    if selected_audio is not None:
        from .timeline_provenance import observe_audio_container

        _mark("audio_observation")
        audio_observation, audio = observe_audio_container(
            inputs[int(selected_audio[0])], stream_index=0, _budget=budget, timing_profile=audio_timing_profile,
            _return_serialized=True, _on_serialize=lambda: _mark("audio_serialization"),
        )
    _mark("merge_document_encoding")
    document = {
        "schemaVersion": "navia-premux-observation/internal-v1",
        "inputObservation": observation, "inputAudioObservation": audio,
        "configuration": configuration, "initialBudget": initial,
        "completedBudget": export_observation_budget(budget),
    }
    budget.encode(document)
    budget.check()
    return document


def _unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate private configuration key")
        result[key] = value
    return result


def _invalid_constant(value):
    raise ValueError("invalid private configuration constant")


def _load_config(config_path: str) -> dict:
    path = Path(config_path)
    descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(descriptor, "rb") as handle:
        metadata = os.fstat(handle.fileno())
        if (not stat.S_ISREG(metadata.st_mode) or metadata.st_nlink != 1
            or metadata.st_uid != os.geteuid() or metadata.st_mode & 0o077
            or metadata.st_size > MAXIMUM_FACT_BYTES):
            raise ValueError("the wrapper configuration is not private and bounded")
        payload = handle.read(MAXIMUM_FACT_BYTES + 1)
    if len(payload) > MAXIMUM_FACT_BYTES:
        raise ValueError("oversized wrapper configuration")
    config = json.loads(payload.decode("utf-8", "strict"), object_pairs_hook=_unique_object,
                        parse_constant=_invalid_constant)
    if not isinstance(config, dict) or set(config) not in (LEGACY_CONFIG_KEYS, CURRENT_CONFIG_KEYS, BOUNDED_CONFIG_KEYS):
        raise ValueError("unexpected wrapper configuration")
    if set(config) == BOUNDED_CONFIG_KEYS and (
        config["schemaVersion"] != "navia-remux-config/bounded-audio-v3"
        or config["audioTimingProfile"] != "bounded-audio-10ms/v3"
    ):
        raise ValueError("invalid bounded wrapper profile")
    if "invocationId" in config and (
        not isinstance(config["invocationId"], str)
        or re.fullmatch(r"[0-9a-f]{32}", config["invocationId"]) is None
    ):
        raise ValueError("invalid current wrapper invocation")
    if any(not isinstance(config[key], str) or not Path(config[key]).is_absolute()
           for key in ("executable", "mediaRoot")):
        raise ValueError("invalid wrapper paths")
    if (type(config["factsOwnerPid"]) is not int or not 1 < config["factsOwnerPid"] < 2**31
        or type(config["factsDescriptor"]) is not int or not 0 <= config["factsDescriptor"] < 2**31
        or not isinstance(config["factsOwnerStart"], str)
        or re.fullmatch(r"[1-9][0-9]{0,24}", config["factsOwnerStart"]) is None):
        raise ValueError("invalid facts owner identity")
    if not Path(config["executable"]).is_file() or not os.access(config["executable"], os.X_OK):
        raise ValueError("the fixed executable is unavailable")
    return config


def _validate_owner(config: dict) -> None:
    from ..task_store import process_start_token

    if process_start_token(config["factsOwnerPid"]) != config["factsOwnerStart"]:
        raise ValueError("the facts owner is absent or substituted")
    fields = Path(f'/proc/{config["factsOwnerPid"]}/stat').read_text(encoding="ascii").rsplit(") ", 1)[1].split()
    if len(fields) <= 19 or fields[0] in {"Z", "X", "x"} or fields[19] != config["factsOwnerStart"]:
        raise ValueError("the facts owner is not live")


def _owner_facts_path(config: dict) -> str:
    _validate_owner(config)
    path = f'/proc/{config["factsOwnerPid"]}/fd/{config["factsDescriptor"]}'
    if os.readlink(path) != MEMFD_TARGET:
        raise ValueError("the facts target is not the exact owned memfd")
    return path


def _open_facts(config: dict) -> int:
    path = _owner_facts_path(config)
    before = os.stat(path)
    descriptor = os.open(path, os.O_RDWR | os.O_CLOEXEC)
    try:
        actual = os.fstat(descriptor)
        after = os.stat(_owner_facts_path(config))
        if (not stat.S_ISREG(actual.st_mode) or actual.st_nlink != 0
            or (before.st_dev, before.st_ino) != (actual.st_dev, actual.st_ino)
            or (after.st_dev, after.st_ino) != (actual.st_dev, actual.st_ino)
            or os.readlink(f"/proc/self/fd/{descriptor}") != MEMFD_TARGET):
            raise ValueError("the facts descriptor changed during open")
        # Optional observation never queues or stalls the legacy transform.
        # Parent PP/completion events, not channel availability, govern proof.
        fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return descriptor
    except BaseException:
        os.close(descriptor)
        raise


def _write_facts(descriptor: int, payload: bytes) -> None:
    if not 0 < len(payload) <= MAXIMUM_FACT_BYTES:
        raise ValueError("observation transport is unbounded")
    os.ftruncate(descriptor, 0)
    view = memoryview(payload)
    offset = 0
    while offset < len(payload):
        written = os.pwrite(descriptor, view[offset:], offset)
        if written <= 0:
            raise OSError("observation transport write failed")
        offset += written
    os.ftruncate(descriptor, len(payload))


def _observe_to_transport(config: dict, arguments: list[str]) -> None:
    descriptor = _open_facts(config)
    try:
        operation = "occupied_descriptor"
        try:
            size = os.fstat(descriptor).st_size
            if size != 0:
                if "invocationId" in config and 0 < size <= PREMUX_FAILURE_MAXIMUM_BYTES:
                    try:
                        prior = os.pread(descriptor, size, 0)
                        previous = json.loads(prior.decode("utf-8", "strict"),
                                              object_pairs_hook=_unique_object, parse_constant=_invalid_constant)
                        if premux_failure_is_admissible(
                            previous, expected_invocation_id=config["invocationId"],
                            descriptor_bound=True, encoded_size=len(prior),
                        ):
                            # A later fixup must not erase the first failure.
                            # This is failure-only: prior success still poisons.
                            return
                    except Exception:
                        pass
                raise ValueError("a previous transform already owns the observation")
            from .timeline_provenance import start_observation_budget

            operation = "budget_initialization"
            budget = start_observation_budget()
            operation = "merge_observation"

            def _phase_observer(phase: str) -> None:
                nonlocal operation
                operation = phase

            document = observe_merge_inputs(
                arguments, media_root=Path(config["mediaRoot"]), _budget=budget,
                _phase_observer=_phase_observer,
                audio_timing_profile=config.get("audioTimingProfile", "exact-v1"),
            )
            operation = "encoding"
            payload = budget.encode(document)
            operation = "owner_revalidation"
            owner = os.stat(_owner_facts_path(config))
            actual = os.fstat(descriptor)
            if (owner.st_dev, owner.st_ino) != (actual.st_dev, actual.st_ino):
                raise ValueError("the facts owner replaced its descriptor")
            operation = "transport_write"
            _write_facts(descriptor, payload)
            operation = "final_budget_check"
            budget.check()
        except Exception as error:
            # Best effort only: unavailable/partial/old bytes cannot grant
            # proof. Parent requires the exact trusted PP/completion channel.
            if "invocationId" in config:
                try:
                    failure = encode_premux_failure(
                        error, operation=operation, invocation_id=config["invocationId"],
                    )
                    _write_facts(descriptor, failure)
                except Exception:
                    # Never recurse, retry native work, or refill its budget.
                    try:
                        _write_facts(descriptor, INVALID_FACTS)
                    except Exception:
                        pass
            else:
                _write_facts(descriptor, INVALID_FACTS)
    finally:
        # No FD is passed on. Even a close error retains CLOEXEC protection.
        os.close(descriptor)


def main(config_path: str, arguments: list[str]) -> int:
    try:
        config = _load_config(config_path)
        _validate_owner(config)
    except (OSError, ValueError, UnicodeError, IndexError, RecursionError):
        return 78
    executable = config["executable"]
    if tuple(arguments) not in _PROBES:
        try:
            _observe_to_transport(config, arguments)
        except (OSError, ValueError):
            # Transport is optional, unlike configuration/owner authority.
            # Do not retry or alter the actual legacy FFmpeg command.
            pass
    try:
        _validate_owner(config)
    except (OSError, ValueError, IndexError):
        return 78
    os.execv(executable, [executable, *arguments])
    return 78


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1], sys.argv[2:]))
