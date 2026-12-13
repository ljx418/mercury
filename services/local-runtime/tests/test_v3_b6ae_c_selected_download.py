"""Pinned Bili extractor/CLI, authored responses, and no network or downloads."""

from __future__ import annotations

import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import time

import pytest

from navia_runtime.modules.media_companion.dependencies import catalog


ROOT = Path(__file__).resolve().parents[3]
TOOL = (ROOT / ".navia/managed-tools/versions/yt-dlp" / catalog.YT_DLP_VERSION
        / catalog.YT_DLP_EXPECTED_SHA256 / "yt-dlp")


# Executed in a private interpreter so no foreign yt-dlp module/profiler can
# escape the fixture. All observed hooks are the actual pinned code objects.
SCRIPT = r'''
import contextlib
import http.client
import io
import json
import os
from pathlib import Path
import socket
import sys
import tempfile
import time
from types import SimpleNamespace

def no_network(*args, **kwargs):
    raise AssertionError("selected-source fixtures cannot access a network")

socket.create_connection = no_network
socket.getaddrinfo = no_network
socket.socket.connect = no_network
socket.socket.connect_ex = no_network

from navia_runtime.modules.media_companion.acquisition import selected_download as selected
from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity

owned_parent = globals().get("_owned_parent_transport", False)
owned_case = globals().get("_owned_parent_case") if owned_parent else None
if owned_parent:
    cli = sys.argv[1:]
    def flag(name):
        return cli[cli.index(name) + 1]
    tool_path, sha, mode = Path(flag("--tool")), flag("--tool-sha256"), "transport-owned-parent"
else:
    tool_path, sha, mode = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
tool, hooks = selected.load_verified_tool(tool_path, sha)
from yt_dlp.extractor.bilibili import BiliBiliIE
transport = mode.startswith("transport-")
if transport:
    mode = mode.removeprefix("transport-")
media_host = "fixture.bilivideo.com" if transport else "media.invalid"
json_wire_modes = {"valid-json", "malformed-json", "mislabeled-json", "sniffed-json"}

identity = MediaIdentity("bilibili", "BV11fixture", "123", "p1", 1, 2, 2.0)
if owned_parent:
    identity = MediaIdentity("bilibili", flag("--bvid"), flag("--cid"), flag("--part"),
                             int(flag("--part-index")), int(flag("--part-count")), float(flag("--duration-seconds")))
    assert 1 <= identity.part_index <= identity.part_count <= 16
if mode in {"materializer-embedded", "materializer-api"}:
    from navia_runtime.modules.media_companion.product_materializer import MediaProductMaterializer
    identity = MediaProductMaterializer._media_identity("portal:bilibili:BV11fixture:123:p1")
    assert identity.part_count == 1 and identity.duration_seconds == 1.0
if mode == "missing-current-page":
    identity = MediaIdentity("bilibili", "BV11fixture", "456", "p2", 2, 2, 3.0)
cid = int(identity.playback_unit_id) if owned_parent else 123
if "wrong-cid" in (mode, owned_case):
    cid = 999
pages = [{"cid": cid, "page": 1, "duration": 2, "part": "owned-one"},
         {"cid": 456, "page": 2, "duration": 3, "part": "owned-two"}]
if owned_parent:
    pages = [{"cid": cid if n == identity.part_index else 1000 + n, "page": n, "duration": 2, "part": "owned"}
             for n in range(1, identity.part_count + 1)]
state = {"videoData": {"bvid": identity.media_id, "cid": cid, "pages": pages,
                       "title": "owned synthetic page", "rights": {}}}
if mode in {"count-disagreement", "missing-current-page"}:
    state["videoData"]["pages"] = pages[:1]
if mode == "duration-disagreement":
    pages[0]["duration"] = 9
if mode == "wrong-page-index":
    pages[0]["page"] = 2

def dash():
    if mode in {"production-expression-audio", "first-rail", "remux-failed", "cancelled-wire"}:
        # The authored DASH audio track: the production ingress merges the
        # selected video with the best audio track, so the REAL merge is
        # TWO representations and the selected source document is the
        # legacy internal-v1 pair.
        return {"timelength": 2000, "dash": {"video": [{
            "id": 80, "baseUrl": f"https://{media_host}/owned-80.m4s?private=not-projected",
            "mimeType": "video/mp4", "codecs": "avc1.64001f", "width": 64, "height": 48,
        }], "audio": [{
            "id": 30280, "baseUrl": f"https://{media_host}/owned-audio.m4s?private=not-projected",
            "mimeType": "audio/mp4", "codecs": "mp4a.40.2",
        }]}}
    # The genuinely no-audio offer: the pinned extractor leaves the
    # video's audio codec UNSPECIFIED and the production ingress selects
    # it through its combined-container fallback.
    videos = [{
        "id": 80, "baseUrl": f"https://{media_host}/owned-80.m4s?private=not-projected",
        "mimeType": "video/mp4", "codecs": "avc1.64001f", "width": 64, "height": 48,
    }]
    if owned_case == "ranking-refused":
        videos.append({**videos[0], "id": 32, "baseUrl": f"https://{media_host}/owned-32.m4s?private=not-projected"})
    return {"timelength": 2000, "dash": {"video": videos}}

def legacy(quality):
    return {"timelength": 2000, "quality": quality, "accept_quality": [80, 32],
            "support_formats": [{"quality": quality, "new_description": "480p"}],
            "durl": [{"url": "https://media.invalid/owned.mp4?private=not-projected", "length": 2000}]}

embedded = legacy(80) if mode in {"quality", "wrong-extra-quality"} else dash()
html = ("<script>window.__INITIAL_STATE__=" + json.dumps(state) + ";</script>"
        "<script>window.__playinfo__=" + json.dumps({"data": embedded}) + ";</script>")
requests = []

real_request_page = BiliBiliIE._request_webpage
real_read_page = BiliBiliIE._webpage_read_content

def request_page(self, url, *args, **kwargs):
    if transport and mode in json_wire_modes and getattr(url, "url", url).startswith("https://api.bilibili.com/"):
        return real_request_page(self, url, *args, **kwargs)
    requests.append("page")
    return SimpleNamespace(url=(url.replace("p=1", "p=2") if mode == "wrong-returned-page" else url))

def read_page(self, response, url, *args, **kwargs):
    if transport and mode in json_wire_modes and getattr(url, "url", url).startswith("https://api.bilibili.com/"):
        return real_read_page(self, response, url, *args, **kwargs)
    return html

real_download_json = BiliBiliIE._download_json

def download_json(self, url, *args, **kwargs):
    requests.append("pagelist" if "pagelist" in url else "playinfo")
    if transport and mode in json_wire_modes:
        assert "pagelist" in url
        return real_download_json(self, url, *args, **kwargs)
    if "pagelist" in url:
        return {"data": [{"page": 1, "part": "one"}, {"page": 2, "part": "two"}]}
    query = kwargs.get("query", {})
    if mode == "wrong-extra-quality" and query.get("qn") == 32 and not getattr(self, "wrong_call", False):
        self.wrong_call = True
        # Actual pinned method, another CID, during supplementary-quality work.
        self._download_playinfo(identity.media_id, 999, query={"qn": 32})
    return {"code": 0, "data": legacy(query.get("qn", 80)) if "quality" in mode else dash()}

if not owned_parent:
    BiliBiliIE._request_webpage = request_page
    BiliBiliIE._webpage_read_content = read_page
    BiliBiliIE._download_json = download_json
    BiliBiliIE._sign_wbi = lambda self, params, video_id: params
    BiliBiliIE.is_logged_in = property(lambda self: mode not in {"api", "materializer-api"})
    BiliBiliIE.extract_subtitles = lambda *args, **kwargs: {}
    BiliBiliIE.extract_comments = lambda *args, **kwargs: None

def chapters(self, *args, **kwargs):
    if transport and mode == "preselection":
        self._downloader.dl("must-not-open", {
            "url": f"https://{media_host}/owned-80.m4s",
            "format_id": "80", "protocol": "https", "ext": "mp4",
        }, test=True)
    if mode == "exceptional-return":
        raise RuntimeError("owned normal-return refusal")
    if mode == "unattributed-formats":
        self.extract_formats(dash())
    return []

if not owned_parent:
    BiliBiliIE._get_chapters = chapters

#: The format expression of the REAL extraction.  The production case
#: uses the ACTUAL production ingress expression and the other modes keep
#: their own expression.
format_expression = "best"
if mode in {"production-expression", "production-expression-audio", "first-rail", "remux-failed", "cancelled-wire"}:
    from navia_runtime.modules.media_companion.acquisition.downloaders import yt_dlp as downloader
    format_expression = downloader.VIDEO_INGRESS_FORMAT_EXPRESSION

instances = []
original_observer = selected.SelectedDownloadObserver
class CapturedObserver(original_observer):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        instances.append(self)
    def _observe(self, *args, **kwargs):
        if mode == "callback-failure":
            raise RuntimeError("owned observer failure must not alter extraction")
        return super()._observe(*args, **kwargs)
selected.SelectedDownloadObserver = CapturedObserver

if mode == "foreign-origin":
    tool.__loader__ = None
if mode == "replaced-hook":
    BiliBiliIE.extract_formats = lambda *args: []

arguments = ["--ignore-config", "--no-plugin-dirs", "--no-update", "--no-playlist",
             "--no-cache-dir", "--simulate", "--no-colors", "--format", format_expression,
             f"https://www.bilibili.com/video/BV11fixture?p={identity.part_index}"]
if mode == "two-extractors":
    arguments.append(arguments[-1])

wire = []
class OfflineSocket:
    def __init__(self, host):
        self.host = host
    def sendall(self, request):
        line = request.split(b"\r\n", 1)[0]
        assert line.startswith(b"GET "), line
        self.target = line.split(b" ")[1].split(b"?")[0]
        wire.append(self.host)
        if owned_parent and globals().get("_owned_parent_wire_path") is not None:
            with open(_owned_parent_wire_path, "a", encoding="ascii") as record:
                record.write("media\n" if self.host == media_host else "metadata\n")
    def makefile(self, mode, *args, **kwargs):
        assert mode == "rb"
        if case == "cancelled-wire":
            os.write(stop_write, b"1")
        if owned_parent and self.host in {"www.bilibili.com", "api.bilibili.com"}:
            if self.host == "www.bilibili.com":
                assert self.target == f"/video/{identity.media_id}".encode("ascii")
                body, mimetype = html.encode("utf-8"), "text/html"
            else:
                assert self.target == b"/x/player/pagelist"
                body, mimetype = json.dumps({"code": 0, "data": pages}).encode("ascii"), "application/json"
            framing = (f"HTTP/1.1 200 OK\r\nContent-Type: {mimetype}\r\n"
                       f"Content-Length: {len(body)}\r\nConnection: close\r\n\r\n").encode("ascii")
            return io.BytesIO(framing + body)
        if self.host == "api.bilibili.com":
            body = b'{?' if case == "malformed-json" else b'{"data":[{"page":1,"part":"one"}]}'
            if case == "sniffed-json":
                body = b'{"data":[{"page":1,"part":"<meta charset=utf-16>"}]}'
            charset = "; charset=utf-16" if case == "mislabeled-json" else ""
            framing = (f"HTTP/1.1 200 OK\r\nContent-Type: application/json{charset}\r\n"
                       f"Content-Length: {len(body)}\r\nConnection: close\r\n\r\n").encode("ascii")
            return io.BytesIO(framing + body)
        status = {"http503": "503 Unavailable", "http416": "416 Range", "http416-partial": "416 Range", "redirect": "302 Found",
                  "first-rail": "503 Unavailable"}.get(case, "200 OK")
        location = f"Location: https://{media_host}/foreign\r\n" if case == "redirect" else ""
        payload = b"sample" if status.startswith("200") else b""
        n = len(payload) + (8 if case == "short-body" else 0)
        return io.BytesIO((f"HTTP/1.1 {status}\r\nContent-Length: {n}\r\n"
                           f"{location}Connection: close\r\n\r\n").encode("ascii") + payload)
    def close(self):
        pass

def connect(connection):
    assert connection.host == media_host or (
        case in json_wire_modes and connection.host == "api.bilibili.com"
    ) or (
        owned_parent and connection.host in {"www.bilibili.com", "api.bilibili.com"}
    )
    connection.sock = OfflineSocket(connection.host)
    if case == "cancelled-connect":
        os.write(stop_write, b"1")

if transport:
    case = owned_case or mode
    http.client.HTTPSConnection.connect = connect

if owned_parent:
    try:
        status = selected.transport_main(cli)
    finally:
        print("FIXTURE_ORDER6_COUNTS:" + json.dumps({
            "metadata": wire.count("www.bilibili.com") + wire.count("api.bilibili.com"),
            "media": wire.count(media_host),
        }))
    raise SystemExit(status)

out, err = io.StringIO(), io.StringIO()
before = sys.getprofile()
status, error = None, None
with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
    try:
        if transport:
            with tempfile.TemporaryDirectory(prefix="navia-selected-transport-fixture-") as root:
                root = Path(root)
                cookie = root / "auth.txt"
                cookie.write_text("# Netscape HTTP Cookie File\n", encoding="ascii")
                cookie.chmod(0o600)
                ffmpeg = root / "ffmpeg"
                ffmpeg.mkdir(mode=0o700)
                wrapper = ffmpeg / "ffmpeg"
                wrapper.write_text(
                    f"#!{sys.executable}\nimport sys\n"
                    "if sys.argv[1:] not in (['-version'], ['-bsfs']):\n"
                    "    sys.exit(19)\n"
                    "print('ffmpeg version 6.0')\n",
                    encoding="ascii",
                )
                wrapper.chmod(0o700)
                if mode == "http416-partial":
                    (root / "capture.mp4.part").write_bytes(b"owned synthetic partial")
                cli = ["--tool", str(tool_path), "--tool-sha256", sha, "--bvid", identity.media_id,
                       "--cid", identity.playback_unit_id, "--part", identity.part_id,
                       "--part-index", str(identity.part_index), "--part-count", str(identity.part_count),
                       "--duration-seconds", str(identity.duration_seconds),
                       "--cookies", str(cookie), "--ffmpeg-location", str(ffmpeg),
                       "--output", str(root / "capture.mp4"), "--max-filesize", "65536",
                       "--expected-format-id", "99" if mode == "wrong-selection" else "80"]
                if mode in {"first-rail", "remux-failed", "cancelled-wire"}:
                    cli.extend(["--expected-format-id", "30280"])
                stop_read, stop_write = os.pipe2(os.O_NONBLOCK | os.O_CLOEXEC)
                cli.extend(["--cancel-fd", str(stop_read), "--deadline-monotonic-ns",
                            str(time.monotonic_ns() + (0 if mode == "deadline" else 30_000_000_000))])
                if mode == "option-override":
                    cli.extend(["--", "-R", "1"])
                try:
                    status = selected.transport_main(cli)
                except SystemExit as exit:
                    status = exit.code
                finally:
                    os.close(stop_read)
                    os.close(stop_write)
        else:
            status = selected.run_selected_download(tool_path=tool_path, tool_sha256=sha,
                                                   identity=identity, argv=arguments)
    except Exception as exc:
        error = type(exc).__name__
markers = [json.loads(line[len("NAVIA_SOURCE_ID:"):]) for line in out.getvalue().splitlines()
           if line.startswith("NAVIA_SOURCE_ID:")]
cleared = all(i.frame is None and i.instance is None and i.page is None and i.context is None
              and not i.api_objects and not i.format_objects and not i.final_formats
              and i.selected_ids is None and not i.selected_objects
              and not i.declaration_by_id for i in instances)
print(json.dumps({"status": status, "error": error, "markers": markers, "sends": wire.count(media_host),
                  "metadataSends": wire.count("api.bilibili.com"),
                  "transportFacts": [line for line in out.getvalue().splitlines()
                                     if line.startswith("NAVIA_ORDER6_FACTS:")],
                  "transportCodes": [line.removeprefix("NAVIA_ORDER6_TRANSPORT:")
                                     for line in out.getvalue().splitlines()
                                     if line.startswith("NAVIA_ORDER6_TRANSPORT:")],
                  "requests": requests, "restored": sys.getprofile() is before,
                  "cleared": cleared,
                  "observerInvalid": [i.invalid for i in instances],
                  "extractCounts": [i.extract_count for i in instances]}))
'''

PARENT_TRANSPORT_FIXTURE = "_owned_parent_transport = True\n" + SCRIPT


def run_fixture(mode):
    assert TOOL.is_file(), "the frozen actual downloader is required, not a skipped capability"
    result = subprocess.run(
        [sys.executable, "-B", "-c", SCRIPT, str(TOOL), catalog.YT_DLP_EXPECTED_SHA256, mode],
        cwd=Path(__file__).resolve().parents[1], capture_output=True, text=True, timeout=30,
    )
    assert result.returncode == 0, result.stderr
    return json.loads(result.stdout)


@pytest.mark.parametrize(("mode", "sends", "code"), [
    ("positive", 1, "complete"),
    ("wrong-cid", 0, "selection_refused"),
    ("wrong-returned-page", 0, "selection_refused"),
    ("wrong-selection", 0, "selection_refused"),
    ("preselection", 0, "selection_refused"),
    ("http503", 1, "http_failed"),
    ("http416", 1, "http_failed"),
    ("http416-partial", 1, "http_failed"),
    ("redirect", 1, "http_failed"),
    ("short-body", 1, "response_read_failed"),
    ("first-rail", 1, "http_failed"),
    ("remux-failed", 2, "remux_failed"),
    ("cancelled-wire", 1, "cancelled"),
    ("cancelled-connect", 0, "cancelled"),
    ("deadline", 0, "deadline"),
])
def test_order6_transport_at_actual_http_send_boundary(mode, sends, code):
    result = run_fixture(f"transport-{mode}")
    assert result["error"] is None
    assert result["sends"] == sends, result
    assert result["transportCodes"] == [code], result
    assert result["transportFacts"] == []
    assert (result["status"] == 0) is (code == "complete")
    assert bool(result["markers"]) is (code == "complete")
    assert result["restored"] and result["cleared"]


def test_order6_transport_rejects_trailing_retry_override_before_extraction():
    result = run_fixture("transport-option-override")
    assert result["error"] is None
    assert result["status"] != 0
    assert not result["requests"] and result["sends"] == 0 and not result["markers"]


@pytest.mark.parametrize(("mode", "sends", "code"), [
    ("valid-json", 1, "complete"),
    ("malformed-json", 0, "response_invalid"),
    ("mislabeled-json", 0, "response_invalid"),
    ("sniffed-json", 1, "complete"),
])
def test_order6_transport_validates_metadata_before_media_send(mode, sends, code):
    result = run_fixture(f"transport-{mode}")
    assert result["error"] is None
    assert result["metadataSends"] == 1 and result["sends"] == sends, result
    assert (result["status"] == 0) is (code == "complete")
    assert result["transportCodes"] == [code]


@pytest.mark.parametrize(("permit_case", "expected_media", "code"), [
    ("exact", 1, "complete"),
    ("accepted_http_failure", 1, "http_failed"),
    ("pre_candidate", 0, "selection_refused"),
    ("wrong_nonce", 0, "selection_refused"),
    ("wrong_source", 0, "selection_refused"),
    ("wrong_sequence", 0, "selection_refused"),
    ("wrong_format", 0, "selection_refused"),
    ("duplicate", 0, "selection_refused"),
    ("eof", 0, "selection_refused"),
    ("cancel", 0, "cancelled"),
])
def test_order6_negotiated_child_requires_one_exact_permit(tmp_path, permit_case, expected_media, code):
    from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity
    from navia_runtime.modules.media_companion.acquisition.selected_download import verify_order6_selection

    identity = MediaIdentity("bilibili", "BV11fixture", "123", "p1", 1, 2, 2.0)
    cookie = tmp_path / "cookies.txt"
    cookie.write_text(
        "# Netscape HTTP Cookie File\n.bilibili.com\tTRUE\t/\tTRUE\t0\tSESSDATA\tsynthetic-offline\n",
        encoding="ascii",
    )
    cookie.chmod(0o600)
    ffmpeg = tmp_path / "ffmpeg"
    ffmpeg.mkdir()
    wrapper = ffmpeg / "ffmpeg"
    wrapper.write_text(f"#!{sys.executable}\nraise SystemExit(91)\n", encoding="ascii")
    wrapper.chmod(0o700)
    wire_path = tmp_path / "wire.txt"
    owned_case = {"accepted_http_failure": "http503", "pre_candidate": "wrong-cid"}.get(permit_case)
    script = (f"_owned_parent_wire_path = {str(wire_path)!r}\n"
              f"_owned_parent_case = {owned_case!r}\n" + PARENT_TRANSPORT_FIXTURE)
    nonce = "1" * 32
    deadline = time.monotonic_ns() + 20_000_000_000
    stop_r, stop_w = os.pipe2(os.O_NONBLOCK | os.O_CLOEXEC)
    peer, child_sock = socket.socketpair(socket.AF_UNIX, socket.SOCK_STREAM)
    child = None
    try:
        peer.settimeout(8)
        child = subprocess.Popen(
            [
                sys.executable, "-B", "-c", script, "--tool", str(TOOL), "--tool-sha256", catalog.YT_DLP_EXPECTED_SHA256,
                "--bvid", identity.media_id, "--cid", identity.playback_unit_id, "--part", identity.part_id,
                "--part-index", str(identity.part_index), "--part-count", str(identity.part_count),
                "--duration-seconds", str(identity.duration_seconds), "--cookies", str(cookie),
                "--ffmpeg-location", str(ffmpeg), "--output", str(tmp_path / "capture.mp4"), "--max-filesize", "65536",
                "--selection-policy", "frozen-ingress/v1", "--selection-fd", str(child_sock.fileno()),
                "--selection-nonce", nonce, "--cancel-fd", str(stop_r), "--deadline-monotonic-ns", str(deadline),
            ],
            cwd=Path(__file__).resolve().parents[1], pass_fds=(stop_r, child_sock.fileno()),
            text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        )
        child_sock.close()
        frame = bytearray()
        while data := peer.recv(16389 - len(frame)):
            frame.extend(data)
            assert len(frame) <= 16388
        submitted = permit_case != "pre_candidate"
        assert wire_path.read_text(encoding="ascii").splitlines() == ["metadata"] * (2 if submitted else 1)
        if not submitted:
            assert not frame
        else:
            assert len(frame) > 4 and int.from_bytes(frame[:4], "big") == len(frame) - 4
            candidate = json.loads(frame[4:])
            assert candidate["kind"] == "candidate" and candidate["nonce"] == nonce
            assert candidate["deadlineMonotonicNs"] == deadline and candidate["sequence"] == 1
            assert b"https://" not in frame and b"not-projected" not in frame and b"synthetic-offline" not in frame
            proposal = {key: candidate[key] for key in ("source", "formats", "selectedFormatIds")}
            approved = verify_order6_selection(TOOL, catalog.YT_DLP_EXPECTED_SHA256, identity, proposal)
            assert approved == ("80",)
            permit = {key: value for key, value in candidate.items() if key != "formats"}
            permit["kind"] = "permit"
            if permit_case == "wrong_nonce":
                permit["nonce"] = "2" * 32
            elif permit_case == "wrong_source":
                permit["source"]["cid"] = "321"
            elif permit_case == "wrong_sequence":
                permit["sequence"] = True  # bool must not compare equal to the integer sequence
            elif permit_case == "wrong_format":
                permit["selectedFormatIds"] = ["99"]
            elif permit_case == "cancel":
                os.write(stop_w, b"1")
            if permit_case not in {"eof", "cancel"}:
                body = json.dumps(permit, ensure_ascii=True).encode("ascii")
                reply = len(body).to_bytes(4, "big") + body
                peer.sendall(reply * (2 if permit_case == "duplicate" else 1))
            peer.shutdown(socket.SHUT_WR)
        stdout, stderr = child.communicate(timeout=8)
        assert (child.returncode == 0) is (code == "complete"), (stdout, stderr)
        lines = stdout.splitlines()
        facts_prefix, terminal = "NAVIA_ORDER6_FACTS:", f"NAVIA_ORDER6_TRANSPORT:{code}"
        assert [line for line in lines if line.startswith("NAVIA_ORDER6_TRANSPORT:")] == [terminal]
        wire = wire_path.read_text(encoding="ascii").splitlines()
        assert wire == ["metadata"] * (2 if submitted else 1) + ["media"] * expected_media
        expected_facts = {
            "schemaVersion": "navia-order6-transport-facts/internal-v1",
            "candidateSubmitted": submitted,
            "permitAccepted": permit_case in {"exact", "accepted_http_failure"},
            "metadataSends": wire.count("metadata"),
            "mediaSends": wire.count("media"),
            "railsCompleted": int(code == "complete"),
        }
        fact = facts_prefix + json.dumps(expected_facts, ensure_ascii=True, sort_keys=True, separators=(",", ":"))
        assert [line for line in lines if line.startswith(facts_prefix)] == [fact]
        assert lines.index(fact) + 1 == lines.index(terminal)
    finally:
        if child is not None and child.poll() is None:
            child.kill()
            child.communicate(timeout=5)
        peer.close()
        child_sock.close()
        os.close(stop_r)
        os.close(stop_w)


def test_order6_replay_rejects_ambiguous_order_and_missing_declaration_without_plugins(monkeypatch):
    from importlib import import_module

    from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity
    from navia_runtime.modules.media_companion.acquisition.selected_download import (
        Order6SelectionRankingRefused, load_verified_tool, verify_order6_selection,
    )

    load_verified_tool(TOOL, catalog.YT_DLP_EXPECTED_SHA256)
    ydl = import_module("yt_dlp.YoutubeDL")
    plugin_calls = []

    def foreign_plugin_hook():
        plugin_calls.append("called")
        raise RuntimeError("must not load a stale plugin")

    monkeypatch.setattr(ydl.all_plugins_loaded, "value", False)
    monkeypatch.setattr(ydl, "load_all_plugins", foreign_plugin_hook)

    identity = MediaIdentity("bilibili", "BV11fixture", "123", "p1", 1, 2, 2.0)
    declaration = {
        "videoCodec": "avc1.64001f", "audioCodec": None, "audioAbsent": True, "width": 64, "height": 48,
    }
    row = {
        "formatId": "80", "protocol": "https", "ext": "mp4", "videoCodec": "avc1.64001f",
        "audioCodec": None, "width": 64, "height": 48, "declaration": declaration,
    }
    alternative = {**row, "formatId": "79"}
    proposal = {
        "source": {"adapterId": "bilibili", "bvid": "BV11fixture", "cid": "123",
                   "partId": "p1", "partIndex": 1, "partCount": 2},
        "formats": [alternative, row],
        "selectedFormatIds": ["80"],
    }
    with pytest.raises(Order6SelectionRankingRefused):
        verify_order6_selection(TOOL, catalog.YT_DLP_EXPECTED_SHA256, identity, proposal)
    proposal["selectedFormatIds"] = ["79"]
    assert verify_order6_selection(TOOL, catalog.YT_DLP_EXPECTED_SHA256, identity, proposal) is None
    proposal["formats"].reverse()
    with pytest.raises(Order6SelectionRankingRefused):
        verify_order6_selection(TOOL, catalog.YT_DLP_EXPECTED_SHA256, identity, proposal)
    alternative["height"] = 720
    alternative["declaration"] = {**declaration, "height": 720}
    assert verify_order6_selection(TOOL, catalog.YT_DLP_EXPECTED_SHA256, identity, proposal) is None
    proposal["selectedFormatIds"] = ["80"]
    assert verify_order6_selection(TOOL, catalog.YT_DLP_EXPECTED_SHA256, identity, proposal) == ("80",)
    del row["declaration"]
    assert verify_order6_selection(TOOL, catalog.YT_DLP_EXPECTED_SHA256, identity, proposal) is None
    assert not plugin_calls and ydl.all_plugins_loaded.value is False


@pytest.mark.parametrize("mode,requests,ids,expected_version", [
    ("embedded", ["page", "pagelist"], ["80"], "navia-selected-source/internal-v2"),
    ("api", ["page", "pagelist", "playinfo"], ["80"], "navia-selected-source/internal-v2"),
    ("quality", ["page", "pagelist", "playinfo"], ["80"], "navia-selected-source/internal-v1"),
    ("count-disagreement", ["page", "pagelist"], ["80"], "navia-selected-source/internal-v2"),
    ("duration-disagreement", ["page", "pagelist"], ["80"], "navia-selected-source/internal-v2"),
    ("materializer-embedded", ["page", "pagelist"], ["80"], "navia-selected-source/internal-v2"),
    ("materializer-api", ["page", "pagelist", "playinfo"], ["80"], "navia-selected-source/internal-v2"),
])
def test_actual_pinned_extractor_attributes_embedded_api_and_quality_formats(
    mode, requests, ids, expected_version,
):
    """The pinned extractor attributes the selected source EXACTLY.

    The expected version is AUTHORED per case and never inferred from the
    actual output: the DASH and materializer modes carry the approved
    private internal-v2 eligibility profile and its exact declaration, the
    quality and DURL mode stays the private internal-v1 document and has
    no v2 field at all.  This --simulate fixture proves the attributed
    metadata ELIGIBILITY only: it is not a completed transport, a physical
    single A/V, a WAV, a mapping or a publication.
    """

    result = run_fixture(mode)
    assert result["error"] is None
    assert result["status"] == 0
    assert result["requests"] == requests
    expected = {
        "schemaVersion": expected_version, "adapterId": "bilibili",
        "bvid": "BV11fixture", "playbackUnit": "123", "part": "p1",
        "partIndex": 1, "selectedFormatIds": ids,
    }
    if expected_version == "navia-selected-source/internal-v2":
        expected["selectionProfile"] = "single-container-audio-unknown/v1"
        expected["selectedDeclaration"] = {
            "formatId": "80", "videoCodec": "avc1.64001f", "audioCodec": None,
            "width": 64, "height": 48, "protocolClass": "direct-http",
        }
    assert result["markers"] == [expected]
    assert result["restored"] and result["cleared"]
    assert "media.invalid" not in json.dumps(result["markers"])
    assert "owned synthetic page" not in json.dumps(result["markers"])


@pytest.mark.parametrize("mode", [
    "wrong-cid", "missing-current-page", "wrong-page-index", "wrong-returned-page",
    "unattributed-formats", "wrong-extra-quality", "two-extractors", "callback-failure",
])
def test_unproved_source_never_emits_marker_but_preserves_actual_legacy_extraction(mode):
    result = run_fixture(mode)
    assert result["error"] is None
    assert result["status"] == 0
    assert result["markers"] == []
    assert result["restored"] and result["cleared"]


def test_profile_exception_return_none_is_not_a_normal_extractor_return():
    result = run_fixture("exceptional-return")
    assert result["status"] == 1
    assert result["error"] is None
    assert result["observerInvalid"] == [True]
    assert result["extractCounts"] == [1]
    assert result["requests"] == ["page", "pagelist"]
    assert result["markers"] == []
    assert result["restored"] and result["cleared"]


@pytest.mark.parametrize("mode", ["foreign-origin", "replaced-hook"])
def test_loaded_code_identity_mismatch_fails_before_tool_or_request(mode):
    result = run_fixture(mode)
    assert result["error"] == "SelectedDownloadError"
    assert result["status"] is None
    assert result["requests"] == []
    assert result["markers"] == []
    assert result["restored"] and result["cleared"]


def test_wrong_frozen_digest_is_rejected_before_any_tool_import(monkeypatch):
    from navia_runtime.modules.media_companion.acquisition import selected_download

    imported = []

    def no_import(*args, **kwargs):
        imported.append(args)
        pytest.fail("an invalid tool identity must fail before import or execution")

    monkeypatch.setattr(selected_download.importlib, "import_module", no_import)
    with pytest.raises(selected_download.SelectedDownloadError):
        selected_download.load_verified_tool(TOOL, "0" * 64)
    assert imported == []


# The REAL pinned selector over AUTHORED metadata.  The selector is the
# frozen downloader code itself: the historical ingress expression and the
# ACTUAL production expression are compared on the SAME authored format
# sets, in a private interpreter with no network, and the selection
# outcome is never simulated.
SELECTOR_SCRIPT = r'''
import contextlib
import io
import json
import socket
import sys
from pathlib import Path

def no_network(*args, **kwargs):
    raise AssertionError("the selection oracle cannot access a network")

socket.create_connection = no_network
socket.getaddrinfo = no_network
socket.socket.connect = no_network
socket.socket.connect_ex = no_network

from navia_runtime.modules.media_companion.acquisition import selected_download as selected
from navia_runtime.modules.media_companion.acquisition.downloaders import yt_dlp as downloader

tool_path, sha = Path(sys.argv[1]), sys.argv[2]
case = sys.argv[3]
tool, _hooks = selected.load_verified_tool(tool_path, sha)
from yt_dlp import YoutubeDL

#: The HISTORICAL ingress expression of the bounded download.
HISTORICAL_EXPRESSION = "bv*[height<=480]+ba/b[height<=480]"

def video(format_id, vcodec, height, acodec="none", tbr=100, quality=1000, size=2048):
    """ONE authored video representation with the REAL pinned sort fields."""

    return {"format_id": format_id, "vcodec": vcodec, "acodec": acodec,
            "height": height, "width": (height * 4 // 3) if height else None,
            "resolution": (str(height) + "p") if height else "audio only",
            "quality": quality, "fps": 30, "tbr": tbr, "abr": 0,
            "filesize": size, "ext": "mp4", "protocol": "https",
            "url": "https://media.invalid/" + format_id + ".mp4"}

def audio(format_id):
    """ONE authored audio representation with the REAL pinned sort fields."""

    return {"format_id": format_id, "vcodec": "none", "acodec": "mp4a.40.2",
            "height": None, "width": None, "resolution": "audio only",
            "quality": 0, "fps": None, "tbr": 128, "abr": 128,
            "filesize": 512, "ext": "m4a", "protocol": "https",
            "url": "https://media.invalid/" + format_id + ".m4a"}

def combined(format_id, vcodec, height, acodec="mp4a.40.2"):
    item = video(format_id, vcodec, height, acodec=acodec, tbr=128, size=4096)
    item["abr"] = 128
    return item

KNOWN_AUDIO = audio("30216")

CASES = {
    # A higher ranked UNSUPPORTED video, a supported H.264 video and one
    # known audio track.
    "mixed": [video("80", "av01.0.08M.10", 480, tbr=2000),
              video("32", "avc1.64001f", 480, tbr=800), KNOWN_AUDIO],
    # The same mixed metadata with a supported HEVC variant.
    "mixed-hevc": [video("80", "av01.0.08M.10", 480, tbr=2000),
                    video("64", "hev1.1.6.L120.90", 480, tbr=1500), KNOWN_AUDIO],
    # Only an unsupported representation is offered.
    "unsupported-only": [video("80", "av01.0.08M.10", 480, tbr=2000), KNOWN_AUDIO],
    # The declared codec is unknown, null, missing or "none".
    "unknown-codec": [video("80", "unknown", 480, tbr=2000), KNOWN_AUDIO],
    "null-codec": [video("80", None, 480, tbr=2000), KNOWN_AUDIO],
    "missing-codec": [{"format_id": "80", "acodec": "none", "height": 480,
                        "width": 853, "ext": "mp4", "protocol": "https", "abr": 0,
                        "tbr": 2000, "filesize": 1024, "fps": 30}, KNOWN_AUDIO],
    "none-codec": [video("80", "none", 480, tbr=2000), KNOWN_AUDIO],
    # Codec-name LOOKALIKES of the admitted families.
    "lookalike": [video("80", "avc1x.64001f", 480, tbr=2000),
                   video("32", "h264x", 480, tbr=1500), KNOWN_AUDIO],
    # A WHITESPACE separated token after an admitted family and a prefix
    # lookalike: the bounded declaration admits neither of them.
    "whitespace": [video("80", "h264 extra", 480, tbr=2000),
                    video("32", "avc1.64001f 2", 480, tbr=1500), KNOWN_AUDIO],
    # An oversized video representation.
    "oversized": [video("32", "avc1.64001f", 1080, tbr=2000), KNOWN_AUDIO],
    # The combined container fallback.
    "combined-unsupported": [combined("dash-360", "mp4v.20.8", 360), KNOWN_AUDIO],
    "combined-supported": [combined("dash-360", "avc1.64001f", 360), KNOWN_AUDIO],
}

def select(expression, formats):
    """The REAL pinned selection of ONE authored offer.

    The offered formats are SORTED by the pinned sorter and the selector
    consumes that sorted list: the ordering is never a handwritten one.
    The selection iterator is MATERIALIZED inside the guarded block, so an
    exception is a FAILURE and it is never an empty eligible set.  The raw
    merged facts are retained and the projected tracks are the ACTUAL
    requested_formats of the merged selection; a single-container
    selection keeps its own single shape.
    """

    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        try:
            ydl = YoutubeDL({"quiet": True, "no_warnings": True})
            offered = {"formats": [dict(item) for item in formats]}
            ydl.sort_formats(offered)
            selector = ydl.build_format_selector(expression)
            chosen = list(selector({"formats": offered["formats"],
                                    "incomplete_formats": set(),
                                    "has_merged_format": False}))
        except Exception as exc:
            return {"error": type(exc).__name__, "selected": None, "merged": None}
    merged = []
    tracks = []
    for item in chosen:
        requested = item.get("requested_formats") if isinstance(item, dict) else None
        if requested:
            requested = list(requested)
            merged.append({"format_id": item.get("format_id"),
                           "requestedFormatIds": [entry.get("format_id") for entry in requested]})
            tracks.extend(requested)
        else:
            tracks.append(item)
    return {"error": None,
            "selected": [{"format_id": item.get("format_id"), "vcodec": item.get("vcodec"),
                          "acodec": item.get("acodec"), "height": item.get("height")}
                         for item in tracks],
            "merged": merged}

formats = CASES[case]
print(json.dumps({"historical": select(HISTORICAL_EXPRESSION, formats),
                  "production": select(downloader.VIDEO_INGRESS_FORMAT_EXPRESSION, formats)}))
'''


def run_selector(case):
    """The REAL pinned selection of ONE authored format set."""

    assert TOOL.is_file(), "the frozen actual downloader is required, not a skipped capability"
    result = subprocess.run(
        [sys.executable, "-B", "-c", SELECTOR_SCRIPT, str(TOOL),
         catalog.YT_DLP_EXPECTED_SHA256, case],
        cwd=Path(__file__).resolve().parents[1], capture_output=True, text=True, timeout=60,
    )
    assert result.returncode == 0, result.stderr
    return json.loads(result.stdout)


def test_the_historical_ingress_expression_admits_an_unsupported_representation():
    """The OLD ingress expression is the CAUSAL witness of the T107 domain.

    The higher ranked UNSUPPORTED representation wins the historical
    selection: the format that the physical proof owner cannot accept is
    the one that the old ingress actually chose.
    """

    result = run_selector("mixed")
    historical = result["historical"]["selected"]
    assert historical, "the historical expression must select a representation"
    assert historical[0]["format_id"] == "80", historical
    assert historical[0]["vcodec"].startswith("av01"), historical


@pytest.mark.parametrize("case,expected_video", [
    ("mixed", "32"), ("mixed-hevc", "64"),
])
def test_the_production_ingress_expression_selects_the_supported_representation(
    case, expected_video,
):
    """The PRODUCTION ingress selects the supported representation.

    The exact selected identity, the known audio and the height bound are
    asserted: a higher ranked unsupported representation is refused by the
    ingress and the supported H.264 or HEVC variant is the one that the
    bounded download would fetch.
    """

    result = run_selector(case)
    selected = result["production"]["selected"]
    assert selected, "the production expression must select an eligible representation"
    assert result["production"]["error"] is None, (case, result["production"])
    assert selected[0]["format_id"] == expected_video, selected
    assert selected[0]["vcodec"].split(".")[0] in ("avc1", "hev1", "hvc1", "avc3", "h264", "hevc"), selected
    assert selected[0]["height"] <= 480, selected
    assert selected[1]["format_id"] == "30216", selected
    assert selected[1]["acodec"] == "mp4a.40.2", selected
    # The RAW merged facts of the REAL pinned selection: the merge is ONE
    # object and its actual requested_formats are the two tracks.
    merged = result["production"]["merged"]
    assert len(merged) == 1, merged
    assert merged[0]["requestedFormatIds"] == [expected_video, "30216"], merged


@pytest.mark.parametrize("case", [
    "unsupported-only", "unknown-codec", "null-codec", "missing-codec", "none-codec",
    "lookalike", "whitespace", "oversized", "combined-unsupported",
])
def test_the_production_ingress_expression_refuses_every_ineligible_representation(case):
    """An ineligible representation NEVER escapes the ingress.

    An unsupported-only offer, an unknown, a null, a missing or a "none"
    codec, a codec-name lookalike, a whitespace separated declaration, an
    oversized video and an unsupported combined container fallback are all
    refused: nothing is selected and the existing acquisition refusal owns
    the outcome.  An EXCEPTION is a failure and it is never an empty
    eligible set.
    """

    result = run_selector(case)
    assert result["production"]["selected"] == [], (case, result["production"])
    assert result["production"]["error"] is None, (case, result["production"])


def test_the_supported_combined_container_fallback_stays_eligible():
    """A supported combined container is still selected.

    The ingress is a FILTER and not a new decoder: a supported combined
    container keeps its eligibility and its own declaration.
    """

    result = run_selector("combined-supported")
    selected = result["production"]["selected"]
    assert selected, "the supported combined container must stay eligible"
    assert any(item["format_id"] == "dash-360" for item in selected), selected


def test_the_production_expression_keeps_the_genuinely_unknown_audio_of_the_profile():
    """The UNKNOWN audio of the eligible profile is retained, not relabelled.

    The REAL pinned extraction and the ACTUAL production ingress
    expression select the supported video of the genuinely no-audio
    offer: the pinned extractor leaves the video's audio codec
    UNSPECIFIED, the production ingress reaches that representation
    through its combined-container fallback and the result is ONE real
    selected representation.  The eligible known-video/unknown-audio
    profile keeps its own declaration and its null audio.  The
    eligibility is never a physical proof and the explicit absence of an
    audio codec is never relabelled into an unknown one.
    """

    result = run_fixture("production-expression")
    assert result["error"] is None, result
    assert result["status"] == 0, result
    markers = result["markers"]
    assert markers, result
    assert len(markers) == 1, markers
    marker = markers[0]
    assert marker["schemaVersion"] == "navia-selected-source/internal-v2", marker
    assert marker["selectedFormatIds"] == ["80"], marker
    assert marker["selectionProfile"] == "single-container-audio-unknown/v1", marker
    declaration = marker["selectedDeclaration"]
    assert declaration["formatId"] == "80", declaration
    assert declaration["videoCodec"].startswith("avc1"), declaration
    assert declaration["audioCodec"] is None, declaration
    assert declaration["height"] == 48, declaration
    assert result["restored"] and result["cleared"]


def test_the_production_expression_merges_the_selected_video_with_the_best_audio():
    """The production ingress MERGES the video with the best audio track.

    The REAL merge is TWO selected representations, so the selected
    source document is the legacy internal-v1 pair and the private
    single-container profile is NOT reachable through the production
    expression.  This is a SEPARATE control and it never substitutes
    the no-audio compatibility proof.
    """

    result = run_fixture("production-expression-audio")
    assert result["error"] is None, result
    assert result["status"] == 0, result
    markers = result["markers"]
    assert markers, result
    marker = markers[0]
    assert marker["schemaVersion"] == "navia-selected-source/internal-v1", marker
    assert "80" in marker["selectedFormatIds"], marker
    assert len(marker["selectedFormatIds"]) == 2, marker
    assert result["restored"] and result["cleared"]
