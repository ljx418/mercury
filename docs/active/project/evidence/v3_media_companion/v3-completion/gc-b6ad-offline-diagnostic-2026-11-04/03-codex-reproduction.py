"""Historical diagnostic; run from services/local-runtime before GC-B6AD fix.

This asserts the observed defect, not the desired regression behavior.
"""

import json
import sys

sys.path.insert(0, ".")
sys.path.insert(0, "tests")
from test_v3_gc_b6ac_visual_seek_alignment import candidate, item, visual_evidence
from navia_runtime.modules.media_companion.comprehension.diagnostics import anchor_diagnostic
from navia_runtime.modules.media_companion.comprehension.quality import (
    chapter_anchors,
    chapters_have_visual_frame_coverage,
)

evidence = visual_evidence() + [item(5, 1190, "transcript")]
value = candidate()
value["chapters"][0]["evidenceIds"] = [evidence[0]["evidenceId"]]
value["chapters"][1]["evidenceIds"] = [
    evidence[2]["evidenceId"], evidence[4]["evidenceId"]
]
anchors = chapter_anchors(value, evidence)
ends = anchors[1:] + [max(row["timestampEndMs"] for row in evidence)]
available = [
    sum(row["kind"] == "frame" and start <= row["timestampStartMs"] < end
        for row in evidence)
    for start, end in zip(anchors, ends)
]
assert available == [1, 1]
assert chapters_have_visual_frame_coverage(value, evidence) is False
facts = anchor_diagnostic(value, evidence)
assert facts == {
    "chapterAnchorCount": 2,
    "duplicateAnchorCount": 0,
    "nonIncreasingAnchorCount": 0,
    "unknownEvidenceReference": False,
    "firstChapterIncludesBoundaryEvidence": True,
    "lastChapterIncludesBoundaryEvidence": True,
}
print(json.dumps({"inWindowFrameCounts": available, "coveragePredicate": False,
                  "anchors": facts}))
