"""Observe the pinned downloader's existing Bili source/format dataflow only."""

from __future__ import annotations

import argparse
import dis
import hashlib
import importlib
import json
from pathlib import Path
import re
import sys
from types import CodeType
from urllib.parse import parse_qs, urlsplit
import zipimport

from ..dependencies.catalog import YT_DLP_EXPECTED_BYTES, YT_DLP_EXPECTED_SHA256
from .contracts import MediaIdentity


class SelectedDownloadError(ValueError):
    """The loaded downloader is not the authorized pinned implementation."""


def _nested_code(code, qualname):
    if code.co_qualname == qualname:
        return code
    for value in code.co_consts:
        if isinstance(value, CodeType):
            found = _nested_code(value, qualname)
            if found is not None:
                return found
    return None


def load_verified_tool(tool_path: Path, tool_sha256: str):
    """Verify the archive AND the origins/code of the loaded observation hooks."""
    path = Path(tool_path).resolve(strict=True)
    if (tool_sha256 != YT_DLP_EXPECTED_SHA256 or path.stat().st_size != YT_DLP_EXPECTED_BYTES
            or hashlib.sha256(path.read_bytes()).hexdigest() != tool_sha256):
        raise SelectedDownloadError("the selected downloader does not match the frozen identity")

    def verify_origins():
        for name, module in tuple(sys.modules.items()):
            if name != "yt_dlp" and not name.startswith("yt_dlp."):
                continue
            loader = getattr(module, "__loader__", None)
            if not isinstance(loader, zipimport.zipimporter) or Path(loader.archive).resolve() != path:
                raise SelectedDownloadError("a loaded downloader module has a foreign code origin")

    verify_origins()
    sys.path.insert(0, str(path))
    try:
        tool = importlib.import_module("yt_dlp")
        bili = importlib.import_module("yt_dlp.extractor.bilibili")
        common = importlib.import_module("yt_dlp.extractor.common")
        ydl = importlib.import_module("yt_dlp.YoutubeDL")
        hooks = {
            "extract": bili.BiliBiliIE._real_extract,
            "page": common.InfoExtractor._download_webpage_handle,
            "json": common.InfoExtractor._search_json,
            "api": bili.BiliBiliIE._download_playinfo,
            "formats": bili.BiliBiliIE.extract_formats,
            "selected": ydl.YoutubeDL.process_info.__wrapped__,
        }
        # Verify all already loaded yt-dlp modules too: a cached foreign helper
        # must not become trusted merely because the top-level module is pinned.
        verify_origins()
        selected_wrapper = ydl.YoutubeDL.process_info
        if (selected_wrapper.__code__.co_freevars != ("func",)
                or selected_wrapper.__closure__[0].cell_contents is not hooks["selected"]):
            raise SelectedDownloadError("the selected-format wrapper has a foreign target")
        for function in (*hooks.values(), selected_wrapper, tool.main):
            if function.__module__ != "yt_dlp" and not function.__module__.startswith("yt_dlp."):
                raise SelectedDownloadError("a loaded downloader hook has a foreign code origin")
            module = sys.modules[function.__module__]
            expected = _nested_code(module.__loader__.get_code(module.__name__), function.__code__.co_qualname)
            if expected is None or expected != function.__code__:
                raise SelectedDownloadError("a loaded downloader hook differs from its pinned code")
        if hashlib.sha256(path.read_bytes()).hexdigest() != tool_sha256:
            raise SelectedDownloadError("the downloader changed while its code was loaded")
        return tool, hooks
    finally:
        sys.path.remove(str(path))


def _normal_return(frame):
    return dis.opname[frame.f_code.co_code[frame.f_lasti]] in {"RETURN_VALUE", "RETURN_CONST"}


def _cid(value):
    if type(value) is int and 0 < value <= 9007199254740991:
        return str(value)
    if type(value) is str and re.fullmatch(r"[1-9][0-9]{0,15}", value):
        return value
    raise ValueError("unobserved CID")


def _format_id(value):
    if type(value) is not str or not value or len(value.encode("utf-8")) > 128:
        raise ValueError("unbounded format identity")
    if any(ord(char) < 32 for char in value):
        raise ValueError("control character in format identity")
    if re.fullmatch(r"[A-Za-z0-9_.-]+", value) is None:
        raise ValueError("non-identifier format identity")
    return value


def _bounded_codec(value):
    """A KNOWN bounded codec declaration, never the literal none."""

    if type(value) is not str or not value or len(value.encode("utf-8")) > 64:
        return None
    if value.strip().lower() == "none":
        return None
    if re.fullmatch(r"[A-Za-z0-9_.-]{1,64}", value) is None:
        return None
    return value


def _bounded_dimension(value):
    """A positive bounded dimension, never a bool."""

    if type(value) is not int or isinstance(value, bool):
        return None
    if not 0 < value <= 16384:
        return None
    return value


def _declaration_of(item):
    """The ORIGINAL bounded declaration of ONE extractor format.

    It is captured at the real ``extract_formats`` return, BEFORE the later
    generic normalization can mutate the format.  The audio declaration keeps
    the difference between a GENUINELY absent codec (the key is missing or
    null) and an EXPLICIT absence (the literal ``none``): an explicit
    absence is never relabelled unknown.
    """

    video = item.get("vcodec")
    audio = item.get("acodec")
    return {
        "videoCodec": video if type(video) is str else None,
        "audioCodec": audio if type(audio) is str else None,
        "audioAbsent": "acodec" not in item or item.get("acodec") is None,
        "width": _bounded_dimension(item.get("width")),
        "height": _bounded_dimension(item.get("height")),
    }


class SelectedDownloadObserver:
    """Bounded, live-only references; never serialize response/URL/header data."""

    def __init__(self, identity: MediaIdentity, hooks):
        self.identity = identity
        self.codes = {id(function.__code__): name for name, function in hooks.items()}
        self.hooks = hooks
        self.invalid = not (
            identity.adapter_id == "bilibili"
            and type(identity.media_id) is str
            and re.fullmatch(r"BV[A-Za-z0-9]{1,94}", identity.media_id) is not None
            and type(identity.playback_unit_id) is str
            and re.fullmatch(r"[1-9][0-9]{0,15}", identity.playback_unit_id) is not None
            and type(identity.part_index) is int and 1 <= identity.part_index <= 65536
            and identity.part_id == f"p{identity.part_index}"
        )
        self.events = 0
        self.extract_count = 0
        self.selected_count = 0
        self.frame = None
        self.instance = None
        self.page = None
        self.page_ok = False
        self.context = None
        self.api_objects = []
        self.format_objects = []
        self.declarations = {}
        self.declaration_by_id = {}
        self.final_formats = []
        self.selected_ids = None
        self.selected_objects = []

    def clear(self):
        self.frame = self.instance = self.page = self.context = None
        self.api_objects.clear()
        self.format_objects.clear()
        self.declarations.clear()
        self.declaration_by_id.clear()
        self.final_formats.clear()
        self.selected_ids = None
        self.selected_objects = []

    def __call__(self, frame, event, arg):
        if self.invalid or id(frame.f_code) not in self.codes:
            return
        try:
            self.events += 1
            if self.events > 65536:
                raise ValueError("observation event bound")
            self._observe(self.codes[id(frame.f_code)], frame, event, arg)
        except Exception:
            # A callback must never alter extraction or leak response material.
            self.invalid = True
            self.clear()

    def _observe(self, name, frame, event, value):
        facts = frame.f_locals
        if name == "extract":
            if event == "call":
                self.extract_count += 1
                if self.extract_count != 1:
                    raise ValueError("more than one extractor")
                self.frame, self.instance = frame, facts["self"]
                for hook, method in (("extract", "_real_extract"), ("page", "_download_webpage_handle"),
                                     ("json", "_search_json"), ("api", "_download_playinfo"),
                                     ("formats", "extract_formats")):
                    if getattr(self.instance, method).__func__.__code__ is not self.hooks[hook].__code__:
                        raise ValueError("replaced observation method")
            elif event == "return":
                if (not _normal_return(frame) or type(value) is not dict
                        or value.get("_type", "video") != "video" or self.context is None):
                    raise ValueError("no single normal extractor return")
                formats = value.get("formats")
                if type(formats) is not list or not 0 < len(formats) <= 4096:
                    raise ValueError("unbounded extractor formats")
                for item in formats:
                    if not any(item is known for known in self.format_objects):
                        raise ValueError("unattributed extractor format")
                self.final_formats = list(formats)
                self.frame = None
            return
        if name == "selected":
            if event == "call":
                self.selected_count += 1
                if self.selected_count != 1 or not self.final_formats:
                    raise ValueError("selection without one attributed extractor")
                info = facts["info_dict"]
                selected = info.get("requested_formats") or [info]
                if type(selected) is not list or not 0 < len(selected) <= 2:
                    raise ValueError("unbounded selected formats")
                ids = [_format_id(item.get("format_id")) for item in selected]
                available = [_format_id(item.get("format_id")) for item in self.final_formats]
                if len(set(available)) != len(available) or len(set(ids)) != len(ids) or any(i not in available for i in ids):
                    raise ValueError("selection is not from attributed format outputs")
                self.selected_ids = ids
                self.selected_objects = list(selected)
                # The pinned single-format route hands the selection a COPIED
                # merged info dict, so the ORIGINAL declaration is bound to
                # the ACTUAL unique attributed format ID: never by object
                # identity, never by a guess and never ambiguously.
                bound = {}
                for item in self.final_formats:
                    key = _format_id(item.get("format_id"))
                    declaration = self.declarations.get(id(item))
                    if declaration is None:
                        raise ValueError("the attributed format has no original declaration")
                    if key in bound:
                        raise ValueError("the attributed format identity is ambiguous")
                    bound[key] = declaration
                self.declaration_by_id = bound
            elif event == "return" and not _normal_return(frame):
                raise ValueError("selection did not return normally")
            return
        if facts.get("self") is not self.instance:
            return
        if frame.f_back is not self.frame:
            if name in {"api", "formats"}:
                raise ValueError("playinfo used outside the observed extractor context")
            return
        if event != "return":
            return
        if not _normal_return(frame):
            raise ValueError("observation hook did not return normally")
        if name == "page":
            if self.page is not None or type(value) is not tuple or len(value) != 2:
                raise ValueError("unproved webpage")
            page, response = value
            if type(page) is not str or len(page.encode("utf-8")) > 16777216:
                raise ValueError("unbounded webpage")
            url = urlsplit(response.url)
            query = parse_qs(url.query)
            bvid = url.path.strip("/").removeprefix("video/")
            if url.path.startswith("/festival/"):
                bvids = query.get("bvid", [])
                bvid = bvids[0] if len(bvids) == 1 else None
            if (url.scheme not in {"http", "https"} or url.hostname not in {"www.bilibili.com", "bilibili.com"}
                    or bvid != self.identity.media_id or query.get("p") != [str(self.identity.part_index)]):
                raise ValueError("returned page is another source")
            self.page, self.page_ok = page, True
        elif name == "json" and facts.get("name") in {"initial state", "play info"}:
            if not self.page_ok or facts.get("string") is not self.page:
                raise ValueError("parsed metadata is not the returned page")
            if facts["name"] == "initial state":
                if self.context is not None or type(value) is not dict:
                    raise ValueError("ambiguous page identity")
                data = value.get("videoData", value.get("videoInfo"))
                if type(data) is not dict:
                    raise ValueError("no page identity")
                pages = data.get("pages")
                expected = self.identity
                if (expected.adapter_id != "bilibili" or expected.part_id != f"p{expected.part_index}"
                        or type(pages) is not list or not 0 < len(pages) <= 65536
                        or not 1 <= expected.part_index <= len(pages)):
                    raise ValueError("page selection does not match original identity")
                part = pages[expected.part_index - 1]
                if (data.get("bvid") != expected.media_id or _cid(part.get("cid")) != expected.playback_unit_id
                        or part.get("page", expected.part_index) != expected.part_index):
                    raise ValueError("page CID/part does not match original identity")
                self.context = (expected.media_id, expected.playback_unit_id)
            elif type(value) is dict and type(value.get("data")) is dict:
                self._associate(value["data"])
        elif name == "api":
            query = facts.get("query") or {}
            if (self.context is None or (facts.get("bvid"), _cid(facts.get("cid"))) != self.context
                    or type(query) is not dict or set(query) - {"qn", "try_look"}):
                raise ValueError("API playinfo belongs to another selected source")
            if value is not None:
                self._associate(value)
        elif name == "formats":
            play_info = facts.get("play_info")
            if not any(play_info is known for known in self.api_objects):
                raise ValueError("unattributed playinfo")
            if type(value) is not list or len(self.format_objects) + len(value) > 4096:
                raise ValueError("unbounded format associations")
            if any(type(item) is not dict for item in value):
                raise ValueError("unknown format output")
            for item in value:
                self.format_objects.append(item)
                # The ORIGINAL declaration of this format is captured HERE:
                # the later generic normalization can never rewrite it.
                self.declarations[id(item)] = _declaration_of(item)

    def _associate(self, value):
        if self.context is None or type(value) is not dict or len(self.api_objects) >= 1024:
            raise ValueError("unbounded or unbound playinfo association")
        self.api_objects.append(value)

    def document(self):
        if self.invalid or self.extract_count != 1 or self.selected_count != 1 or not self.selected_ids:
            return None
        identity = self.identity
        document = self._profile_document() or {
            "schemaVersion": "navia-selected-source/internal-v1",
            "adapterId": identity.adapter_id, "bvid": identity.media_id,
            "playbackUnit": identity.playback_unit_id, "part": identity.part_id,
            "partIndex": identity.part_index,
            "selectedFormatIds": self.selected_ids,
        }
        encoded = json.dumps(document, ensure_ascii=True, separators=(",", ":"), allow_nan=False)
        return document if len(encoded) <= 4096 else None

    def _profile_document(self):
        """The PRIVATE single-container profile document, when it is eligible.

        The eligibility is decided by the ORIGINAL extractor declaration and
        by the ACTUAL selection: exactly ONE selected representation, a known
        video codec and dimensions, a genuinely absent (never the literal
        ``none``) audio declaration and a direct HTTP whole-container
        protocol.  No caller flag authorizes the profile and no codec,
        dimension or audio fact is ever inserted.
        """

        if len(self.selected_ids) != 1 or len(self.selected_objects) != 1:
            return None
        selected = self.selected_objects[0]
        # The declaration of the ACTUAL unique attributed format ID.
        declaration = self.declaration_by_id.get(self.selected_ids[0])
        if not isinstance(declaration, dict):
            return None
        video_codec = _bounded_codec(declaration.get("videoCodec"))
        width = _bounded_dimension(declaration.get("width"))
        height = _bounded_dimension(declaration.get("height"))
        if video_codec is None or width is None or height is None:
            return None
        # The ORIGINAL known video dimensions and codec must match the
        # ACTUAL selected representation: a mismatch is never eligible.
        if _bounded_dimension(selected.get("width")) != width:
            return None
        if _bounded_dimension(selected.get("height")) != height:
            return None
        if _bounded_codec(selected.get("vcodec")) != video_codec:
            return None
        if declaration.get("audioAbsent") is not True:
            # An explicit absence and a known conflicting codec are never
            # relabelled unknown.
            return None
        protocol = selected.get("protocol")
        if protocol not in {"http", "https"} or selected.get("fragments"):
            return None
        identity = self.identity
        return {
            "schemaVersion": "navia-selected-source/internal-v2",
            "adapterId": identity.adapter_id, "bvid": identity.media_id,
            "playbackUnit": identity.playback_unit_id, "part": identity.part_id,
            "partIndex": identity.part_index,
            "selectedFormatIds": list(self.selected_ids),
            "selectionProfile": "single-container-audio-unknown/v1",
            "selectedDeclaration": {
                "formatId": self.selected_ids[0],
                "videoCodec": video_codec,
                "audioCodec": None,
                "width": width,
                "height": height,
                "protocolClass": "direct-http",
            },
        }


def run_selected_download(*, tool_path: Path, tool_sha256: str, identity: MediaIdentity, argv, emit=print) -> int:
    """Run unchanged CLI args; emit only a successful, fully attributed projection."""
    tool, hooks = load_verified_tool(tool_path, tool_sha256)
    observer = SelectedDownloadObserver(identity, hooks)
    previous = sys.getprofile()
    # Do not displace an existing instrumentation owner or alter its callbacks.
    if previous is not None:
        observer.invalid = True
    try:
        if previous is None:
            sys.setprofile(observer)
        try:
            tool.main(list(argv))
            status = 0
        except SystemExit as exited:
            status = exited.code
            if status is None:
                status = 0
            if type(status) is not int:
                raise
        finally:
            sys.setprofile(previous)
        if status == 0:
            try:
                document = observer.document()
                if document is not None:
                    emit("NAVIA_SOURCE_ID:" + json.dumps(document, ensure_ascii=True, separators=(",", ":"), allow_nan=False))
            except Exception:
                observer.invalid = True
        return status
    finally:
        sys.setprofile(previous)
        observer.clear()


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--tool", required=True, type=Path)
    parser.add_argument("--tool-sha256", required=True)
    parser.add_argument("--bvid", required=True)
    parser.add_argument("--cid", required=True)
    parser.add_argument("--part", required=True)
    parser.add_argument("--part-index", required=True, type=int)
    parser.add_argument("--part-count", required=True, type=int)
    parser.add_argument("--duration-seconds", required=True, type=float)
    parser.add_argument("arguments", nargs=argparse.REMAINDER)
    options = parser.parse_args(argv)
    identity = MediaIdentity("bilibili", options.bvid, options.cid, options.part,
                             options.part_index, options.part_count, options.duration_seconds)
    arguments = options.arguments
    if arguments[:1] == ["--"]:
        arguments = arguments[1:]
    return run_selected_download(tool_path=options.tool, tool_sha256=options.tool_sha256,
                                 identity=identity, argv=arguments)


if __name__ == "__main__":
    raise SystemExit(main())
