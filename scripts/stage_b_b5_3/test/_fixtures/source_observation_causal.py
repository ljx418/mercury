"""Synthetic owner composition, not native-media or operator qualification.

No pytest bootstrap, model, app, credential store or media decoder is used.
Only the download and physical observation boundaries are doubled. Cache,
pending-proof, callback and trace owners execute their real code.
"""

import hashlib
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
from unittest.mock import Mock, patch

from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity
from navia_runtime.modules.media_companion.acquisition.downloaders.yt_dlp import YtDlpMediaDownloader
from navia_runtime.modules.media_companion.acquisition import timeline_provenance as timeline
from navia_runtime.modules.media_companion.acquisition.task_artifacts import TaskArtifactSandbox
from navia_runtime.modules.media_companion.media_cache import MediaDownloadCache
from navia_runtime.modules.media_companion.source_producer_diagnostics import ProducerTrace, encode_premux_failure


def run(kind):
    task = "media_task_" + "6" * 32
    identity = MediaIdentity("bilibili", "BV11fixture", "41828944992", "p1", 1, 1, 1.2)
    source = "portal:bilibili:BV11fixture:41828944992:p1"
    context = {"acquisitionRecordId": "mar_" + "2" * 32,
               "dependencyGeneration": "depgen_" + "4" * 64, "consentRevision": 1}
    recorder = Mock()
    trace = ProducerTrace(task_id=task, acquisition_record_id=context["acquisitionRecordId"], source_identity=source)
    downloads = 0
    observations = 0
    placeholder = b"authored non-media placeholder; never decoded"

    with tempfile.TemporaryDirectory(prefix="navia-source-causal-") as directory:
        root = Path(directory)
        cache = MediaDownloadCache(root / "cache", root / "cache.sqlite3")
        tool = Path("/usr/bin/true")
        tool_digest = hashlib.sha256(tool.read_bytes()).hexdigest()
        owner = YtDlpMediaDownloader(TaskArtifactSandbox(root / "sandbox"),
            yt_dlp=tool, yt_dlp_sha256=tool_digest,
            ffmpeg=tool, ffmpeg_sha256=tool_digest,
            media_cache=cache, consumption_recorder=recorder,
            acquisition_context_provider=lambda _: dict(context))

        def download(command, **kwargs):
            nonlocal downloads
            downloads += 1
            destination = Path(command[command.index("--output") + 1])
            destination.write_bytes(placeholder)
            if kind.startswith("wrapper"):
                wrapper = Path(command[command.index("--ffmpeg-location") + 1])
                config = json.loads((wrapper / "config.json").read_text())
                descriptor = config["factsDescriptor"]
                assert descriptor is not None
                if kind == "wrapper_null":
                    os.pwrite(descriptor, b"null", 0)
                elif kind != "wrapper_empty":
                    invocation_id = config["invocationId"]
                    cause = {"wrapper_time": timeline.OBSERVATION_CAUSE_TIME_EXHAUSTED,
                             "wrapper_size": timeline.OBSERVATION_CAUSE_SIZE_EXHAUSTED,
                             "wrapper_invalid": timeline.OBSERVATION_CAUSE_STATE_MALFORMED}.get(kind)
                    if kind == "wrapper_wrong_invocation":
                        # Keep an otherwise admissible typed time failure, changing only its binding.
                        invocation_id = ("1" if invocation_id[0] == "0" else "0") + invocation_id[1:]
                        cause = timeline.OBSERVATION_CAUSE_TIME_EXHAUSTED
                    error = timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED",
                        "synthetic", cause=cause, predicate_code="t107" if kind == "wrapper" else None)
                    payload = encode_premux_failure(error, operation="video_observation",
                        invocation_id=invocation_id)
                    os.pwrite(descriptor, payload, 0)
            formats = [{"format_id": "v1", "vcodec": "h264", "acodec": "aac",
                        "width": 64, "height": 48, "protocol": "https"}]
            document = {"schemaVersion": "navia-selected-source/internal-v1", "adapterId": "bilibili",
                        "bvid": identity.media_id, "playbackUnit": identity.playback_unit_id,
                        "part": identity.part_id, "partIndex": 1, "selectedFormatIds": ["v1"]}
            events = "NAVIA_PP:MoveFiles:started\nNAVIA_PP:MoveFiles:finished\n"
            if kind.startswith("wrapper"):
                events = "NAVIA_PP:Merger:started\nNAVIA_PP:Merger:finished\n" + events
            output = "NAVIA_FORMATS:" + json.dumps(formats) + "\nNAVIA_SOURCE_ID:" + json.dumps(document)
            output += '\nNAVIA_DOWNLOAD_ID:"BV11fixture_p1"\nNAVIA_DOWNLOAD_COMPLETE:"BV11fixture_p1"\n'
            return subprocess.CompletedProcess(command, 0, output, events)

        def observe(path, *, _budget, **kwargs):
            nonlocal observations
            observations += 1
            if kind == "time":
                _budget.limits = timeline.ObserverLimits(wall_clock_milliseconds=0)
                _budget.check()
            if kind == "size":
                _budget.limits = timeline.ObserverLimits(metadata_bytes=64)
                _budget.encode({"payload": [1000000] * 40})
            if kind == "invalid":
                _budget.encode({"payload": {1: "invalid key"}})
            errors = {"os": OSError("synthetic"), "value": ValueError("synthetic"),
                      "attribute": AttributeError("synthetic"), "unknown": RuntimeError("synthetic"),
                      "timeline": timeline.TimelineProvenanceError("DISPLAY_TIME_MAPPING_UNSUPPORTED", "synthetic", predicate_code="t107")}
            raise errors[kind]

        owner._run = download
        credentials = [{"name": "SESSDATA", "value": "synthetic-offline-only-" + "9" * 32,
                        "domain": ".bilibili.com", "path": "/", "secure": True,
                        "httpOnly": True, "sameSite": "no_restriction", "expirationDate": None}]
        # These tests never launch a native tool or contact any network.
        with patch.object(subprocess, "Popen") as spawn, patch.object(socket, "socket") as network, \
                patch.object(timeline, "probe_identity", return_value="1" * 64), \
                patch.object(timeline, "observe_container", side_effect=observe):
            if kind == "cache_hit":
                cache.get_or_create(source, lambda target: target.write_bytes(b"synthetic cached placeholder"))
            path = owner._cached_video(identity, credentials, task_id=task, producer_trace=trace)
            proof_before_finalization = task in owner._pending_proofs
            mapping = owner._finalize_mapping(task, identity, path, producer_trace=trace)
            owner._record_consumption(task, identity, path, producer_trace=trace)
            spawn.assert_not_called()
            network.assert_not_called()
        recorder.assert_not_called()
        result = {"kind": kind, "downloads": downloads, "observations": observations,
                  "cacheEntryPresent": cache.lookup_exact(source) is not None,
                  "legacyDownloadBytesPreserved": path.read_bytes() == placeholder if kind.startswith("wrapper") else None,
                  "mappingProduced": mapping is not None,
                  "pendingProofBeforeFinalization": proof_before_finalization,
                  "pendingProofPresent": task in owner._pending_proofs,
                  "stages": {stage: trace.stage_fact(stage) for stage in (
                      "pending_proof", "mapping_finalization", "callback_dispatch", "qualification", "write_completion")},
                  "observation": trace.observation_fact(), "recorderCalls": recorder.call_count}
        cache._conn.close()
    result["ownedRootRemoved"] = not root.exists()
    return result


print(json.dumps(run(sys.argv[1]), separators=(",", ":")))
