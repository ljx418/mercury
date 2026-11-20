# GC-B6O — privacy scan

## The scanned classes

The scan covers every forbidden content class of a public acceptance package:
the production secret patterns of the harness, a Cookie value or a Cookie
header, a Provider or model identity, a Provider response envelope, an
absolute runtime, home, user or Windows path, a private root name, raw media
bytes or a raw media file name, a long encoded payload, a media-task evidence
identifier, and the media-content classes of the harness (speech, image
text, vision caption, brief, claim, chapter title and video title).

## The result over the public package

The package payloads are scanned as they are written. **Zero hits** over all
classes.

Two payload revisions were needed to reach that state, and both are
rephrasings of the NARRATIVE, never of a leak:

1. the zero-external-action table used the abbreviation of an image-text
   boundary; the sentence now names the boundary in words;
2. this payload and the command log quoted the detector patterns and the
   retained-root pattern literally. A package that quotes the patterns it is
   scanned against is not mechanically clean, so the descriptions are now
   abstract.

## The result over the changed implementation files

The changed harness modules are scanned with the same classes. Every hit is a
production CONSTANT of the detectors themselves and not a leak: the secret
shapes of the harness (written in the source as the detectors), a receipt
FIELD NAME, a derived-text scope ENUM VALUE, a repository-relative filter
that excludes the test tree from the closure, and a Runtime route path.

The batch introduced NO new secret, NO Cookie value, NO Provider identity,
NO response envelope, NO absolute private path, NO raw media, NO evidence
identifier and NO media text.

## The result over the changed narrative and control files

The hits in `AGENTS.md` are PRE-EXISTING historical words of earlier
narrative paragraphs; the GC-B6O paragraph adds none of them. The execution
control and the Stage B packet carry no hit at all.

## The receipts

The probe receipts are path-free by construction: the probe facts are a key,
a digest, a byte count and three booleans, and every refusal is a stable
code. The probe child prints one JSON line and never prints an absolute
path, the schema bytes, the exception text, a Provider identity or a private
root: its failure reason is a closed enum.
