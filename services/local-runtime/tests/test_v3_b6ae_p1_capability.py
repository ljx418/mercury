"""GC-B6AE P1: the capability receipt is explicit about what it proves."""

from __future__ import annotations

from navia_runtime.modules.media_companion.display_representation import capability
from navia_runtime.modules.media_companion.display_representation.isolation import SandboxLimits


def test_receipt_has_the_exact_documented_shape():
    receipt = capability.build_capability_receipt(
        {
            "pid": 1,
            "pidNamespaceInitPid": 1,
            "socketCreated": False,
            "socketErrno": 1,
            "etcReadable": False,
            "mntReadable": False,
            "externalMediaOpened": False,
            "addressSpaceLimit": "1073741824",
            "fileSizeLimit": "8388608",
            "openFilesLimit": "64",
            "cpuSecondsLimit": 60,
            "inheritedDescriptors": [0, 1, 2],
            "decoderVersion": "19.0.1",
            "decoderError": None,
        },
        limits=SandboxLimits().as_payload(),
    )
    assert set(receipt) == {
        "schemaVersion",
        "policyId",
        "verdict",
        "facts",
        "missingFacts",
        "reasons",
        "measuredLimits",
        "decoder",
        "probe",
    }
    assert receipt["schemaVersion"] == "navia-display-capability/v1"
    assert receipt["policyId"] == "chapter-display-local-v1"
    assert receipt["verdict"] == "supported"
    assert set(receipt["facts"]) == set(capability.REQUIRED_FACTS)
    assert receipt["measuredLimits"]["sourceBytes"] == 2147483648
    assert receipt["measuredLimits"]["totalDecodedFrames"] == 32768
    assert receipt["measuredLimits"]["chapterDecodedFrames"] == 4096
    assert receipt["measuredLimits"]["pngBytes"] == 8388608


def test_a_missing_capability_is_blocked_and_never_a_pass():
    evaluation = capability.evaluate_probe(
        {
            "socketCreated": True,
            "etcReadable": False,
            "mntReadable": False,
            "externalMediaOpened": False,
            "addressSpaceLimit": "1073741824",
            "fileSizeLimit": "8388608",
            "pidNamespaceInitPid": 1,
            "decoderVersion": "19.0.1",
        }
    )
    assert evaluation["verdict"] == "blocked"
    assert "network_denied" in evaluation["missingFacts"]
    assert evaluation["reasons"]


def test_an_unlimited_resource_is_not_a_proven_limit():
    assert capability._is_limit_applied("unlimited") is False
    assert capability._is_limit_applied("1073741824") is True
    assert capability._is_limit_applied(None) is False


def test_decoder_identity_is_content_addressed_and_stable():
    first = capability.decoder_identity()
    second = capability.decoder_identity()
    assert first["libraryContent"]["contentSha256"] == second["libraryContent"]["contentSha256"]
    assert first["versions"]["pyav"] == "19.0.1"
    assert first["libraryContent"]["fileCount"] > 0
    # The identity never publishes an absolute path.
    assert "/" not in first["libraryContent"]["contentSha256"]
