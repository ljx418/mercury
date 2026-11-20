# GC-B6T — privacy scan

## The scanned classes

The scan covers every forbidden content class of a public acceptance package:
the production secret patterns of the harness, a Cookie value or a Cookie
header, a Provider or model identity, a Provider response envelope, an
absolute runtime, home, user or Windows path, a private root name, raw media
bytes or a raw media file name, a long encoded payload, a media-task evidence
identifier, and the media-content classes of the harness (speech, image text,
vision caption, brief, claim, chapter title and video title).

## The result over the public evidence package

The package payloads are scanned as they are written. **Zero hits** over all
classes.

## The result over the changed implementation files

Every hit in a changed module is a production CONSTANT of the detectors
themselves and not a leak: the secret shapes of the harness, a receipt FIELD
NAME, a derived-text scope ENUM VALUE, a repository-relative filter and a
Runtime route path.

The batch introduced NO new secret, NO Cookie value, NO Provider identity, NO
response envelope, NO absolute private path, NO raw media, NO evidence
identifier and NO media text.

## The new product surface

The observation is the only new machine-readable product surface. Its
contract has exactly ten keys and its values are an enum, a boolean or a
counter. The composition case "publishes an EXACT observation that carries no
content" asserts that the serialized observation contains no BVID, no title, no
host, no URL, no Cookie and no key. The enums it carries are the phase enum
(including the non-terminal `waiting_runtime`), the five state enums
(including the truthful `attached` and `published` acquisitions) and the
allowlisted failure codes (including `V3_MEDIA_STAGE_A_ATTEMPT_CONFLICT`);
none of them carries content.

## The new harness facts

The sanitizer stores only the exact observation. The Stage A diagnostic gains
three fields — the product phase, the product failure code and the
observation state — and they are an enum, an allowlisted code and an enum.
The public projection keeps the existing GC-B6M facts with their meaning
unchanged.

## The scan receipts of the FINAL tree

| Scan | Result |
|---|---|
| both public evidence packages | **0 hits** over every forbidden class |
| the changed implementation modules | 1 pattern class with hits, and every hit is a production CONSTANT of the detectors themselves: the forbidden-value assertions of the two matrices (`SESSDATA`, `sk-`, a synthetic BVID, a host) — not a leak |
| the narrative and control files | only PRE-EXISTING hits of the frozen packet (the denominator BVIDs and the frozen Cookie path reference); the GC-B6T additions carry none |

The batch introduced NO new secret, NO Cookie value, NO Provider identity, NO
response envelope, NO absolute private path, NO raw media, NO evidence
identifier and NO media text.
