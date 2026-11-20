"""Real Runtime with the explicitly authored input-dependency boundary.

The fixture substitutes only the original media input's declared dependency
generation. It is not evidence that production ASR/managed tools are ready.
"""
import json
import os
import stat
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[4] / "services/local-runtime"))


def install_authored_input(runtime_app):
    path = Path(os.environ["NAVIA_B6_AUTHORED_INPUT_FILE"])

    def resolve(task_id):
        descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
        try:
            metadata = os.fstat(descriptor)
            if not stat.S_ISREG(metadata.st_mode) or metadata.st_size > 4096:
                return None
            with os.fdopen(os.dup(descriptor), "rb") as source:
                document = json.loads(source.read(4097))
        finally:
            os.close(descriptor)
        if (set(document) != {"schemaVersion", "taskId", "sourceIdentity", "dependencyGeneration"}
                or document["schemaVersion"] != "navia-authored-display-input/v1"
                or document["taskId"] != task_id
                or not isinstance(document["dependencyGeneration"], str)):
            return None
        task = runtime_app.media_outline_task_store.get(task_id)
        if task["sourceIdentity"] != document["sourceIdentity"]:
            return None
        return document["dependencyGeneration"]

    runtime_app.media_display_service._dependency_generation_resolver = resolve


if __name__ == "__main__":
    import navia_runtime.app as runtime_app
    import uvicorn

    install_authored_input(runtime_app)
    uvicorn.run(runtime_app.app, host="127.0.0.1", port=int(sys.argv[1]), log_level="warning")
