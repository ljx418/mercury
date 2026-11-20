"""Original FRAME-01 / I1-R08: real transform implementation content drift.

Only selected real files are copied into explicit owned PIL/NumPy hash roots.
Loaded modules keep their implementations and versions; only package __file__
roots are rebound for the production identity reader. Mutated copies are never
imported, loaded or executed. This tests identity, not corrupted-codec behavior,
pixel correctness, complete dependency sealing, or manifest enforcement/T26.
"""

from __future__ import annotations

import inspect
from pathlib import Path
import shutil

import pytest

from navia_runtime.modules.media_companion.display_representation.capability import (
    decoder_identity, library_content_identity,
)


@pytest.mark.parametrize("target", [
    "pil-image-resize", "pil-native-core", "pil-png-save", "numpy-rotation",
])
def test_real_transform_file_content_drift_changes_only_transform_identity(tmp_path, monkeypatch, target):
    import av
    import numpy
    import PIL
    from PIL import Image, PngImagePlugin

    # These are the actual owners used by pixels.py: PIL Image BOX resizing /
    # native core / PNG save, and NumPy's rot90 implementation for quadrants.
    original_roots = {
        "PIL": Path(PIL.__file__).resolve().parent,
        "numpy": Path(numpy.__file__).resolve().parent,
    }
    rotation_source = inspect.getsourcefile(inspect.unwrap(numpy.rot90))
    assert rotation_source is not None, "the actual NumPy rotation source is required"
    implementations = {
        "pil-image-resize": ("PIL", Path(Image.__file__).resolve(), b"def resize(", 4),
        "pil-native-core": ("PIL", Path(Image.core.__file__).resolve(), None, None),
        "pil-png-save": ("PIL", Path(PngImagePlugin.__file__).resolve(), b"def _save(", 5),
        "numpy-rotation": ("numpy", Path(rotation_source).resolve(), b"def rot90(", 4),
    }
    roots = {name: tmp_path / name for name in original_roots}
    selected = [
        ("PIL", Path(PIL.__file__).resolve()),
        ("numpy", Path(numpy.__file__).resolve()),
        *((package, source) for package, source, _needle, _offset in implementations.values()),
    ]
    originals, copies = {}, {}
    for package, source in selected:
        assert source.is_file()
        relative = source.relative_to(original_roots[package])
        destination = roots[package] / relative
        assert not destination.exists(), "selected real implementation files must be distinct"
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, destination)
        originals[source] = source.read_bytes()
        assert destination.read_bytes() == originals[source]
        copies[source] = destination

    av_file = av.__file__
    image_file, core_file, png_file = Image.__file__, Image.core.__file__, PngImagePlugin.__file__
    version_attributes = (av.__version__, PIL.__version__, numpy.__version__)
    # decoder_identity resolves only these two package roots. Do not rebind
    # __path__, replace modules/hash functions, or load any file from the copies.
    monkeypatch.setattr(PIL, "__file__", str(copies[Path(PIL.__file__).resolve()]))
    monkeypatch.setattr(numpy, "__file__", str(copies[Path(numpy.__file__).resolve()]))
    hash_roots = [roots["PIL"], roots["numpy"]]
    before = decoder_identity()
    assert before["transformContent"] == library_content_identity(hash_roots)
    assert before["transformContent"]["fileCount"] == len(selected)
    assert before["libraryContent"]["fileCount"] > 0
    per_root_before = {name: library_content_identity([root]) for name, root in roots.items()}

    package, source, needle, offset = implementations[target]
    destination = copies[source]
    before_bytes = destination.read_bytes()
    assert before_bytes
    if needle is None:
        # The copied native binary is hashed only, never dlopen'd after mutation.
        position = len(before_bytes) // 2
    else:
        assert needle in before_bytes, "the actual selected implementation must contain its owner"
        position = before_bytes.index(needle) + offset
    changed = bytearray(before_bytes)
    changed[position] ^= 1
    destination.write_bytes(changed)
    assert destination.stat().st_size == len(before_bytes)
    assert destination.read_bytes() != before_bytes
    assert sum(left != right for left, right in zip(before_bytes, changed)) == 1

    after = decoder_identity()
    assert after["transformContent"] == library_content_identity(hash_roots)
    assert after["transformContent"]["contentSha256"] != before["transformContent"]["contentSha256"]
    assert after["transformContent"]["fileCount"] == before["transformContent"]["fileCount"]
    assert after["transformContent"]["byteCount"] == before["transformContent"]["byteCount"]
    assert after["libraryContent"] == before["libraryContent"]
    assert after["versions"] == before["versions"]
    assert after["pythonVersion"] == before["pythonVersion"]
    assert after["decoderEngine"] == before["decoderEngine"] == "pyav"
    for name, root in roots.items():
        identity = library_content_identity([root])
        assert identity["fileCount"] == per_root_before[name]["fileCount"]
        assert identity["byteCount"] == per_root_before[name]["byteCount"]
        assert (identity["contentSha256"] != per_root_before[name]["contentSha256"]) is (name == package)
    assert (av.__version__, PIL.__version__, numpy.__version__) == version_attributes
    assert av.__file__ == av_file
    assert (Image.__file__, Image.core.__file__, PngImagePlugin.__file__) == (image_file, core_file, png_file)
    for installed, original in originals.items():
        assert installed.read_bytes() == original, "installed implementation bytes must never be edited"
