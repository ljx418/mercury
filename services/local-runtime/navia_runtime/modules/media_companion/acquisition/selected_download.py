"""Observe pinned Bili selection and guard its private order-6 diagnostic."""

from __future__ import annotations

import argparse
import dis
import fcntl
from functools import partial
import hashlib
import http.client
import importlib
import json
import os
from pathlib import Path
import re
import select
import socket
import stat
import sys
import time
from types import CodeType
from urllib.parse import parse_qs, urlsplit
import urllib.request
import zipimport

from ..dependencies.catalog import YT_DLP_EXPECTED_BYTES, YT_DLP_EXPECTED_SHA256
from .contracts import MediaIdentity


class SelectedDownloadError(ValueError):
    """The loaded downloader is not the authorized pinned implementation."""


class Order6SelectionRankingRefused(SelectedDownloadError):
    """The frozen selector's winner depends on ranking not proved by the offer."""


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


_TRANSPORT_MARKER = "NAVIA_ORDER6_TRANSPORT:"
_TRANSPORT_FACTS_MARKER = "NAVIA_ORDER6_FACTS:"
_OBSERVATION_PREFIXES = ("NAVIA_FORMATS:", "NAVIA_SINGLE:", "NAVIA_DOWNLOAD_ID:", "NAVIA_DOWNLOAD_COMPLETE:")
_POSTPROCESS = re.compile(r"NAVIA_PP:[A-Za-z0-9_]+:(?:started|processing|finished)")
_METADATA_MAXIMUM = 16 * 1024**2
ORDER6_SELECTION_POLICY = "frozen-ingress/v1"
ORDER6_SELECTION_SCHEMA = "navia-order6-selection/internal-v1"
ORDER6_SELECTION_MAXIMUM = 16384
_SELECTOR_ROW_KEYS = {"formatId", "ext", "protocol", "videoCodec", "audioCodec", "width", "height", "declaration"}
_DECLARATION_KEYS = {"videoCodec", "audioCodec", "audioAbsent", "width", "height"}


class _TransportRefused(SelectedDownloadError):
    pass


def _https_url(url):
    if (type(url) is not str or not 1 <= len(url) <= 8192 or not url.isascii()
            or any(ord(char) <= 32 or ord(char) == 127 for char in url) or "\\" in url):
        return None
    try:
        parts = urlsplit(url)
        if (parts.scheme == "https" and parts.netloc == parts.hostname
                and parts.hostname and not parts.fragment):
            return parts
    except ValueError:
        pass
    return None


def _native_media_url(item, *, original=False):
    url = item.get("url")
    parts = _https_url(url)
    if (parts is None or not parts.hostname.endswith((".bilivideo.com", ".bilivideo.cn"))
            or item.get("protocol") not in ({"https", None} if original else {"https"})
            or any(item.get(key) for key in (
                "fragments", "manifest_url", "request_data", "downloader_options",
                "impersonate", "has_drm", "is_live", "section_start", "section_end",
            ))):
        return None
    return url


def _selection_json(document):
    return json.dumps(document, ensure_ascii=True, allow_nan=False, sort_keys=True, separators=(",", ":")).encode("ascii")


def _selection_source(identity):
    return {
        "adapterId": identity.adapter_id, "bvid": identity.media_id, "cid": identity.playback_unit_id,
        "partId": identity.part_id, "partIndex": identity.part_index, "partCount": identity.part_count,
    }


def _selection_ids(items):
    if type(items) is not list or not 1 <= len(items) <= 2:
        raise ValueError("invalid ordered selection")
    ids = tuple(_format_id(item) for item in items)
    if len(set(ids)) != len(ids):
        raise ValueError("ambiguous ordered selection")
    return ids


def _selector_rows(proposal, identity):
    if type(identity) is not MediaIdentity or type(proposal) is not dict or set(proposal) != {
        "source", "formats", "selectedFormatIds",
    }:
        raise ValueError("invalid selection source")
    source = proposal["source"]
    expected = _selection_source(identity)
    if (type(source) is not dict or set(source) != set(expected)
            or any(type(source[key]) is not type(value) or source[key] != value for key, value in expected.items())):
        raise ValueError("invalid selection source")
    rows = proposal["formats"]
    claimed = _selection_ids(proposal["selectedFormatIds"])
    if type(rows) is not list or not 1 <= len(rows) <= 64:
        raise ValueError("invalid selection menu")
    result, seen = [], set()
    for row in rows:
        if type(row) is not dict or set(row) != _SELECTOR_ROW_KEYS:
            raise ValueError("invalid selection row")
        declaration = row["declaration"]
        if type(declaration) is not dict or set(declaration) != _DECLARATION_KEYS:
            raise ValueError("missing original declaration")
        key = _format_id(row["formatId"])
        if (key in seen or row["protocol"] != "https" or type(row["ext"]) is not str
                or re.fullmatch(r"[a-z0-9]{1,8}", row["ext"]) is None
                or type(declaration["audioAbsent"]) is not bool
                or declaration["audioAbsent"] != (declaration["audioCodec"] is None)):
            raise ValueError("unsupported selection row")
        for field in ("videoCodec", "audioCodec", "width", "height"):
            observed, normalized = declaration[field], row[field]
            if field.endswith("Codec"):
                if any(value is not None and value != "none" and _bounded_codec(value) is None
                       for value in (observed, normalized)):
                    raise ValueError("invalid codec declaration")
            elif any(value is not None and _bounded_dimension(value) is None for value in (observed, normalized)):
                raise ValueError("invalid dimension declaration")
            if observed != normalized:
                raise ValueError("unsupported declaration normalization")
        if row["videoCodec"] in {None, "none"} and row["audioCodec"] in {None, "none"}:
            raise ValueError("format without a declared stream")
        seen.add(key)
        result.append({
            "format_id": key, "ext": row["ext"], "protocol": row["protocol"],
            "vcodec": row["videoCodec"], "acodec": row["audioCodec"],
            "width": row["width"], "height": row["height"],
        })
    if not set(claimed) <= seen or len(_selection_json(proposal)) > ORDER6_SELECTION_MAXIMUM:
        raise ValueError("unattributed ordered selection")
    return result, claimed


def _verified_order6_selector(tool_path, tool):
    path = Path(tool_path).resolve(strict=True)
    functions = (tool.YoutubeDL._select_formats, tool.YoutubeDL.build_format_selector,
                 tool.YoutubeDL._build_format_filter, tool.YoutubeDL.process_video_result,
                 tool.YoutubeDL.format_resolution)
    for function in functions:
        module = sys.modules[function.__module__]
        loader = module.__loader__
        if (not isinstance(loader, zipimport.zipimporter) or Path(loader.archive).resolve() != path
                or _nested_code(loader.get_code(module.__name__), function.__code__.co_qualname) != function.__code__):
            raise SelectedDownloadError("selection function does not match the frozen downloader")
    return functions[0]


def _selected_order(item):
    selected = item.get("requested_formats") or [item]
    return _selection_ids([entry["format_id"] for entry in selected])


def verify_order6_selection(tool_path, tool_sha256, identity, proposal):
    """Independently replay the pinned ingress selector, with no I/O except the tool pin."""
    from .downloaders.yt_dlp import VIDEO_INGRESS_FORMAT_EXPRESSION

    try:
        formats, claimed = _selector_rows(proposal, identity)
        tool, _ = load_verified_tool(Path(tool_path), tool_sha256)
        selector = _verified_order6_selector(tool_path, tool)
        # The constructor loads plugins even with auto_init=False. The
        # verified selector closures need only the fixed params and methods.
        ydl = object.__new__(tool.YoutubeDL)
        ydl.params = {
            "merge_output_format": "mp4", "check_formats": False,
            "allow_multiple_audio_streams": False, "allow_multiple_video_streams": False,
        }
        select_format = ydl.build_format_selector(VIDEO_INGRESS_FORMAT_EXPRESSION)
        replay = selector(ydl, formats, select_format)
        if len(replay) != 1:
            return None
        winner = _selected_order(replay[0])
        if winner != claimed:
            return None
        # The fixed expression chooses best video/audio independently (or
        # one fallback), all in reverse list order. Promote each row to that
        # first-choice position: if any can change the IDs, ranking was needed
        # and this projection cannot independently prove the winner.
        for index, row in enumerate(formats[:-1]):
            replay = selector(ydl, [*formats[:index], *formats[index + 1:], row], select_format)
            if len(replay) != 1:
                return None
            if _selected_order(replay[0]) != winner:
                raise Order6SelectionRankingRefused("order-6 selection ranking was not independently proved")
        return winner
    except Order6SelectionRankingRefused:
        raise
    except Exception:
        pass
    return None


class _TransportObserver(SelectedDownloadObserver):
    def __init__(self, identity, hooks, expected_ids):
        super().__init__(identity, hooks)
        self.expected_ids = expected_ids
        self.original_urls = {}
        self.selector_rows = None
        self.selector_count = 0
        self.selector_owner = None
        self.selector_winner = None
        self.proved_part_count = False

    def clear(self):
        super().clear()
        self.original_urls.clear()
        self.selector_rows = self.selector_owner = self.selector_winner = None

    def _observe(self, name, frame, event, value):
        super()._observe(name, frame, event, value)
        if name == "formats" and event == "return" and frame.f_back is self.frame:
            self.original_urls.update((id(item), _native_media_url(item, original=True)) for item in value)
        if "selector" not in self.hooks:
            return
        if (name == "json" and event == "return" and frame.f_back is self.frame
                and frame.f_locals.get("name") == "initial state" and self.context is not None):
            data = value.get("videoData", value.get("videoInfo"))
            self.proved_part_count = len(data["pages"]) == self.identity.part_count
        if name == "selector":
            if event == "call":
                self.selector_count += 1
                formats = frame.f_locals["formats"]
                self.selector_owner = frame.f_locals["self"]
                if (not self.proved_part_count or self.selector_count != 1 or self.frame is not None
                        or type(formats) is not list or not 1 <= len(formats) <= 64
                        or len(formats) != len(self.final_formats)
                        or {id(item) for item in formats} != {id(item) for item in self.final_formats}
                        or frame.f_locals["selector"] is not self.selector_owner.format_selector):
                    raise ValueError("unattributed selector menu")
                self.selector_rows = [self._row(item) for item in formats]
            elif event == "return":
                if not _normal_return(frame) or type(value) is not list or len(value) != 1:
                    raise ValueError("unproved selector winner")
                self.selector_winner = _selected_order(value[0])
        if name == "selected" and event == "call" and (
            self.selector_rows is None or frame.f_locals["self"] is not self.selector_owner
            or tuple(self.selected_ids) != self.selector_winner
        ):
            raise ValueError("selection does not match the verified selector")

    def _row(self, item):
        observed_url = self.original_urls.get(id(item))
        if observed_url is None or observed_url != _native_media_url(item):
            raise ValueError("unsupported selector menu URL")
        return {
            "formatId": _format_id(item.get("format_id")), "ext": item.get("ext"), "protocol": item.get("protocol"),
            "videoCodec": item.get("vcodec"), "audioCodec": item.get("acodec"),
            "width": item.get("width"), "height": item.get("height"),
            "declaration": dict(self.declarations[id(item)]),
        }

    def proposal(self):
        if self.selector_rows is None or self.attributed_urls() is None:
            raise ValueError("selection has no attributed menu")
        document = {
            "source": _selection_source(self.identity), "formats": self.selector_rows,
            "selectedFormatIds": list(self.selected_ids),
        }
        _selector_rows(document, self.identity)
        return document

    def attributed_urls(self):
        if (self.invalid or self.selected_count != 1 or self.context != (
                self.identity.media_id, self.identity.playback_unit_id) or not self.selected_ids):
            return None
        attributed = {_format_id(item["format_id"]): self.original_urls.get(id(item))
                      for item in self.final_formats}
        urls = tuple(_native_media_url(item) for item in self.selected_objects)
        if (None in urls or len(set(urls)) != len(self.selected_ids)
                or urls != tuple(attributed.get(key) for key in self.selected_ids)):
            return None
        if self.selector_rows is not None:
            by_id = {row["formatId"]: row for row in self.selector_rows}
            for item, key in zip(self.selected_objects, self.selected_ids):
                row = by_id.get(key)
                if row is None or any(item.get(field) != row[name] for field, name in (
                    ("ext", "ext"), ("protocol", "protocol"), ("vcodec", "videoCodec"), ("acodec", "audioCodec"),
                    ("width", "width"), ("height", "height"),
                )):
                    return None
        return urls

    def bound_urls(self):
        if self.expected_ids is None or tuple(self.selected_ids or ()) != self.expected_ids:
            return None
        return self.attributed_urls()


class _SelectionExchange:
    def __init__(self, fd, cancel_fd, nonce, deadline, check_work):
        if (type(fd) is not int or not 3 <= fd < 2**31 or fd == cancel_fd or type(nonce) is not str
                or re.fullmatch(r"[0-9a-f]{32}", nonce) is None):
            raise _TransportRefused("configuration_refused")
        self.endpoint = socket.socket(fileno=fd)
        try:
            if (self.endpoint.family != socket.AF_UNIX or self.endpoint.type != socket.SOCK_STREAM
                    or self.endpoint.getsockname() or self.endpoint.getpeername()):
                raise _TransportRefused("configuration_refused")
            self.endpoint.setblocking(False)
            self.endpoint.set_inheritable(False)
        except BaseException:
            self.endpoint.close()
            raise
        self.cancel_fd = cancel_fd
        self.check_work = check_work
        self.deadline = deadline
        self.header = {
            "schemaVersion": ORDER6_SELECTION_SCHEMA, "nonce": nonce, "sequence": 1,
            "deadlineMonotonicNs": deadline,
        }
        self.used = False
        self.candidate_submitted = False
        self.permit_accepted = False

    def _wait(self, operation):
        poller = select.poll()
        poller.register(self.endpoint, operation)
        poller.register(self.cancel_fd, select.POLLIN)
        self.check_work()
        remaining = max(0, self.deadline - time.monotonic_ns())
        # Python poll accepts a signed millisecond interval.
        poller.poll(min(2**31 - 1, (remaining + 999_999) // 1_000_000))
        self.check_work()

    def authorize(self, proposal):
        if self.used:
            raise _TransportRefused("selection_refused")
        self.used = True
        try:
            body = _selection_json({**self.header, "kind": "candidate", **proposal})
            if len(body) > ORDER6_SELECTION_MAXIMUM:
                raise ValueError("oversize selection proposal")
            frame = memoryview(len(body).to_bytes(4, "big") + body)
            while frame:
                self.check_work()
                try:
                    size = os.write(self.endpoint.fileno(), frame)
                except BlockingIOError:
                    self._wait(select.POLLOUT)
                else:
                    if size <= 0:
                        raise ValueError("incomplete selection proposal")
                    frame = frame[size:]
            self.endpoint.shutdown(socket.SHUT_WR)
            self.candidate_submitted = True

            received = bytearray()
            expected_length = None
            while True:
                self.check_work()
                try:
                    chunk = os.read(self.endpoint.fileno(), ORDER6_SELECTION_MAXIMUM + 5 - len(received))
                except BlockingIOError:
                    self._wait(select.POLLIN)
                    continue
                if not chunk:
                    break
                received.extend(chunk)
                if expected_length is None and len(received) >= 4:
                    expected_length = int.from_bytes(received[:4], "big")
                    if not 1 <= expected_length <= ORDER6_SELECTION_MAXIMUM:
                        raise ValueError("invalid selection frame size")
                if expected_length is not None and len(received) > expected_length + 4:
                    raise ValueError("more than one selection frame")
            if expected_length is None or len(received) != expected_length + 4:
                raise ValueError("incomplete selection permit")
            permit = json.loads(received[4:].decode("ascii"), object_pairs_hook=_selection_unique_object)
            expected = {
                **self.header, "kind": "permit", "source": proposal["source"],
                "selectedFormatIds": proposal["selectedFormatIds"],
            }
            if _selection_json(permit) != _selection_json(expected):
                raise ValueError("selection permit belongs to another invocation or selection")
            ids = _selection_ids(permit["selectedFormatIds"])
            self.check_work()
            self.permit_accepted = True
            return ids
        except _TransportRefused:
            raise
        except (OSError, ValueError, TypeError, RecursionError):
            raise _TransportRefused("selection_refused") from None


def _selection_unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate selection member")
        result[key] = value
    return result


class _TransportGuard:
    """Own the one-shot sends and the first failure across both native rails."""

    def __init__(self, observer, source_url, maximum, output_parent, check_work, exchange=None):
        self.observer = observer
        self.source_url = source_url
        self.maximum = maximum
        self.output_parent = output_parent
        self.check_work = check_work
        self.exchange = exchange
        self.failure = None
        self.rail = None
        self.sent = set()
        self.finished = []
        self.blocked = 0
        self.metadata_count = 0
        self.media_count = 0
        self.active_send = None
        self.remaining = None
        self.rail_length = None

    def fail(self, reason):
        if self.failure is None:
            self.failure = reason

    def refuse(self, reason):
        self.fail(reason)
        raise _TransportRefused(self.failure)

    def require_open(self):
        if self.failure is not None:
            self.blocked += 1
            raise _TransportRefused(self.failure)
        try:
            self.check_work()
        except _TransportRefused as error:
            self.refuse(str(error))

    def _metadata(self, url, parts):
        extractor_frame = self.observer.frame
        frame = sys._getframe()
        while frame is not None and frame is not extractor_frame:
            frame = frame.f_back
        if frame is None or self.observer.invalid or self.observer.selected_count:
            return False
        if url == self.source_url:
            return self.metadata_count == 0
        if parts.hostname != "api.bilibili.com" or not self.observer.context:
            return False
        bvid, cid = self.observer.context
        query = parse_qs(parts.query, keep_blank_values=True, max_num_fields=32)
        if parts.path == "/x/player/pagelist":
            return query == {"bvid": [bvid], "jsonp": ["jsonp"]}
        if parts.path == "/x/player/wbi/playurl":
            return query.get("bvid") == [bvid] and query.get("cid") == [cid]
        if parts.path == "/x/player/wbi/v2":
            aid = extractor_frame.f_locals.get("aid")
            return (query == {"bvid": [bvid], "cid": [cid]}
                    or (type(aid) is int and aid > 0 and query == {"aid": [str(aid)], "cid": [cid]}))
        return parts.path == "/x/web-interface/nav" and not query

    def classify(self, request):
        self.require_open()
        if self.observer.invalid:
            self.refuse("selection_refused")
        url = request.url
        parts = _https_url(url)
        if (parts is None or request.method != "GET" or request.data is not None
                or request.headers.get("Range") is not None
                or request.headers.get("Proxy-Authorization") is not None
                or request.headers.get("Host") not in {None, parts.hostname}):
            self.refuse("request_refused")
        if self.rail is not None:
            if url != self.rail[1] or self.observer.bound_urls() is None:
                self.refuse("selection_refused")
            return "media"
        try:
            allowed = self._metadata(url, parts)
        except ValueError:
            allowed = False
        if not allowed:
            self.refuse("request_refused")
        return "metadata"

    def send(self, send, request):
        kind = self.classify(request)
        url = request.url
        if self.active_send is not None:
            self.refuse("request_refused")
        self.active_send = (kind, url)
        try:
            request.headers["Accept-Encoding"] = "identity"
            return send(request)
        except Exception:
            self.fail("http_failed")
            raise
        finally:
            self.active_send = None

    def physical_open(self, do_open, connection, request, *, connection_factory, **kwargs):
        self.require_open()
        if (self.active_send is None or request.full_url != self.active_send[1]
                or request.get_method() != "GET" or request.data is not None
                or request.has_proxy() or getattr(request, "_tunnel_host", None)
                or request.get_header("Ytdl-socks-proxy") is not None
                or request.get_header("Range") is not None):
            self.refuse("request_refused")
        if (type(connection) is not partial or connection.func is not connection_factory
                or len(connection.args) != 2 or connection.args[0] is not http.client.HTTPSConnection
                or connection.keywords):
            self.refuse("configuration_refused")

        kind, url = self.active_send
        key = (kind, url)
        if key in self.sent or (kind == "metadata" and self.metadata_count >= 32):
            self.refuse("request_refused")
        guard = self

        class GatedHTTPSConnection(http.client.HTTPSConnection):
            def send(self, data):
                # HTTPConnection.send normally connects lazily. Split that
                # step so a stop observed during TCP/TLS cannot reach sendall.
                guard.require_open()
                if self.sock is None and self.auto_open:
                    self.connect()
                if type(data) is not bytes or key in guard.sent or self.sock is None:
                    guard.refuse("request_refused")
                guard.require_open()
                guard.sent.add(key)
                if kind == "media":
                    guard.media_count += 1
                else:
                    guard.metadata_count += 1
                return super().send(data)

        guarded_connection = partial(connection_factory, GatedHTTPSConnection, connection.args[1])
        try:
            response = do_open(guarded_connection, request, **kwargs)
        except http.client.HTTPException:
            self.fail("response_invalid")
            raise
        except Exception:
            self.fail("http_failed")
            raise
        try:
            if response.status != 200:
                if response.status in {416, 503} and not response.headers.get("Content-Encoding"):
                    # Preserve native HTTPError handling. In particular, the
                    # pinned 416 recovery reaches our closed gate, not a send.
                    self.fail("http_failed")
                    return response
                self.refuse("http_failed" if response.status >= 300 else "response_invalid")
            lengths = response.headers.get_all("Content-Length", [])
            if (len(lengths) != 1 or not re.fullmatch(r"[1-9][0-9]{0,15}", lengths[0])
                    or response.headers.get_all("Content-Range") or response.headers.get_all("Transfer-Encoding")
                    or response.headers.get_all("Content-Encoding", []) not in ([], ["identity"])):
                self.refuse("response_invalid")
            length = int(lengths[0])
            if length > (self.maximum if kind == "media" else _METADATA_MAXIMUM):
                self.refuse("response_invalid")
            if kind == "media":
                media_type = response.headers.get_content_type()
                if (response.headers.get("Content-Type") is not None
                        and not (media_type.startswith(("video/", "audio/"))
                                 or media_type == "application/octet-stream")):
                    self.refuse("response_invalid")
                self.remaining = length
                self.rail_length = length
            else:
                types = response.headers.get_all("Content-Type", [])
                if len(types) > 1 or (types and response.headers.get_content_type() not in {
                    "text/html", "application/xhtml+xml", "application/json", "text/plain",
                }):
                    self.refuse("response_invalid")
                if url != self.source_url:
                    charsets = [value for key, value in response.headers.get_params(failobj=[])
                                if key.lower() == "charset"]
                    if charsets and (len(charsets) != 1 or type(charsets[0]) is not str
                                     or charsets[0].lower() != "utf-8"):
                        self.refuse("response_invalid")
                    # Match the strict body decoder below. Otherwise yt-dlp
                    # can sniff an HTML charset declaration inside a JSON string.
                    if types:
                        response.headers.replace_header("Content-Type", "application/json; charset=utf-8")
                    else:
                        response.headers["Content-Type"] = "application/json; charset=utf-8"
            self._watch_read(response, length, kind, api_json=kind == "metadata" and url != self.source_url)
            return response
        except Exception:
            self.fail("response_invalid")
            response.close()
            raise

    def _watch_read(self, response, length, kind, *, api_json):
        read = response.read
        remaining = length
        payload = bytearray() if api_json else None

        def unique_object(pairs):
            result = {}
            for key, value in pairs:
                if key in result:
                    raise ValueError("duplicate API response member")
                result[key] = value
            return result

        def invalid_constant(_value):
            raise ValueError("non-JSON API response constant")

        def checked_read(amount=None):
            nonlocal remaining
            try:
                self.require_open()
                data = read(amount)
                self.require_open()
                if (type(data) is not bytes or len(data) > remaining
                        or remaining and not data and amount != 0):
                    self.refuse("response_read_failed")
                remaining -= len(data)
                if kind == "media":
                    self.remaining = remaining
                if payload is not None and data:
                    payload.extend(data)
                    if not remaining:
                        try:
                            document = json.loads(payload.decode("utf-8"), object_pairs_hook=unique_object,
                                                  parse_constant=invalid_constant)
                            if type(document) is not dict:
                                raise ValueError("API response is not an object")
                        except (ValueError, RecursionError):
                            self.refuse("response_invalid")
                        finally:
                            payload.clear()
                return data
            except Exception:
                if payload is not None:
                    payload.clear()
                self.fail("response_read_failed")
                response.close()
                raise

        response.read = checked_read

    def download(self, download, info, *, filename, subtitle, test, frame):
        self.require_open()
        index = len(self.finished)
        while frame is not None and frame.f_code is not self.observer.hooks["selected"].__code__:
            frame = frame.f_back
        if frame is None or subtitle or test or self.rail is not None:
            self.refuse("selection_refused")
        if self.exchange is not None and self.observer.expected_ids is None:
            try:
                proposal = self.observer.proposal()
                urls = self.observer.attributed_urls()
                if (index != 0 or urls is None or info.get("format_id") != self.observer.selected_ids[0]
                        or _native_media_url(info) != urls[0]):
                    self.refuse("selection_refused")
                self.observer.expected_ids = self.exchange.authorize(proposal)
                self.require_open()
            except _TransportRefused as error:
                self.refuse(str(error))
            except (ValueError, TypeError):
                self.refuse("selection_refused")
        urls = self.observer.bound_urls()
        if (urls is None
                or index >= len(urls) or info.get("format_id") != self.observer.expected_ids[index]
                or _native_media_url(info) != urls[index]):
            self.refuse("selection_refused")
        self.rail = (index, urls[index])
        self.remaining = None
        self.rail_length = None
        try:
            path = Path(filename)
            if (not path.is_absolute() or path.parent != self.output_parent
                    or path.exists() or path.is_symlink()):
                self.refuse("native_download_failed")
            partial = Path(str(path) + ".part")
            if partial.exists() or partial.is_symlink():
                mode = partial.lstat()
                if not stat.S_ISREG(mode.st_mode) or mode.st_nlink != 1 or mode.st_uid != os.getuid():
                    self.refuse("native_download_failed")
            result = download()
            if (self.failure is not None or result != (True, True) or self.remaining != 0
                    or ("media", urls[index]) not in self.sent):
                self.refuse("native_download_failed")
            written = path.lstat()
            if not stat.S_ISREG(written.st_mode) or written.st_nlink != 1 or written.st_size != self.rail_length:
                self.refuse("native_download_failed")
            self.finished.append(index)
            return result
        except Exception:
            self.fail("native_download_failed")
            raise
        finally:
            self.rail = None


def _transport_params(tool, source_url, cookie_path, ffmpeg_location, output, maximum):
    from .downloaders.yt_dlp import VIDEO_INGRESS_FORMAT_EXPRESSION

    args = [
        "--ignore-config", "--no-plugin-dirs", "--no-update", "--no-playlist", "--use-extractors", "bilibili",
        "--concat-playlist", "never", "--no-js-runtimes", "--no-geo-bypass", "--abort-on-error",
        "--no-cache-dir", "--proxy=", "--no-check-formats", "--no-continue",
        "--retries", "0", "--fragment-retries", "0", "--extractor-retries", "0",
        "--file-access-retries", "0", "--abort-on-unavailable-fragments",
        "--socket-timeout", "20", "--max-filesize", str(maximum),
        "--cookies", str(cookie_path), "--format", VIDEO_INGRESS_FORMAT_EXPRESSION,
        "--merge-output-format", "mp4", "--fixup", "never", "--ffmpeg-location", str(ffmpeg_location),
        "--output", str(output), "--no-simulate", "--no-colors", "--no-overwrites",
        "--progress-template", "postprocess:NAVIA_PP:%(progress.postprocessor)s:%(progress.status)s",
        "--print", "before_dl:NAVIA_FORMATS:%(requested_formats.:.{format_id,vcodec,acodec,width,height,protocol})j",
        "--print", "before_dl:NAVIA_SINGLE:%(.{format_id,vcodec,acodec,width,height,protocol})j",
        "--print", "before_dl:NAVIA_DOWNLOAD_ID:%(id)j", "--print", "after_move:NAVIA_DOWNLOAD_COMPLETE:%(id)j",
        source_url,
    ]
    _, opts, urls, params = tool.parse_options(args)
    if (urls != [source_url] or opts.plugin_dirs != [] or opts.update_self or not opts.ignoreconfig
            or any(type(params.get(key)) is not int or params[key] != 0 for key in (
                "retries", "fragment_retries", "extractor_retries", "file_access_retries",
            ))
            or any(params.get(key) is not False for key in (
                "skip_unavailable_fragments", "continuedl", "check_formats", "simulate", "overwrites",
                "ignoreerrors", "geo_bypass", "skip_download", "cachedir",
            ))
            or any(params.get(key) for key in (
                "http_chunk_size", "external_downloader", "impersonate", "cookiesfrombrowser",
                "writeinfojson", "writesubtitles", "writeautomaticsub", "writethumbnail",
                "enable_file_urls", "nocheckcertificate", "allow_unplayable_formats", "postprocessors",
                "js_runtimes", "remote_components", "geo_verification_proxy", "external_downloader_args",
            ))
            or params.get("allowed_extractors") != ["bilibili"]
            or params.get("outtmpl", {}).get("default") != str(output)
            or params.get("max_filesize") != maximum or params.get("ffmpeg_location") != str(ffmpeg_location)
            or params.get("cookiefile") != str(cookie_path)
            or params.get("format") != VIDEO_INGRESS_FORMAT_EXPRESSION
            or params.get("merge_output_format") != "mp4" or params.get("fixup") != "never"
            or params.get("proxy") != "" or not params.get("noplaylist")):
        raise _TransportRefused("configuration_refused")
    return params


def _transport_backend(tool_path, tool):
    path = tool_path.resolve(strict=True)
    # load_verified_tool removes its temporary search path after the base hooks.
    sys.path.insert(0, str(path))
    try:
        urls = importlib.import_module("yt_dlp.networking._urllib")
        fd = importlib.import_module("yt_dlp.downloader.http").HttpFD
        select_fd = importlib.import_module("yt_dlp.downloader").get_suitable_downloader
        merger = importlib.import_module("yt_dlp.postprocessor.ffmpeg").FFmpegMergerPP
        for function in (
            tool.parse_options, tool.YoutubeDL.download, tool.YoutubeDL.dl, tool.YoutubeDL.run_pp,
            tool.YoutubeDL.build_request_director, merger.run.__wrapped__.__wrapped__,
            fd.download, fd.real_download, select_fd, urls.UrllibRH._send, urls.UrllibRH._create_instance,
            urls.HTTPHandler.https_open, urls._create_http_connection,
        ):
            module = sys.modules[function.__module__]
            loader = module.__loader__
            if (not isinstance(loader, zipimport.zipimporter) or Path(loader.archive).resolve() != path
                    or _nested_code(loader.get_code(module.__name__), function.__code__.co_qualname)
                    != function.__code__):
                raise _TransportRefused("configuration_refused")
        if (urls.HTTPHandler.do_open is not urllib.request.AbstractHTTPHandler.do_open
                or urls.http.client is not http.client):
            raise _TransportRefused("configuration_refused")
        return urls, fd, select_fd, merger
    finally:
        sys.path.remove(str(path))


def _transport_classes(tool, backend, fd, select_fd, merger, guard, projections):
    class PinnedUrllib(backend.UrllibRH):
        # Keep the canonical handler identifier while excluding every alternative.
        RH_KEY = backend.UrllibRH.RH_KEY
        _SUPPORTED_URL_SCHEMES = ("https",)

        def _send(self, request):
            return guard.send(super()._send, request)

        def _create_instance(self, proxies, cookiejar, legacy_ssl_support=None):
            if any(proxies.values()) or legacy_ssl_support:
                guard.refuse("configuration_refused")
            opener = super()._create_instance(proxies, cookiejar, legacy_ssl_support)
            handlers = [item for item in opener.handlers if type(item) is backend.HTTPHandler]
            redirects = [item for item in opener.handlers if type(item) is backend.RedirectHandler]
            if len(handlers) != 1 or len(redirects) != 1:
                guard.refuse("configuration_refused")
            handler, redirect = handlers[0], redirects[0]
            do_open = handler.do_open
            handler.do_open = lambda conn, req, **kwargs: guard.physical_open(
                do_open, conn, req, connection_factory=backend._create_http_connection, **kwargs)
            redirect.redirect_request = lambda *_args: guard.refuse("http_failed")
            return opener

    class TransportYDL(tool.YoutubeDL):
        def build_request_director(self, _handlers, preferences=None):
            director = super().build_request_director((PinnedUrllib,))
            if len(director.handlers) != 1 or type(next(iter(director.handlers.values()))) is not PinnedUrllib:
                guard.refuse("configuration_refused")
            return director

        def dl(self, name, info, subtitle=False, test=False):
            guard.require_open()
            if (test or subtitle or name == "-" or select_fd(info, self.params) is not fd):
                guard.refuse("selection_refused")
            parent = super().dl
            return guard.download(lambda: parent(name, info, subtitle, test), info,
                                  filename=name, subtitle=subtitle, test=test, frame=sys._getframe(1))

        def run_pp(self, pp, info):
            guard.require_open()
            is_merge = type(pp) is merger
            if is_merge and len(guard.finished) != 2:
                guard.refuse("native_download_failed")
            first_projection = len(projections)
            try:
                result = super().run_pp(pp, info)
                guard.require_open()
                return result
            except Exception:
                if is_merge:
                    events = projections[first_projection:]
                    if "NAVIA_PP:Merger:started" in events and "NAVIA_PP:Merger:finished" not in events:
                        guard.fail("remux_failed")
                raise

        def save_cookies(self):
            # The inherited close still closes the director; never write the
            # observed jar back to the parent-owned credential file.
            pass

        def to_stdout(self, message, *args, **kwargs):
            if (isinstance(message, str) and len(message) <= 4096 and "\r" not in message
                    and "\n" not in message and message.startswith(_OBSERVATION_PREFIXES)):
                if len(projections) >= 32:
                    guard.refuse("configuration_refused")
                projections.append(message)

        def to_screen(self, message, *args, **kwargs):
            if isinstance(message, str) and _POSTPROCESS.fullmatch(message):
                if len(projections) >= 32:
                    guard.refuse("configuration_refused")
                projections.append(message)

        def to_stderr(self, *args, **kwargs):
            pass

    return TransportYDL


def _transport_work_gate(deadline_monotonic_ns, cancel_fd):
    if (type(deadline_monotonic_ns) is not int or not 0 < deadline_monotonic_ns < 2**63
            or type(cancel_fd) is not int or not 3 <= cancel_fd < 2**31):
        raise _TransportRefused("configuration_refused")
    try:
        flags = fcntl.fcntl(cancel_fd, fcntl.F_GETFL)
        if ((flags & os.O_ACCMODE) != os.O_RDONLY or not flags & os.O_NONBLOCK
                or not stat.S_ISFIFO(os.fstat(cancel_fd).st_mode)):
            raise _TransportRefused("configuration_refused")
        os.set_inheritable(cancel_fd, False)
        poller = select.poll()
        poller.register(cancel_fd, select.POLLIN)
    except OSError:
        raise _TransportRefused("configuration_refused") from None

    def check():
        try:
            events = poller.poll(0)
        except OSError:
            raise _TransportRefused("configuration_refused") from None
        if events:
            if any(mask & select.POLLNVAL for _, mask in events):
                raise _TransportRefused("configuration_refused")
            raise _TransportRefused("cancelled")
        if time.monotonic_ns() >= deadline_monotonic_ns:
            raise _TransportRefused("deadline")

    return check


def run_selected_transport(*, tool_path, tool_sha256, identity, expected_format_ids, cookie_path,
                           ffmpeg_location, output, maximum, deadline_monotonic_ns, cancel_fd, emit=print,
                           selection_policy=None, selection_fd=None, selection_nonce=None):
    """Private diagnostic child, never accepting arbitrary tool flags."""
    guard = observer = exchange = None
    projections = []
    reason = "configuration_refused"
    previous = sys.getprofile()
    try:
        check_work = _transport_work_gate(deadline_monotonic_ns, cancel_fd)
        check_work()
        if selection_policy is None and selection_fd is None and selection_nonce is None and expected_format_ids is not None:
            expected_ids = tuple(_format_id(key) for key in expected_format_ids)
            if not 1 <= len(expected_ids) <= 2 or len(set(expected_ids)) != len(expected_ids):
                raise _TransportRefused(reason)
        elif (selection_policy == ORDER6_SELECTION_POLICY and expected_format_ids is None
              and selection_fd is not None and selection_nonce is not None):
            expected_ids = None
            exchange = _SelectionExchange(selection_fd, cancel_fd, selection_nonce, deadline_monotonic_ns, check_work)
        else:
            raise _TransportRefused(reason)
        cookie_path, ffmpeg_location, output = map(Path, (cookie_path, ffmpeg_location, output))
        if (previous is not None
                or type(maximum) is not int or not 1 <= maximum <= 9007199254740991
                or not output.is_absolute() or output.suffix != ".mp4" or "%" in str(output)
                or output.exists() or output.is_symlink()
                or not ffmpeg_location.is_absolute() or not ffmpeg_location.is_dir()
                or ffmpeg_location.parent != output.parent or ffmpeg_location.is_symlink()
                or cookie_path.parent != output.parent or not cookie_path.is_absolute()):
            raise _TransportRefused(reason)
        wrapper = (ffmpeg_location / "ffmpeg").lstat()
        if (not stat.S_ISREG(wrapper.st_mode) or wrapper.st_uid != os.getuid()
                or wrapper.st_nlink != 1 or stat.S_IMODE(wrapper.st_mode) != 0o700):
            raise _TransportRefused(reason)
        cookie = cookie_path.lstat()
        if (not stat.S_ISREG(cookie.st_mode) or cookie.st_nlink != 1 or cookie.st_uid != os.getuid()
                or stat.S_IMODE(cookie.st_mode) != 0o600):
            raise _TransportRefused(reason)
        tool, hooks = load_verified_tool(tool_path, tool_sha256)
        if exchange is not None:
            hooks["selector"] = _verified_order6_selector(tool_path, tool)
        observer = _TransportObserver(identity, hooks, expected_ids)
        if observer.invalid:
            raise _TransportRefused(reason)
        source_url = f"https://www.bilibili.com/video/{identity.media_id}?p={identity.part_index}"
        backend, fd, select_fd, merger = _transport_backend(tool_path, tool)
        params = _transport_params(tool, source_url, cookie_path, ffmpeg_location, output, maximum)
        tool.plugin_dirs.value = []
        guard = _TransportGuard(observer, source_url, maximum, output.parent, check_work, exchange)
        guard.require_open()
        ydl_type = _transport_classes(tool, backend, fd, select_fd, merger, guard, projections)
        reason = "tool_failed"
        sys.setprofile(observer)
        with ydl_type(params) as ydl:
            status = ydl.download([source_url])
        sys.setprofile(previous)
        guard.require_open()
        if observer.bound_urls() is None:
            reason = "selection_refused"
        elif len(guard.finished) != len(observer.expected_ids):
            reason = "native_download_failed"
        elif status == 0 and output.is_file() and not output.is_symlink() and output.stat().st_size > 0:
            document = observer.document()
            if document is not None:
                projections.append("NAVIA_SOURCE_ID:" + json.dumps(
                    document, ensure_ascii=True, separators=(",", ":"), allow_nan=False))
                guard.require_open()
                reason = "complete"
    except _TransportRefused as error:
        reason = guard.failure if guard is not None and guard.failure is not None else str(error)
    except (Exception, SystemExit):
        if guard is not None and guard.failure is not None:
            reason = guard.failure
        elif guard is not None and (observer.invalid or not observer.selected_ids):
            reason = "selection_refused"
    finally:
        sys.setprofile(previous)
        if observer is not None:
            observer.clear()
        if exchange is not None:
            try:
                exchange.endpoint.close()
            except OSError:
                if reason == "complete":
                    reason = "selection_refused"
    if reason == "complete":
        for projection in projections:
            emit(projection)
        try:
            guard.require_open()
        except _TransportRefused:
            reason = guard.failure
    if exchange is not None and guard is not None:
        facts = {
            "schemaVersion": "navia-order6-transport-facts/internal-v1",
            "candidateSubmitted": exchange.candidate_submitted,
            "permitAccepted": exchange.permit_accepted,
            "metadataSends": guard.metadata_count,
            "mediaSends": guard.media_count,
            "railsCompleted": len(guard.finished),
        }
        emit(_TRANSPORT_FACTS_MARKER + _selection_json(facts).decode("ascii"))
    emit(_TRANSPORT_MARKER + reason)
    return 0 if reason == "complete" else 1


def transport_remux_main(config_path, arguments):
    """Keep the owned observer and allow only local MOV-family copy remux."""
    from . import remux_observer

    execute = os.execv

    def local_exec(executable, argv):
        if tuple(arguments) in remux_observer._PROBES:
            return execute(executable, argv)
        safe_args = []
        for token in arguments:
            if token == "-i":
                safe_args.extend(("-protocol_whitelist", "file", "-f", "mov", "-enable_drefs", "0"))
            safe_args.append(token)
        return execute(executable, [executable, *safe_args])

    try:
        config = remux_observer._load_config(config_path)
        if tuple(arguments) not in remux_observer._PROBES:
            remux_observer.parse_copy_remux(arguments, media_root=Path(config["mediaRoot"]))
    except (OSError, ValueError):
        return 78
    # This runs in the private ffmpeg wrapper process, not the download child.
    # Keep the real observer and all its existing owner/revalidation checks.
    try:
        os.execv = local_exec
        return remux_observer.main(config_path, arguments)
    finally:
        os.execv = execute


def transport_main(argv=None):
    class TransportArgumentParser(argparse.ArgumentParser):
        def error(self, _message):
            print(_TRANSPORT_MARKER + "configuration_refused")
            raise SystemExit(2)

    parser = TransportArgumentParser(allow_abbrev=False, add_help=False)
    parser.add_argument("--tool", required=True, type=Path)
    parser.add_argument("--tool-sha256", required=True)
    parser.add_argument("--bvid", required=True)
    parser.add_argument("--cid", required=True)
    parser.add_argument("--part", required=True)
    parser.add_argument("--part-index", required=True, type=int)
    parser.add_argument("--part-count", required=True, type=int)
    parser.add_argument("--duration-seconds", required=True, type=float)
    parser.add_argument("--expected-format-id", action="append")
    parser.add_argument("--selection-policy")
    parser.add_argument("--selection-fd", type=int)
    parser.add_argument("--selection-nonce")
    parser.add_argument("--cookies", required=True, type=Path)
    parser.add_argument("--ffmpeg-location", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--max-filesize", required=True, type=int)
    parser.add_argument("--deadline-monotonic-ns", required=True, type=int)
    parser.add_argument("--cancel-fd", required=True, type=int)
    options = parser.parse_args(argv)
    identity = MediaIdentity("bilibili", options.bvid, options.cid, options.part, options.part_index,
                             options.part_count, options.duration_seconds)
    return run_selected_transport(
        tool_path=options.tool, tool_sha256=options.tool_sha256, identity=identity,
        expected_format_ids=options.expected_format_id, cookie_path=options.cookies,
        ffmpeg_location=options.ffmpeg_location, output=options.output, maximum=options.max_filesize,
        deadline_monotonic_ns=options.deadline_monotonic_ns, cancel_fd=options.cancel_fd,
        selection_policy=options.selection_policy, selection_fd=options.selection_fd, selection_nonce=options.selection_nonce,
    )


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
