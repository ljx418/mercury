"""GC-B6AE chapter display representation (policy ``chapter-display-local-v1``).

This package owns the *new* display generation that renders one real PNG per
published semantic chapter.  It never mutates the frozen V2.1 semantic bytes,
catalog, citations, quality block or provider receipt: the display generation
is published as an independent immutable object bound to those bytes.

Module ownership (GC-B6AE D1 implementation packet):

* :mod:`rational`    -- exact rational time arithmetic (package agnostic).
* :mod:`pixels`      -- the sealed pixel transform and PNG encoder (package agnostic).
* :mod:`sandbox_bootstrap` -- child side sandbox setup (package agnostic).
* :mod:`worker`      -- child side decode worker (package agnostic).
* :mod:`isolation`   -- parent side sandbox launcher and capability probe.
* :mod:`capability`  -- the P1 capability receipt builder.
* :mod:`contracts`   -- frozen contract loading and validation.
* :mod:`storage`     -- persistent capacity accounting owner.
* :mod:`service`     -- the display operation lifecycle owner.

The package agnostic modules (``rational``, ``pixels``, ``sandbox_bootstrap``,
``worker``) are executed inside the decode sandbox by *path*, so they must not
use relative imports.
"""

from __future__ import annotations

__all__ = ["POLICY_ID", "PIXEL_TRANSFORM_ID"]

POLICY_ID = "chapter-display-local-v1"
PIXEL_TRANSFORM_ID = "navia-rgb24-fit1280-png-v1"
