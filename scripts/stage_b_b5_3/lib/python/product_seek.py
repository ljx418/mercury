"""Private bounded transport to the actual sealed product seek.py owner."""

import importlib
import importlib.machinery
import importlib.util
import json
import os
from pathlib import Path
import resource
import sys


VERSION = "navia-product-seek-digests/private-v1"
INPUT_BYTES = 16777216
MEMORY_BYTES = 2147483648
DEFINITIONS = "https://navia.local/contracts/gc-b6ae/product/definitions/v1"


def main():
    try:
        resource.setrlimit(resource.RLIMIT_AS, (MEMORY_BYTES, MEMORY_BYTES))
        if resource.getrlimit(resource.RLIMIT_AS) != (MEMORY_BYTES, MEMORY_BYTES):
            raise ValueError("memory bound")
        root = Path(os.environ["NAVIA_SEEK_RUNTIME_SOURCE_ROOT"])
        if not root.is_absolute():
            raise ValueError("source root")
        owner_path = (root / "navia_runtime/modules/media_companion/display_representation/seek.py").resolve(strict=True)
        # Loading the aggregate Runtime package initializes unrelated native
        # media libraries. Route relative imports to the exact sealed display
        # directory without executing those ancestor package initializers.
        spec = importlib.machinery.ModuleSpec("_navia_sealed_display_seek", loader=None, is_package=True)
        spec.submodule_search_locations = [str(owner_path.parent)]
        sys.modules[spec.name] = importlib.util.module_from_spec(spec)
        owner = importlib.import_module(spec.name + ".seek")
        if Path(owner.__file__).resolve(strict=True) != owner_path:
            raise ValueError("owner identity")
        contracts = importlib.import_module(spec.name + ".contracts")
        if Path(contracts.__file__).resolve(strict=True) != owner_path.with_name("contracts.py"):
            raise ValueError("contract owner identity")
        data = sys.stdin.buffer.read(INPUT_BYTES + 1)
        if len(data) > INPUT_BYTES:
            raise ValueError("input bound")
        request = contracts.strict_json_loads(data.decode("utf-8", errors="strict"))
        fields = {
            "binding": "Binding", "displayGenerationId": "Uuid", "manifestSha256": "Sha256",
            "chapterId": "ChapterId", "frameId": "Uuid", "seekTarget": "NonnegativeRational",
        }
        target_schema = {"type": "object", "additionalProperties": False,
                         "required": list(fields), "properties": {
                             key: {"$ref": DEFINITIONS + "#/$defs/" + kind} for key, kind in fields.items()
                         }}
        schema = {"type": "object", "additionalProperties": False,
                  "required": ["version", "targets"], "properties": {
                      "version": {"const": VERSION},
                      "targets": {"type": "array", "minItems": 1, "maxItems": 12, "items": target_schema},
                  }}
        contracts.package().validator(DEFINITIONS).evolve(schema=schema).validate(request)
        digests = [owner.seek_target_sha256(
            binding=target["binding"], display_generation_id=target["displayGenerationId"],
            manifest_sha256=target["manifestSha256"], chapter_id=target["chapterId"],
            frame_id=target["frameId"], seek_target=target["seekTarget"],
        ) for target in request["targets"]]
        sys.stdout.write(json.dumps({"version": VERSION, "digests": digests}, separators=(",", ":")))
        return 0
    except Exception:
        # Neither content, local paths nor exception text leave the private child.
        sys.stdout.write('{"version":"' + VERSION + '","error":"owner_refused"}')
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
