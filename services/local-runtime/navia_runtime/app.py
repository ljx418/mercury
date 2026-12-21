from __future__ import annotations

import asyncio
import hashlib
import json
import logging
from concurrent.futures import Future, ThreadPoolExecutor
import os
import secrets
import signal
import threading
import time
from collections.abc import Iterable
from pathlib import Path
from typing import Any, Callable
from weakref import WeakValueDictionary

from fastapi import BackgroundTasks, FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse, Response, StreamingResponse
from starlette.requests import ClientDisconnect

from navia_runtime import __version__
from navia_runtime.contracts import AgentEventType, ErrorCode, agent_event, failure, new_id, success, utc_now
from navia_runtime.modules.adapters.runtime import AdapterRegistry, default_adapter_registry
from navia_runtime.modules.agent_loop.runtime import run_agentic_turn, run_core_provider_turn_async
from navia_runtime.modules.agent_loop.runtime.pi_sidecar_client import PiSidecarClient, PiSidecarError
from navia_runtime.modules.mindmap.runtime import generate_mindmap_payload
from navia_runtime.modules.memory.data_service_adapter import KnowledgeAdapterError, build_knowledge_adapter_from_env
from navia_runtime.modules.memory.data_service_client import DataServiceClientError
from navia_runtime.modules.memory.permissions import PermissionFailure, PermissionService
from navia_runtime.modules.memory.guards import reject_local_candidate, validate_forget_input
from navia_runtime.modules.knowledge_v3 import KnowledgeV3Error, KnowledgeV3Store
from navia_runtime.modules.media_companion.credential_transport import (
    CredentialChannelStore,
    CredentialLeaseStore,
    MAX_ENVELOPE_BODY_BYTES,
    CredentialAccessOwner,
    MediaCredentialAuthenticator,
    MediaCredentialFailure,
)
from navia_runtime.modules.companion import CompanionFailure, CompanionSessionBroker
from navia_runtime.modules.media_companion.bilibili_policy import (
    BILIBILI_SOURCE_PROOF_ENVELOPE_POLICY,
    BILIBILI_SOURCE_PROOF_TRANSPORT_POLICY,
)
from navia_runtime.modules.media_companion.acquisition.source_proof import (
    SourceProofConsumer,
)
from navia_runtime.modules.media_companion.processing_handoff import (
    ProcessingHandoffOwner,
)
from navia_runtime.modules.media_companion.local_import import (
    ImportError as LocalMediaImportError,
)
from navia_runtime.modules.media_companion.local_import import (
    observations as local_import_observations,
)
from navia_runtime.modules.media_companion.local_import.contracts import (
    MAX_IMPORT_BYTES as LOCAL_IMPORT_MAX_BYTES,
    MAX_DURATION_MS as LOCAL_IMPORT_MAX_DURATION_MS,
    WRITER_SLICE_BYTES as LOCAL_IMPORT_WRITER_SLICE_BYTES,
    public_status as local_import_public_status,
    validate_create_body as validate_local_import_create_body,
)
from navia_runtime.modules.media_companion.local_import.manager import (
    ImportSession,
    TokenRegistry,
)
from navia_runtime.modules.media_companion.local_import.orchestrator import (
    LocalImportOrchestrator,
)
from navia_runtime.modules.media_companion.local_import.preparer import (
    LocalMediaPreparer,
)
from navia_runtime.modules.media_companion.local_import.runtime import (
    LocalImportManager,
)
from navia_runtime.modules.media_companion.local_import.store import (
    LocalMediaImportStore,
)
from navia_runtime.modules.media_companion.dependencies import (
    MediaDependencyError,
    MediaDependencyManager,
)
from navia_runtime.modules.media_companion.dependencies.manager import (
    default_managed_root,
)
from navia_runtime.modules.media_companion.asr import (
    AsrModelManager,
    AsrModelManagerError,
    AsrProviderError,
    FunAsrLlamaCppProviderAdapter,
    V3_BASELINE_ASR_MODEL_ID,
)
from navia_runtime.modules.media_companion.asr.model_manager import MAX_OFFLINE_PACKAGE_BYTES
from navia_runtime.modules.media_companion.acquisition import (
    MediaAcquisitionCoordinator,
    MediaAcquisitionError,
    AcquisitionAudioRef,
    SenseVoiceTranscriptService,
    TaskAudioStager,
    TranscriptTask,
    ArtifactRef,
    TaskArtifactError,
    TaskArtifactSandbox,
    CaptureSinkFailure,
    MediaCaptureFailure,
    MediaCaptureGrantService,
    RuntimeCaptureSink,
)
from navia_runtime.modules.media_companion.acquisition.coordinator import request_from_payload
from navia_runtime.modules.media_companion.acquisition.bilibili import BilibiliMediaAcquirer
from navia_runtime.modules.media_companion.acquisition.downloaders import YtDlpMediaDownloader
from navia_runtime.modules.media_companion.transcript_projection import MediaTranscriptProjectionService
from navia_runtime.modules.media_companion.task_store import MediaTaskStore, MediaTaskStoreError
from navia_runtime.modules.media_companion.product_materializer import MediaProductMaterializer
from navia_runtime.modules.media_companion.comprehension.automatic import AutomaticReading
from navia_runtime.modules.media_companion.reading_metrics import timings
from navia_runtime.modules.media_companion.product_services import MediaAskService, MediaExportService
from navia_runtime.modules.media_companion.media_cache import MediaCacheError, MediaDownloadCache
from navia_runtime.modules.media_companion.display_representation.contracts import (
    DisplayContractError,
    strict_request_json_loads as display_strict_json_loads,
)
from navia_runtime.modules.media_companion.display_representation.contracts import (
    canonical_hash as contracts_canonical_hash,
)
from navia_runtime.modules.media_companion.display_representation.service import (
    DisplayOperationError,
    DisplayRepresentationService,
)
from navia_runtime.modules.media_companion.display_representation.storage import (
    DisplayStorageAccountant,
)
from navia_runtime.modules.media_companion.portal_settings import (
    MediaPortalSettingsError,
    MediaPortalSettingsStore,
    PreferredCredentialResolver,
)
from navia_runtime.modules.media_companion.comprehension import DeepSeekStrictGroundedSynthesisProvider, MediaComprehensionService, MiniMaxGroundedSynthesisProvider
from navia_runtime.modules.media_companion.comprehension.reading_routes import ReadingRoutes
from navia_runtime.modules.media_companion.comprehension.service import (
    recipient_config_sha256,
    recipient_origin,
    recipient_snapshot,
)
from navia_runtime.modules.media_companion.comprehension.concept_graph import (
    ConceptGraphError,
    ConceptGraphService,
)
from navia_runtime.modules.media_companion.input_authority import MediaInputAuthority
from navia_runtime.modules.adapters.media_vision import VisionConsentStore
from navia_runtime.modules.media_companion.vision import (
    SecretStoreError,
    UnavailableSecretStore,
    VisionProviderError,
    VisionProviderAdapterRegistry,
    VisionProviderStore,
    MINIMAX_ADAPTER_KIND,
    create_system_secret_store,
)
from starlette.concurrency import run_in_threadpool
from navia_runtime.modules.page_reading.runtime import build_high_signal_page_perception
from navia_runtime.provider_settings import (
    DEEPSEEK_STRICT_MODELS,
    DeepSeekProvider,
    ProviderMissingError,
    ProviderRegistry,
    ProviderSettingsError,
    SettingsStore,
)
from navia_runtime.runtime_profile import (
    DEFERRED_MESSAGE,
    detect_deferred_intent,
    resolve_context_strategy,
    resolve_profile,
)
from navia_runtime.state_machine import mermaid_graph
from navia_runtime.stores import InMemoryEventStream, SQLiteEventStore, SQLiteSessionStore
from navia_runtime.v2.artifacts import V2ArtifactStore
from navia_runtime.v2.incremental import compute_snapshot_diff
from navia_runtime.v2.runtime_evidence import run_controlled_runtime_evidence
from navia_runtime.v2.schemas import SchemaValidationError
from navia_runtime.v2.workbench import build_workbench

logger = logging.getLogger(__name__)


ALLOWED_ORIGINS = {
    "http://localhost:5173",
    "http://127.0.0.1:5173",
}

app = FastAPI(title="Navia Local Runtime", version=__version__)


def default_db_path() -> Path:
    configured = os.environ.get("NAVIA_DB_PATH")
    if configured:
        return Path(configured)
    return Path(__file__).resolve().parents[3] / ".navia/navia.sqlite3"


def default_asr_bundled_root() -> Path:
    configured = os.environ.get("NAVIA_BUNDLED_ASR_ROOT")
    if configured:
        return Path(configured)
    return default_db_path().parent / "bundled-asr"


def default_asr_root() -> Path:
    configured = os.environ.get("NAVIA_ASR_ROOT")
    if configured:
        return Path(configured)
    return default_db_path().parent / "asr"


def default_media_task_root() -> Path:
    configured = os.environ.get("NAVIA_MEDIA_TASK_ROOT")
    if configured:
        return Path(configured)
    return Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache")) / "navia/media-tasks"


def default_media_asr_task_root() -> Path:
    configured = os.environ.get("NAVIA_MEDIA_ASR_TASK_ROOT")
    if configured:
        return Path(configured)
    return Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache")) / "navia/media-asr-tasks"


def default_media_download_cache_root() -> Path:
    configured = os.environ.get("NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT")
    if configured:
        return Path(configured)
    return Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache")) / "navia/media-downloads"


event_store = SQLiteEventStore(default_db_path())
event_stream = InMemoryEventStream()
session_store = SQLiteSessionStore(default_db_path())
try:
    vision_secret_store = create_system_secret_store()
except SecretStoreError:
    vision_secret_store = UnavailableSecretStore()
settings_store = SettingsStore(default_db_path(), vision_secret_store)
provider_registry = ProviderRegistry(settings_store)
vision_provider_store = VisionProviderStore(
    Path(os.environ.get("NAVIA_VISION_PROVIDER_DB_PATH", default_db_path())),
    vision_secret_store,
)
media_portal_settings_store = MediaPortalSettingsStore(default_db_path(), vision_secret_store)
media_download_cache = MediaDownloadCache(default_media_download_cache_root(), default_db_path())
vision_provider_adapter = VisionProviderAdapterRegistry()
pi_sidecar_client = PiSidecarClient()
v2_artifact_store = V2ArtifactStore(default_db_path())
knowledge_adapter = build_knowledge_adapter_from_env()
knowledge_v3_store = KnowledgeV3Store(default_db_path())
companion_session_broker = CompanionSessionBroker()
permission_service = PermissionService(knowledge_adapter, companion_session_broker.accepts)
media_credential_authenticator = MediaCredentialAuthenticator(companion_session_broker.accepts)
media_credential_channel_store = CredentialChannelStore(
    policies=(BILIBILI_SOURCE_PROOF_TRANSPORT_POLICY,),
)
media_credential_lease_store = CredentialLeaseStore(
    policies=(BILIBILI_SOURCE_PROOF_ENVELOPE_POLICY,),
)
media_credential_resolver = PreferredCredentialResolver(media_portal_settings_store, media_credential_lease_store)
# P2: the ONE access owner.  It selects EXACTLY ONE authority before any
# retrieval and never switches an expired or revoked authority to another
# one.  The materializer receives an authority CONTEXT, never a credential
# list.
media_credential_access_owner = CredentialAccessOwner(
    leases=media_credential_lease_store,
    persistent=media_portal_settings_store,
    authority_epoch=lambda task_id: media_outline_task_store.source_authority_epoch(task_id),
)

asr_model_manager = AsrModelManager(
    default_asr_root(),

    bundled_root=default_asr_bundled_root(),
)

# WP-A: the Runtime is the ONLY owner of media dependency readiness. The
# manager verifies the four frozen dependencies, owns the single repair job and
# publishes content-addressed generations.
media_dependency_manager = MediaDependencyManager(
    asr_manager=asr_model_manager,
    managed_root=default_managed_root(default_db_path()),
)
media_outline_task_store = MediaTaskStore(default_db_path())
# P1/P2: the owner of the private local processing handoff and its
# monotonic stop latch.  It is composed AFTER the task store it audits.
media_processing_handoff_owner = ProcessingHandoffOwner(
    store=media_outline_task_store,
    leases=media_credential_lease_store,
    access=media_credential_access_owner,
)
# WP-B: the local-import store is the durable truth; the manager owns the
# in-process upload token, the streaming writer and cancellation. Neither ever
# sees a client file name, a client path, a URL or a client-supplied hash.
local_media_import_store = LocalMediaImportStore(default_db_path())
local_media_import_manager = LocalImportManager(local_media_import_store)
local_media_import_manager._media_root = str(default_media_task_root() / "local-imports")

#: The REGISTERED acquisition policies of the composed coordinator.  The
#: concept graph verifies the source authority against EXACTLY this tuple:
#: a policy that is merely not "legacy-unverified" is never proof.
REGISTERED_ADAPTER_POLICIES = {"bilibili": ("bilibili-media-consent/v1", 2)}

media_acquisition_coordinator = MediaAcquisitionCoordinator(
    TaskArtifactSandbox(default_media_task_root()),
    authority_store=media_outline_task_store,
    # P2: the coordinator selects EXACTLY ONE credential authority per
    # acquisition and never keeps a naked credential list.
    access_owner=media_credential_access_owner,
    # GC-B6AE-C (R01): the acquisition owner resolves the CURRENT verified
    # dependency generation; the resolver is called at use time.
    dependency_generation_resolver=lambda task_id: _current_media_dependency_generation(task_id),
    # P1/P2: the application EXPLICITLY composes the approved profile.  The
    # legacy revision-1 grants are never upgraded.
    adapter_policies=dict(REGISTERED_ADAPTER_POLICIES),
)
# C3: the eligibility query is the PRODUCTION coordinator's, not a fake. The
# import surface may allocate a record, a token, a quota, a sandbox or a
# writer only after the coordinator has proved the task/source eligible.
local_media_import_manager._eligibility_resolver = (
    media_acquisition_coordinator.local_import_eligibility
)
media_execute_locks: WeakValueDictionary[str, asyncio.Lock] = WeakValueDictionary()
media_capture_grant_service = MediaCaptureGrantService()
runtime_capture_sink = RuntimeCaptureSink(media_acquisition_coordinator.sandbox)

V3_YT_DLP_SHA256 = "1fa6733c37ea6fb51c99ad8fe785e7b7e5f3246c9b980230329d4fb72ed8d4d6"
V3_FFMPEG_SHA256 = "ed16af623947494a72e284b6eb8ff225f2da22b38b5d5069c2fd4b4ba3384e41"


def _record_media_source_consumption(**kwargs) -> None:
    """Record the source consumption receipt of an ACTUAL raw read.

    The authority and the dependency generation are resolved at CALL time,
    because the downloader is composed before them.  A failure is never
    fatal: the receipt is an additional fact, and a task without a proved
    receipt simply cannot use the new display operation.
    """

    authority = media_input_authority
    if authority is None:
        return
    observations = kwargs.pop("observations", None)
    kwargs.pop("dependency_generation", None)
    # The PRIVATE producer trace of THIS acquisition.  It is handed over
    # unchanged and it is never a cross-task or cross-call cache.
    producer_trace = kwargs.pop("producer_trace", None)
    try:
        authority.record_portal_consumption(
            **kwargs,
            observations=observations,
            dependency_generation=_current_media_dependency_generation(kwargs.get("task_id", "")),
            producer_trace=producer_trace,
        )
    except Exception:  # noqa: BLE001 - a receipt is never fatal
        return


def _record_media_audio_extraction(**kwargs) -> None:
    media_input_authority.record_audio_extraction(**kwargs)


def build_media_downloader(
    sandbox: TaskArtifactSandbox,
    *,
    yt_dlp_path: Path | None = None,
    strict: bool = False,
    source_proof_consumer: object | None = None,
    access_owner: object | None = None,
):
    """Build the frozen local downloader for a private task sandbox."""
    yt_dlp = yt_dlp_path or Path(
        os.environ.get("NAVIA_MEDIA_YT_DLP_PATH", default_db_path().parent / "tools/yt-dlp")
    )
    ffmpeg = Path(os.environ.get("NAVIA_MEDIA_FFMPEG_PATH", "/usr/bin/ffmpeg"))
    if yt_dlp.is_file() and ffmpeg.is_file():
        try:
            return YtDlpMediaDownloader(
                sandbox,
                yt_dlp=yt_dlp,
                yt_dlp_sha256=V3_YT_DLP_SHA256,
                ffmpeg=ffmpeg,
                ffmpeg_sha256=V3_FFMPEG_SHA256,
                media_cache=media_download_cache,
                consumption_recorder=_record_media_source_consumption,
                audio_extraction_recorder=_record_media_audio_extraction,
                audio_timing_profile="bounded-audio-10ms/v3",
                acquisition_context_provider=media_acquisition_coordinator.acquisition_context,
                # P2: the credential material is resolved from an EXPLICIT,
                # task-bound authority context inside the downloader.
                access_owner=media_credential_access_owner if access_owner is None else access_owner,
                # P1/P2: the private local handoff owner and the at-most-once
                # auxiliary source-proof consumer.
                handoff_owner=media_processing_handoff_owner,
                source_proof_consumer=source_proof_consumer,
                # The OWNED private root of the PRIVATE producer facts.  It is
                # the same root as the source consumption receipts.
                source_producer_root=default_media_task_root() / "product-evidence",
                # The READ-ONLY owner binding of the STABLE producer tuple:
                # the acquisition owner's own task, acquisition record and
                # source identity.  It never resolves a credential and it
                # never depends on a published source document, so it stays
                # available at exactly the failure that has to be explained.
                source_producer_identity_resolver=lambda task_id: (
                    media_acquisition_coordinator.get(task_id)
                ),
                # The REAL durable ASR consumption of a task: a proof
                # without its consumption is never reused as a complete
                # proof.
                consumption_present=(
                    lambda task_id: media_transcript_service.private_audio_consumption(task_id)
                    is not None
                ),
            )
        except (OSError, MediaAcquisitionError):
            if strict:
                raise
            return None
    if strict:
        raise MediaAcquisitionError("V3_MEDIA_RUNTIME_OFFLINE", "Frozen media tools are unavailable.", status=503)
    return None


def resolve_managed_yt_dlp(snapshot: Any = None) -> Path | None:
    """Resolve yt-dlp for ONE task snapshot.

    The snapshot is the ONLY dependency owner for a task. When a task holds a
    lease, a newly published generation must not swap the binary underneath it.
    """
    if snapshot is not None:
        candidate = snapshot.yt_dlp.get("path")
        return Path(candidate) if isinstance(candidate, str) else None
    override = os.environ.get("NAVIA_MEDIA_YT_DLP_PATH")
    if override:
        return Path(override)
    return default_db_path().parent / "tools/yt-dlp"


def build_media_acquirers(snapshot: Any = None) -> dict[str, Any]:
    """Build only audited local adapters; missing tools preserve the capture fallback.

    `snapshot` is the task's verified dependency snapshot. It is read once by
    `execute_media_acquisition` and threaded through unchanged.
    """
    return {
        "bilibili": BilibiliMediaAcquirer(
            downloader=build_media_downloader(
                media_acquisition_coordinator.sandbox,
                yt_dlp_path=resolve_managed_yt_dlp(snapshot),
                strict=snapshot is not None,
            )
        )
    }


def create_sensevoice_provider(snapshot: Any = None):
    """Resolve the SenseVoice provider from the task snapshot when one exists.

    SenseVoice stays DELEGATED to `asr_model_manager`: this never installs it
    and never copies its state, it only reads the effective model.
    """
    model_root = None
    if snapshot is not None:
        model_root = asr_model_manager.model_path(V3_BASELINE_ASR_MODEL_ID)
    else:
        model_root = asr_model_manager.model_path(V3_BASELINE_ASR_MODEL_ID)
    if model_root is None:
        raise AsrProviderError("V3_MEDIA_TRANSCRIPT_MODEL_MISMATCH", "Frozen SenseVoice model is not installed and verified.")
    return FunAsrLlamaCppProviderAdapter(
        model_root,
        default_media_asr_task_root(),
        model_id=V3_BASELINE_ASR_MODEL_ID,
        device_settings=asr_model_manager,
    )


media_audio_stager = TaskAudioStager(
    media_acquisition_coordinator.sandbox, default_media_asr_task_root(), default_db_path()
)
# P1: the visual sandbox and its OWN stager.  The auxiliary source proof
# stages the verified visual input from THIS sandbox and uses the original
# ASR task root and receipt DB.
media_visual_sandbox = TaskArtifactSandbox(default_media_task_root() / "visual-products")
media_visual_audio_stager = TaskAudioStager(
    media_visual_sandbox, default_media_asr_task_root(), default_db_path()
)
media_transcript_service = SenseVoiceTranscriptService(
    media_audio_stager,
    create_sensevoice_provider,
    media_acquisition_coordinator.complete,
    media_acquisition_coordinator.cancel,
    # WP-B: on the explicit local route the ASR stage is ONE OF TWO consumers of
    # the shared input, so it submits a terminal receipt and never cleans it.
    deferred_routes=frozenset({"explicit_local_media_asr"}),
    barrier_terminal=lambda task_id: media_local_import_orchestrator.transcript_terminal(task_id),
    proof_stager=media_visual_audio_stager,
)


def _credentialed_stop_owner(task_id: str, reference: Any) -> Any:
    """The ACTUAL stop owner of the CREDENTIALED primary of ONE task.

    The owner task, source and acquisition identity are verified against the
    coordinator's OWN task record.  A mismatch REFUSES: the credentialed
    primary never silently falls back to a new Event, and the legacy direct
    service calls and the explicit local-import route keep their original
    default behaviour.
    """

    task = media_acquisition_coordinator.get(task_id)
    if (
        task.get("sourceIdentity") != reference.source_identity
        or str(task.get("acquisitionRecordId") or "") != reference.acquisition_record_id
    ):
        raise AsrProviderError(
            "V3_MEDIA_TRANSCRIPT_SOURCE_MISMATCH",
            "The credentialed transcript input does not belong to this acquisition.",
        )
    return media_processing_handoff_owner

# P1: the ONE injected, private source-proof consumer.  It performs at most
# one same-acquisition auxiliary native ASR consumption and publishes no
# auxiliary text.
media_source_proof_consumer = SourceProofConsumer(
    transcript_service=media_transcript_service,
    handoff_owner=media_processing_handoff_owner,
)
media_transcript_projection_service = MediaTranscriptProjectionService(
    media_acquisition_coordinator,
    media_transcript_service,
    media_outline_task_store,
)
media_vision_consent_store = VisionConsentStore(default_db_path())
media_product_materializer = MediaProductMaterializer(
    media_outline_task_store,
    media_transcript_projection_service,
    default_media_task_root() / "product-evidence",
    lease_store=media_credential_resolver,
    # P2: the materializer selects ONE credential authority and hands the
    # downloader an authority CONTEXT.  It never holds a credential list.
    access_owner=media_credential_access_owner,
    visual_sandbox=media_visual_sandbox,
    # WP-A: there is NO second global dependency owner. The visual downloader is
    # resolved from the same per-task snapshot the acquisition and transcript
    # paths use, so a new generation cannot hot-swap a running task.
    visual_downloader_resolver=lambda snapshot: build_media_downloader(
        media_visual_sandbox,
        yt_dlp_path=resolve_managed_yt_dlp(snapshot),
        source_proof_consumer=media_source_proof_consumer,
    ),
    snapshot_resolver=lambda task_id: media_dependency_manager.leased_snapshot(task_id),
    vision_consent=media_vision_consent_store,
    vision_providers=vision_provider_store,
    vision_adapters=vision_provider_adapter,
    # R6: the local processing owner whose stop is latched before any
    # task lock is taken.
    handoff_owner=media_processing_handoff_owner,
    # GC-B6AE-C (R02): the PROVED audio to movie offset of the acquisition.
    # A task without a proved mapping keeps the legacy times unchanged.
    audio_origin_resolver=lambda task_id: media_input_authority.audio_origin_milliseconds(task_id),
    audio_interval_validator=lambda task_id, segments: media_input_authority.validate_audio_intervals(task_id, segments),
)
# WP-B C4: ONE Runtime-owned orchestrator drives T1..T4 for the explicit local
# route. It reuses the SAME per-task dependency snapshot as acquisition,
# transcript and visual, and the SAME coordinator, sandbox and stager — there is
# no second source authority and no second media owner anywhere below.
def _local_import_preparer(task_id: str, source_identity: str, media: Path) -> LocalMediaPreparer:
    """Prepare from the SAME per-task snapshot every other route uses.

    There is no second tool source: the ffmpeg/ffprobe entries come from the
    leased snapshot, and an unleased task yields no entry at all, so the
    preparer fails closed instead of resolving a tool from anywhere else.
    """
    import_id = media.parent.name
    base = default_media_task_root() / "local-imports" / import_id
    leased = media_dependency_manager.leased_snapshot(task_id)
    snapshot: dict[str, Any] = {
        "generation": getattr(leased, "generation", ""),
        "ffmpeg": dict(leased.ffmpeg) if leased is not None else {},
        "ffprobe": dict(leased.ffprobe) if leased is not None else {},
    }
    return LocalMediaPreparer(
        task_id=task_id,
        source_identity=source_identity,
        snapshot=snapshot,
        input_root=base / "input",
        audio_root=base / "audio",
        visual_root=base / "visual",
    )


media_local_import_orchestrator = LocalImportOrchestrator(
    store=local_media_import_store,
    manager=local_media_import_manager,
    coordinator=media_acquisition_coordinator,
    stager=media_audio_stager,
    sandbox=media_acquisition_coordinator.sandbox,
    media_root=Path(local_media_import_manager._media_root),
    preparer_factory=_local_import_preparer,
    snapshot_resolver=media_dependency_manager.leased_snapshot,
    transcript_service=media_transcript_service,
    materializer=media_product_materializer,
    # AC1: the startup repair for a durable imported product whose visual
    # terminal receipt never became durable.
    product_reconciler=media_product_materializer.reconcile_visual_terminal,
)
# C4/C7: the real materializer reads the imported receipt and reports its own
# terminal state, so the barrier — and only the barrier — owns the release.
media_product_materializer._imported_visual_receipt_resolver = (
    media_local_import_orchestrator.imported_visual_receipt
)
# The frozen public `media` projection is assembled from the DURABLE barrier
# record, so `ready` can only ever show a preparation that survived a restart.
local_media_import_manager._prepared_resolver = media_local_import_orchestrator.prepared_media
media_product_materializer._visual_terminal = media_local_import_orchestrator.visual_terminal


def _local_import_frame_root(task_id: str) -> Path | None:
    """The owned root the local preparer rendered this task's frames into."""
    import_id = media_local_import_orchestrator.import_id_for_task(task_id)
    if import_id is None:
        return None
    return default_media_task_root() / "local-imports" / import_id / "visual"


media_product_materializer._imported_frame_root = _local_import_frame_root

_local_import_orchestration: dict[str, Future] = {}


def schedule_local_import_orchestration(import_id: str) -> None:
    """Start the frozen handoff for one durable EOF, off the request thread.

    The future is OWNED: whatever happens inside it, the import settles into a
    frozen terminal state, so the UI's polling always converges instead of
    waiting for a state that will never arrive.
    """
    with _local_import_orchestration_lock:
        existing = _local_import_orchestration.get(import_id)
        if existing is not None and not existing.done():
            return
        future = _local_import_executor.submit(media_local_import_orchestrator.run, import_id)
        _local_import_orchestration[import_id] = future
        future.add_done_callback(_settle_local_import_orchestration)


def _settle_local_import_orchestration(future) -> None:
    """Map a failed orchestration onto a frozen terminal failure.

    ffprobe/ffmpeg, bind, stage and materializer errors all become one of the
    frozen codes, the record is persisted with it, the active resources are
    closed and the task's import slot is released.
    """
    try:
        future.result()
    except Exception as error:  # noqa: BLE001 - the failure must be persisted
        code = getattr(error, "code", "")
        if not isinstance(code, str) or not code.startswith("V3_MEDIA_IMPORT_"):
            code = "V3_MEDIA_IMPORT_WRITE_FAILED"
        logging.getLogger(__name__).warning(
            "local import orchestration failed: code=%s", code
        )
        try:
            media_local_import_orchestrator.settle_failure(code)
        except Exception:  # noqa: BLE001
            logging.getLogger(__name__).exception(
                "local import failure settlement failed"
            )


def wait_for_local_import_orchestration(import_id: str, timeout: float = 600.0):
    """Block until one import's handoff finished; used by tests and shutdown."""
    future = _local_import_orchestration.get(import_id)
    if future is None:
        return None
    return future.result(timeout=timeout)


_local_import_executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="local-import")
_local_import_orchestration_lock = threading.Lock()


async def _reconcile_local_imports_on_startup() -> None:
    """FC3: TWO recoveries, chosen by whether a barrier is open.

    * an import whose BARRIER is open is reconciled by the ORCHESTRATOR: its
      shared input still belongs to the two-consumer barrier, and only the
      barrier knows what may be released;
    * an import with NO barrier is an interrupted upload. The MANAGER turns it
      into a persisted terminal failure, so GET keeps answering with the truth.

    Nothing is restored from a previous process: no upload token, no writer, no
    worker, no handle. Only facts a predecessor committed may be acted on.
    """
    logger = logging.getLogger(__name__)
    try:
        open_barriers = {
            entry["importId"] for entry in media_local_import_orchestrator.barriers.list_open()
        }
        interrupted = local_media_import_manager.reconcile_after_restart(skip=open_barriers)
        for import_id in interrupted:
            logger.warning("local import interrupted before its barrier existed: %s", import_id)
        for entry in media_local_import_orchestrator.reconcile():
            logger.warning("local import reconciled on startup: %s", entry)
    except Exception:  # noqa: BLE001 - startup must never crash the Runtime
        logger.exception("local import startup reconciliation failed")


app.router.on_startup.append(_reconcile_local_imports_on_startup)


media_ask_service = MediaAskService(
    media_outline_task_store,
    default_media_task_root() / "product-evidence",
)


def _composed_grounded_provider(
    *, selected_llm: Any, vision_provider: Any
) -> MiniMaxGroundedSynthesisProvider:
    """The ONE composition of the grounded provider of the CURRENT selection.

    The SELECTION is decided by the caller: this function only turns the
    two resolved snapshots into the adapter of that selection.
    """

    if selected_llm and selected_llm.get("type") == "deepseek":
        test_status = selected_llm.get("testStatus") or {}
        capabilities = test_status.get("capabilities") or {}
        if selected_llm.get("defaultModel") not in DEEPSEEK_STRICT_MODELS or selected_llm.get("baseUrl") != "https://api.deepseek.com":
            raise MediaTaskStoreError(
                "V352_SYNTHESIS_PROVIDER_UNSUPPORTED",
                "请选用支持严格结构测试的 DeepSeek 官方模型。",
                status=409,
            )
        if test_status.get("status") != "ok" or capabilities.get("structuredOutput") != "deepseek_beta_strict_tool_v1":
            raise MediaTaskStoreError(
                "V352_SYNTHESIS_PROVIDER_NOT_VERIFIED",
                "请先在设置中完成 DeepSeek 严格结构能力测试。",
                status=409,
            )
        return DeepSeekStrictGroundedSynthesisProvider({
            "id": selected_llm["id"],
            "model": selected_llm["defaultModel"],
            "baseUrl": selected_llm["baseUrl"],
            **({"apiKey": selected_llm["apiKey"]} if "apiKey" in selected_llm else {}),
        })
    if not vision_provider:
        raise MediaTaskStoreError("V352_SYNTHESIS_PROVIDER_MISSING", "请先在设置中配置并验证 MiniMax 画面理解模型。", status=409)
    if vision_provider.get("adapterKind") != MINIMAX_ADAPTER_KIND:
        raise MediaTaskStoreError("V352_SYNTHESIS_PROVIDER_UNSUPPORTED", "当前模型不支持结构化视频理解。", status=409)
    if (vision_provider.get("testStatus") or {}).get("status") != "ok":
        raise MediaTaskStoreError("V352_SYNTHESIS_PROVIDER_NOT_VERIFIED", "请先完成模型能力测试。", status=409)
    return MiniMaxGroundedSynthesisProvider(vision_provider)


def create_grounded_media_synthesis_provider() -> MiniMaxGroundedSynthesisProvider:
    """The synthesis provider of the CURRENT selection.

    The SELECTION is unchanged: the same provider is chosen by the same
    settings.  The credential is resolved by the owner as a COHERENT
    snapshot when the row carries a verified generation, and the owner's
    own read of the SAME row is used otherwise, so a valid existing
    provider never stops working.
    """

    pinned = reading_routes.resolve("synthesis")
    if pinned is not None:
        return pinned
    configured_chat = settings_store.get_settings().get("chatProvider") or {}
    selected_llm_id = configured_chat.get("llmProviderId")
    selected_llm = None
    if isinstance(selected_llm_id, str) and selected_llm_id:
        state = settings_store.provider_credential_state(selected_llm_id)
        if state == "verified":
            # The COHERENT snapshot of the owner: the metadata and the key
            # come from the SAME owned row and the key is resolved from
            # its OWN generation reference.
            selected_llm = settings_store.provider_credential_snapshot(selected_llm_id)
        elif state == "legacy":
            # A LEGACY row keeps the behaviour of its own purpose: the
            # owner reads the SAME row and the selection is unchanged.
            selected_llm = settings_store.get_provider(selected_llm_id, include_secret=True)
        # A DRIFT never falls back: the configuration is not the one that
        # the generation names.
    provider_id = vision_provider_store.selected_provider_id()
    provider = None
    if provider_id:
        state = vision_provider_store.provider_credential_state(provider_id)
        if state == "verified":
            provider = vision_provider_store.credential_snapshot(provider_id)
        elif state == "legacy":
            provider = vision_provider_store.get(provider_id, include_secret=True)
    return _composed_grounded_provider(selected_llm=selected_llm, vision_provider=provider)


def create_ask_grounded_media_synthesis_provider() -> MiniMaxGroundedSynthesisProvider:
    """The Ask provider of the CURRENT selection.

    The PURPOSE and the SELECTION of the Ask are UNCHANGED: the Ask keeps
    the exact provider resolution it had before the credential
    generations were introduced.
    """

    pinned = reading_routes.resolve("ask")
    if pinned is not None:
        return pinned
    configured_chat = settings_store.get_settings().get("chatProvider") or {}
    selected_llm_id = configured_chat.get("llmProviderId")
    selected_llm = (
        settings_store.get_provider(selected_llm_id, include_secret=True)
        if isinstance(selected_llm_id, str) and selected_llm_id
        else None
    )
    provider_id = vision_provider_store.selected_provider_id()
    provider = (
        vision_provider_store.get(provider_id, include_secret=True) if provider_id else None
    )
    return _composed_grounded_provider(selected_llm=selected_llm, vision_provider=provider)


# GC-B5R: the ONE input authority of the media chain, composed HERE in the
# composition root from the REAL owners: the task store's source authority,
# the local-import store's durable binding, the acquisition coordinator's live
# task and the dependency manager's verified snapshot.
def _current_media_dependency_generation(task_id: str) -> str | None:
    """The CURRENT verified dependency generation of a task.

    The dependency manager is the ONLY owner of a verified snapshot. A task
    that holds a lease keeps it; a task that does not (a Runtime restart) gets
    a NEWLY VERIFIED snapshot, exactly like the local-import path does. When no
    current generation can be verified the answer is None and the authority
    refuses the local route before any Provider is asked.
    """
    snapshot = media_dependency_manager.leased_snapshot(task_id)
    if snapshot is None:
        snapshot = media_dependency_manager.acquire_snapshot(task_id)
    generation = getattr(snapshot, "generation", None)
    return generation if isinstance(generation, str) and generation else None


media_input_authority = MediaInputAuthority(
    task_store=media_outline_task_store,
    local_import_store=local_media_import_store,
    coordinator=media_acquisition_coordinator,
    generation_resolver=_current_media_dependency_generation,
    private_root=default_media_task_root() / "product-evidence",
    transcript_audio_resolver=media_transcript_service.private_audio_consumption,
)

# GC-B6AE: the display representation owner. It publishes a SEPARATE
# immutable generation that is bound to the unchanged V2.1 semantic bytes.
media_display_storage = DisplayStorageAccountant(default_media_task_root())
def current_synthesis_recipient() -> dict[str, Any] | None:
    """Preview only verified recipient metadata, never resolve a credential here."""
    try:
        pinned = reading_routes.resolve("synthesis", metadata=True)
    except MediaTaskStoreError:
        return None
    if pinned is not None:
        return pinned
    selected = (settings_store.get_settings().get("chatProvider") or {}).get("llmProviderId")
    llm = settings_store.verified_configuration(selected) if selected else None
    if selected and llm is None:
        # Legacy MiniMax chat is not the synthesis recipient. Only the
        # independently verified vision configuration can authorize it.
        if not settings_store.is_legacy_minimax_chat(selected):
            return None
    vision_id = vision_provider_store.selected_provider_id()
    vision = vision_provider_store.verified_configuration(vision_id) if vision_id else None
    try:
        return recipient_snapshot(_composed_grounded_provider(selected_llm=llm, vision_provider=vision))
    except MediaTaskStoreError:
        return None


media_comprehension_service = MediaComprehensionService(
    media_outline_task_store,
    default_media_task_root() / "product-evidence",
    synthesis_provider_factory=create_grounded_media_synthesis_provider,
    synthesis_recipient_factory=current_synthesis_recipient,
    input_authority=media_input_authority,
    storage_accountant=media_display_storage,
)
automatic_reading = AutomaticReading(default_db_path().parent / "reading", media_comprehension_service,
                                     on_published=media_ask_service.invalidate)
reading_routes = ReadingRoutes(default_db_path().parent / "reading", automatic_reading.extension_origin,
                               settings_store, vision_provider_store, _composed_grounded_provider)
media_display_service = DisplayRepresentationService(
    store=media_outline_task_store,
    accountant=media_display_storage,
    private_root=default_media_task_root() / "product-evidence",
    cache=media_download_cache,
    input_authority=media_input_authority,
    comprehension=media_comprehension_service,
    dependency_generation_resolver=_current_media_dependency_generation,
    dependency_generation_guard=media_dependency_manager.guard_task_snapshot,
)


async def _recover_display_operations_on_startup() -> None:
    """GC-B6AE-C (F1): the startup recovery of the display operations.

    The recovery is CLEANUP ONLY: an operation that was interrupted is
    aborted, its staged bytes are removed and its capacity is settled.  It
    never decodes again, never restores a consumed operation slot and never
    publishes a generation.
    """

    logger = logging.getLogger(__name__)
    try:
        media_comprehension_service.recover_semantic_publications()
    except Exception:  # noqa: BLE001 - retain intents and capacity on uncertainty
        logger.exception("semantic publication startup recovery failed")
    try:
        for entry in media_display_service.recover():
            logger.warning("display operation recovered on startup: %s", entry)
    except Exception:  # noqa: BLE001 - startup must never crash the Runtime
        logger.exception("display operation startup recovery failed")
    try:
        # GC-C3: the CLEANUP ONLY recovery of the concept operations.  It
        # never sends, never creates a grant or a slot and it never
        # publishes a pending graph.
        for entry in media_concept_graph_service.recover():
            logger.warning("concept operation recovered on startup: %s", entry)
    except Exception:  # noqa: BLE001 - startup must never crash the Runtime
        logger.exception("concept operation startup recovery failed")
    try:
        # The REVOKED published rows of the store are swept at this
        # EXISTING startup point: a task whose revoked bytes are still
        # owned is reconciled even when no operation is pending.
        for task_id in media_outline_task_store.revoked_concept_tasks():
            for entry in media_concept_graph_service.cleanup_revoked_task(task_id):
                logger.warning("revoked concept bytes reconciled on startup: %s", entry)
    except Exception:  # noqa: BLE001 - startup must never crash the Runtime
        logger.exception("revoked concept startup reconciliation failed")
    try:
        # The OWNED credential cleanups that are still pending are retried
        # at this EXISTING startup point: an interrupted retirement never
        # enumerates the credential store.
        for entry in settings_store.retry_pending_credential_cleanup():
            logger.warning("pending provider credential cleanup completed: %s", entry)
        for entry in vision_provider_store.retry_pending_credential_cleanup():
            logger.warning("pending vision credential cleanup completed: %s", entry)
    except Exception:  # noqa: BLE001 - startup must never crash the Runtime
        logger.exception("provider credential cleanup retry failed")


app.router.on_startup.append(_recover_display_operations_on_startup)
media_ask_service.set_comprehension(media_comprehension_service)
media_ask_service.set_grounded_provider_factory(create_ask_grounded_media_synthesis_provider)
media_export_service = MediaExportService(
    media_outline_task_store,
    media_ask_service,
    default_media_task_root() / "product-exports",
    comprehension=media_comprehension_service,
)
runtime_projection = {"state": "waiting_user"}


@app.middleware("http")
async def origin_allowlist(request: Request, call_next):
    origin = request.headers.get("origin")
    privileged_media_path = (
        request.url.path.startswith("/v1/media/credential-")
        or request.url.path in ("/v1/media/automatic-reading", "/v1/media/reading-routes")
        or request.url.path.startswith("/v1/media/capture-grants")
        or request.url.path.startswith("/v1/media/portal-settings")
        or request.url.path.startswith("/v1/media/cache")
        or request.url.path.startswith("/v1/media/dependencies")
        or request.url.path.startswith("/v1/media/dependency-installations")
        or request.url.path.startswith("/v1/media/local-imports")
    )
    privileged_companion_path = request.url.path.startswith("/v1/companion/")
    privileged_vision_path = request.url.path.startswith("/v1/vision/")
    # GC-C3: the concept graph surface is a PRIVILEGED extension surface:
    # it exposes the derived evidence of a task, so it needs the EXACT
    # extension origin like the other privileged media surfaces.
    privileged_concept_path = request.url.path.startswith("/v2/media/tasks/") and "/concept-" in request.url.path
    allowed_origin = media_credential_authenticator.is_exact_origin(origin) if privileged_media_path or privileged_companion_path or privileged_vision_path or privileged_concept_path else is_allowed_origin(origin)
    local_import_path = request.url.path.startswith("/v1/media/local-imports")
    if origin and not allowed_origin:
        if local_import_path:
            return JSONResponse(
                status_code=403,
                content=LocalMediaImportError(
                    "ORIGIN_MISMATCH", "Origin is not allowed for local imports."
                ).to_envelope(request.headers.get("x-request-id")),
            )
        if privileged_media_path:
            return media_credential_error_response(
                MediaCredentialFailure("V3_MEDIA_RUNTIME_ORIGIN_MISMATCH", 403)
            )
        if privileged_companion_path or privileged_vision_path:
            return companion_error_response(
                CompanionFailure("V3_COMPANION_ORIGIN_MISMATCH", 403), origin
            )
        if privileged_concept_path:
            return companion_error_response(
                CompanionFailure("V3_COMPANION_ORIGIN_MISMATCH", 403), origin
            )
        return JSONResponse(
            status_code=403,
            content=failure(
                ErrorCode.RUNTIME_NOT_READY,
                "Origin is not allowed by Navia Runtime.",
                request_id=request.headers.get("x-request-id"),
                recoverable=True,
                details={"origin": origin},
            ),
        )
    # WP-B: the local-import surface owns its OWN preflight, because the
    # frozen contract allows a different method and header set than the global
    # one. Every other OPTIONS keeps the global 204 short-circuit.
    if request.method == "OPTIONS" and not local_import_path:
        response = Response(status_code=204)
    else:
        knowledge_path = request.url.path.startswith("/v1/knowledge/")
        protected = request.url.path.startswith("/v1/knowledge/permissions") or (
            knowledge_path and permission_service.enabled()
            and request.url.path not in {"/v1/knowledge/status", "/v1/knowledge/workspaces"}
        )
        if protected:
            try:
                permission_service.authenticate(request.headers.get("authorization"), origin)
            except PermissionFailure as error:
                return permission_error_response(request, error)
        response = await call_next(request)
    if allowed_origin and origin and not local_import_path:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Methods"] = "GET,POST,PATCH,DELETE,OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type,X-Request-Id,Authorization,Idempotency-Key"
        response.headers["Access-Control-Max-Age"] = "600"
        response.headers["Vary"] = "Origin"
    elif local_import_path and origin and allowed_origin:
        # The local-import surface answers with its OWN frozen CORS shape, and
        # the exact allow-origin is mandatory for the browser to reach it.
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Vary"] = "Origin"
    if privileged_vision_path:
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(PermissionFailure)
async def permission_exception_handler(request: Request, error: PermissionFailure):
    return permission_error_response(request, error)


def vision_error_response(error: VisionProviderError, request: Request) -> JSONResponse:
    return JSONResponse(
        status_code=error.status,
        content={
            "ok": False,
            "data": None,
            "error": {"code": error.code, "message": str(error)},
            "requestId": request.headers.get("x-request-id"),
        },
    )


def authenticate_vision_request(request: Request) -> JSONResponse | None:
    try:
        companion_session_broker.authenticate(request.headers.get("authorization"), request.headers.get("origin"))
    except CompanionFailure as error:
        return companion_error_response(error, request.headers.get("origin"))
    return None


@app.exception_handler(DataServiceClientError)
async def data_service_client_exception_handler(request: Request, error: DataServiceClientError):
    return JSONResponse(
        status_code=error.status_code if error.status_code and error.status_code >= 400 else 503,
        content=failure(
            ErrorCode.RUNTIME_NOT_READY,
            "The configured data_service operation could not be completed.",
            request_id=request.headers.get("x-request-id"),
            details={"reason": error.code},
        ),
    )


@app.exception_handler(KnowledgeAdapterError)
async def knowledge_adapter_exception_handler(request: Request, error: KnowledgeAdapterError):
    return JSONResponse(
        status_code=error.status_code,
        content=failure(
            ErrorCode.RUNTIME_NOT_READY,
            str(error),
            request_id=request.headers.get("x-request-id"),
            details={"reason": error.code},
        ),
    )


@app.exception_handler(KnowledgeV3Error)
async def knowledge_v3_exception_handler(request: Request, error: KnowledgeV3Error):
    return JSONResponse(
        status_code=error.status,
        content={"ok": False, "data": None, "error": {"code": error.code, "message": str(error)},
                 "requestId": request.headers.get("x-request-id")},
    )


def permission_error_response(request: Request, error: PermissionFailure):
    return JSONResponse(status_code=error.status, content=failure(
        error.code, "Local file access could not be completed.",
        request_id=request.headers.get("x-request-id"), details={"reason": error.reason},
    ))


def media_credential_error_response(error: MediaCredentialFailure):
    response = JSONResponse(
        status_code=error.status,
        content={
            "ok": False,
            "error": {
                "code": error.code,
                "message": "Media credential request was rejected.",
            },
        },
    )
    response.headers["Cache-Control"] = "no-store"
    return response


def media_acquisition_error_response(error: MediaAcquisitionError, request: Request):
    response = JSONResponse(
        status_code=error.status,
        content={
            "ok": False,
            "data": None,
            "error": {
                "code": error.code,
                "message": str(error),
                "recoverable": error.status < 500,
            },
            "request_id": request.headers.get("x-request-id"),
        },
    )
    response.headers["Cache-Control"] = "no-store"
    return response


def media_outline_error_response(error: MediaTaskStoreError, request: Request):
    response = JSONResponse(
        status_code=error.status,
        content={
            "ok": False,
            "data": None,
            "error": {"code": error.code, "message": str(error), "recoverable": error.status < 500},
            "request_id": request.headers.get("x-request-id"),
        },
    )
    response.headers["Cache-Control"] = "no-store"
    return response


def media_transcript_error_response(error: AsrProviderError, request: Request):
    status = 404 if error.code == "V3_MEDIA_TRANSCRIPT_TASK_INVALID" else 409
    response = JSONResponse(
        status_code=status,
        content={
            "ok": False,
            "data": None,
            "error": {
                "code": error.code if error.code.startswith("V3_MEDIA_TRANSCRIPT_") else "V3_MEDIA_TRANSCRIPT_PROCESS_FAILED",
                "message": "Local media transcription request could not be completed.",
                "recoverable": True,
            },
            "request_id": request.headers.get("x-request-id"),
        },
    )
    response.headers["Cache-Control"] = "no-store"
    return response


def media_capture_error_response(error: MediaCaptureFailure | CaptureSinkFailure):
    status = error.status if isinstance(error, MediaCaptureFailure) else 409
    response = JSONResponse(
        status_code=status,
        content={
            "ok": False,
            "data": None,
            "error": {"code": error.code, "message": "Media capture request was rejected."},
        },
    )
    response.headers["Cache-Control"] = "no-store"
    return response


def is_allowed_origin(origin: str | None) -> bool:
    if not origin:
        return True
    if origin in ALLOWED_ORIGINS:
        return True
    return origin.startswith("chrome-extension://")


def persist_and_publish(event: dict[str, Any]) -> dict[str, Any]:
    event_store.append(event)
    event_stream.publish(event)
    if event["type"] == AgentEventType.STATE_TRANSITION.value:
        runtime_projection["state"] = event["data"]["to"]
    return event


def sse(events: Iterable[dict[str, Any]]) -> Iterable[str]:
    for event in events:
        yield f"event: {event['type']}\n"
        yield f"data: {json.dumps(event, separators=(',', ':'))}\n\n"


@app.get("/v1/health")
def health(request: Request):
    return success(
        {
            "status": "ok",
            "version": __version__,
            "runtime": "local",
            "readingBuild": "UX007.1",
        },
        request_id=request.headers.get("x-request-id"),
    )


def companion_error_response(error: CompanionFailure, origin: str | None = None) -> JSONResponse:
    import hashlib
    expected = companion_session_broker.configured_origin() or ""
    details = {
        "observedOriginSha256": hashlib.sha256((origin or "").encode("utf-8")).hexdigest(),
        "expectedOriginSha256": hashlib.sha256(expected.encode("utf-8")).hexdigest(),
    } if error.code == "V3_COMPANION_ORIGIN_MISMATCH" else {}
    response = JSONResponse(
        status_code=error.status,
        content={
            "ok": False,
            "data": None,
            "error": {"code": error.code, "message": "Companion Runtime request was rejected.", "details": details},
        },
    )
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/v1/companion/status")
@app.post("/v1/companion/status")
def companion_status(request: Request):
    if not companion_session_broker.is_exact_origin(request.headers.get("origin")):
        return companion_error_response(CompanionFailure("V3_COMPANION_ORIGIN_MISMATCH", 403), request.headers.get("origin"))
    response = JSONResponse(content={"ok": True, "data": companion_session_broker.status(), "error": None})
    response.headers["Cache-Control"] = "no-store"
    return response


@app.post("/v1/companion/sessions", status_code=201)
def create_companion_session(request: Request):
    try:
        session = companion_session_broker.issue(request.headers.get("origin"))
        response = JSONResponse(status_code=201, content={"ok": True, "data": session, "error": None})
        response.headers["Cache-Control"] = "no-store"
        return response
    except CompanionFailure as error:
        return companion_error_response(error, request.headers.get("origin"))


@app.delete("/v1/companion/sessions/current")
def revoke_companion_session(request: Request):
    try:
        session = companion_session_broker.revoke(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        response = JSONResponse(content={"ok": True, "data": {"session": session}, "error": None})
        response.headers["Cache-Control"] = "no-store"
        return response
    except CompanionFailure as error:
        return companion_error_response(error)


def companion_shutdown_callback() -> None:
    os.kill(os.getpid(), signal.SIGTERM)


@app.post("/v1/companion/stop", status_code=202)
def stop_companion(request: Request):
    try:
        if os.environ.get("NAVIA_COMPANION_ALLOW_STOP") != "1":
            raise CompanionFailure("V3_COMPANION_STOP_REJECTED", 409)
        stop = companion_session_broker.begin_stop(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        from threading import Timer
        Timer(0.2, companion_shutdown_callback).start()
        response = JSONResponse(status_code=202, content={"ok": True, "data": stop, "error": None})
        response.headers["Cache-Control"] = "no-store"
        return response
    except CompanionFailure as error:
        return companion_error_response(error)


from navia_runtime.model_registry import ModelRegistry, CHAT_CATALOGS

model_registry = ModelRegistry()


@app.api_route("/v1/model-catalog", methods=["GET", "POST"])
def model_catalog(request: Request, source: str, credentialId: str = ""):
    denied = authenticate_vision_request(request)
    if denied is not None:
        return denied
    refresh = request.method == "POST"
    if refresh and (not automatic_reading.extension_origin or
                    request.headers.get("origin") != automatic_reading.extension_origin):
        return JSONResponse(status_code=403, content={"error": "origin_mismatch"})
    try:
        if source in ("minimax", "deepseek"):
            base = "https://api.minimax.io/v1" if source == "minimax" else "https://api.deepseek.com"
            config = settings_store.get_provider(credentialId, include_secret=False) if credentialId else None
            if config and config["type"] != source:
                config = None
            if config and (source, config["baseUrl"]) in CHAT_CATALOGS:
                base = config["baseUrl"]
            defaults = CHAT_CATALOGS[source, base]

            def credentials():
                return settings_store.get_provider(credentialId, include_secret=True)
        else:
            spec = next((s for s in vision_provider_store.catalog() if s["id"] == source), None)
            if not spec:
                return JSONResponse(status_code=400, content={"error": "unknown_provider"})
            base, defaults = spec["baseUrl"], spec["models"]
            config = vision_provider_store.get(source)

            def credentials():
                return vision_provider_store.get(source, include_secret=True)

        result = model_registry.read(source, base, defaults, config, credentials, refresh)
        return JSONResponse(content=success(result, request_id=request.headers.get("x-request-id")),
                            headers={"Cache-Control": "no-store"})
    except (VisionProviderError, ProviderSettingsError):
        return JSONResponse(status_code=409, content={"error": "configuration_unavailable"})


@app.get("/v1/vision/providers")
def list_vision_providers(request: Request):
    denied = authenticate_vision_request(request)
    if denied is not None:
        return denied
    try:
        return success(
            {
                "providers": vision_provider_store.list(),
                "catalog": vision_provider_store.catalog(),
                "selectedProviderId": vision_provider_store.selected_provider_id(),
            },
            request_id=request.headers.get("x-request-id"),
        )
    except VisionProviderError as error:
        return vision_error_response(error, request)


@app.put("/v1/vision/providers/{provider_id}")
async def upsert_vision_provider(provider_id: str, request: Request):
    denied = authenticate_vision_request(request)
    if denied is not None:
        return denied
    try:
        try:
            body = await request.json()
        except (json.JSONDecodeError, UnicodeDecodeError):
            raise VisionProviderError("VISION_PROVIDER_INVALID", "视觉 Provider 请求 JSON 无效。") from None
        if not isinstance(body, dict):
            raise VisionProviderError("VISION_PROVIDER_INVALID", "视觉 Provider 请求必须是对象。")
        provider = vision_provider_store.upsert(provider_id, body)
        return success({"provider": provider}, request_id=request.headers.get("x-request-id"))
    except VisionProviderError as error:
        return vision_error_response(error, request)


@app.post("/v1/vision/providers/{provider_id}/test")
def test_vision_provider(provider_id: str, request: Request):
    denied = authenticate_vision_request(request)
    if denied is not None:
        return denied
    try:
        provider = vision_provider_store.get(provider_id, include_secret=True)
        if provider is None:
            raise VisionProviderError("VISION_PROVIDER_MISSING", "视觉 Provider 不存在。", 404)
        result = vision_provider_adapter.test(provider)
        visible = vision_provider_store.update_test_status(provider_id, result)
        return success({"result": result, "provider": visible}, request_id=request.headers.get("x-request-id"))
    except VisionProviderError as error:
        return vision_error_response(error, request)


@app.patch("/v1/vision/providers/{provider_id}/select")
def select_vision_provider(provider_id: str, request: Request):
    denied = authenticate_vision_request(request)
    if denied is not None:
        return denied
    try:
        provider = vision_provider_store.select(provider_id)
        return success({"provider": provider, "selectedProviderId": provider_id}, request_id=request.headers.get("x-request-id"))
    except VisionProviderError as error:
        return vision_error_response(error, request)


@app.delete("/v1/vision/providers/{provider_id}")
def delete_vision_provider(provider_id: str, request: Request):
    denied = authenticate_vision_request(request)
    if denied is not None:
        return denied
    try:
        vision_provider_store.delete(provider_id)
        return success({"deleted": True, "providerId": provider_id}, request_id=request.headers.get("x-request-id"))
    except VisionProviderError as error:
        return vision_error_response(error, request)


def media_settings_error_response(error: MediaPortalSettingsError | MediaCacheError, request: Request) -> JSONResponse:
    response = JSONResponse(
        status_code=error.status,
        content={
            "ok": False, "data": None,
            "error": {"code": error.code, "message": str(error)},
            "requestId": request.headers.get("x-request-id"),
        },
    )
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/v1/media/portal-settings/bilibili")
def get_bilibili_portal_settings(request: Request):
    denied = authenticate_vision_request(request)
    if denied is not None:
        return denied
    response = JSONResponse(content=success({"settings": media_portal_settings_store.status()}))
    response.headers["Cache-Control"] = "no-store"
    return response


@app.put("/v1/media/portal-settings/bilibili")
async def save_bilibili_portal_settings(request: Request):
    denied = authenticate_vision_request(request)
    if denied is not None:
        return denied
    try:
        body = await request_json_or_empty(request)
        if set(body) != {"enabled", "cookieText"} or type(body.get("enabled")) is not bool or not isinstance(body.get("cookieText"), str):
            raise MediaPortalSettingsError("V3_MEDIA_COOKIE_INPUT_INVALID", "Cookie 设置字段无效。")
        settings = await run_in_threadpool(
            media_portal_settings_store.save, body["cookieText"], enabled=body["enabled"]
        )
        response = JSONResponse(content=success({"settings": settings}))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaPortalSettingsError as error:
        return media_settings_error_response(error, request)


@app.patch("/v1/media/portal-settings/bilibili")
async def toggle_bilibili_portal_settings(request: Request):
    denied = authenticate_vision_request(request)
    if denied is not None:
        return denied
    try:
        body = await request_json_or_empty(request)
        if set(body) != {"enabled"} or type(body.get("enabled")) is not bool:
            raise MediaPortalSettingsError("V3_MEDIA_COOKIE_INPUT_INVALID", "启用状态无效。")
        settings = media_portal_settings_store.set_enabled(body["enabled"])
        return success({"settings": settings}, request_id=request.headers.get("x-request-id"))
    except MediaPortalSettingsError as error:
        return media_settings_error_response(error, request)


@app.post("/v1/media/portal-settings/bilibili/test")
def test_bilibili_portal_settings(request: Request):
    denied = authenticate_vision_request(request)
    if denied is not None:
        return denied
    try:
        return success(
            {"settings": media_portal_settings_store.test()}, request_id=request.headers.get("x-request-id")
        )
    except MediaPortalSettingsError as error:
        return media_settings_error_response(error, request)


@app.delete("/v1/media/portal-settings/bilibili")
def delete_bilibili_portal_settings(request: Request):
    denied = authenticate_vision_request(request)
    if denied is not None:
        return denied
    try:
        settings = media_portal_settings_store.delete()
        cleared = media_download_cache.clear()
        return success({"settings": settings, "cache": cleared}, request_id=request.headers.get("x-request-id"))
    except (MediaPortalSettingsError, MediaCacheError) as error:
        return media_settings_error_response(error, request)


@app.get("/v1/media/cache")
def get_media_cache_status(request: Request):
    denied = authenticate_vision_request(request)
    if denied is not None:
        return denied
    return success({"cache": media_download_cache.status()}, request_id=request.headers.get("x-request-id"))


@app.patch("/v1/media/cache")
async def configure_media_cache(request: Request):
    denied = authenticate_vision_request(request)
    if denied is not None:
        return denied
    try:
        body = await request_json_or_empty(request)
        if set(body) != {"maximumBytes", "retentionHours"}:
            raise MediaCacheError("V3_MEDIA_CACHE_SETTINGS_INVALID", "缓存设置字段无效。")
        cache = media_download_cache.configure(body["maximumBytes"], body["retentionHours"])
        return success({"cache": cache}, request_id=request.headers.get("x-request-id"))
    except MediaCacheError as error:
        return media_settings_error_response(error, request)


@app.delete("/v1/media/cache")
def clear_media_cache(request: Request):
    denied = authenticate_vision_request(request)
    if denied is not None:
        return denied
    try:
        cleared = media_download_cache.clear()
        return success(
            {"cleared": cleared, "cache": media_download_cache.status()},
            request_id=request.headers.get("x-request-id"),
        )
    except MediaCacheError as error:
        return media_settings_error_response(error, request)


@app.post("/v1/media/credential-channels", status_code=201)
async def create_media_credential_channel(request: Request):
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"),
            request.headers.get("origin"),
        )
        raw = await request.body()
        if len(raw) > 4096:
            raise MediaCredentialFailure("V3_MEDIA_CHANNEL_INVALID", 400)
        try:
            body = json.loads(raw)
        except (json.JSONDecodeError, UnicodeDecodeError):
            raise MediaCredentialFailure("V3_MEDIA_CHANNEL_INVALID", 400) from None
        channel_token, channel = media_credential_channel_store.issue(
            body,
            request.headers["origin"],
        )
        response = JSONResponse(
            status_code=201,
            content={"ok": True, "data": {"channelToken": channel_token, "channel": channel}},
        )
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)


@app.post("/v1/media/credential-leases", status_code=201)
async def create_media_credential_lease(request: Request):
    try:
        authorization = request.headers.get("authorization", "")
        prefix = "Navia-Media-Channel "
        if not authorization.startswith(prefix) or len(authorization) <= len(prefix):
            raise MediaCredentialFailure("V3_MEDIA_CHANNEL_INVALID", 401)
        channel = media_credential_channel_store.consume(authorization.removeprefix(prefix))
        raw = await request.body()
        if len(raw) > MAX_ENVELOPE_BODY_BYTES:
            raise MediaCredentialFailure("V3_MEDIA_ENVELOPE_TOO_LARGE", 413)
        try:
            envelope = json.loads(raw)
        except (json.JSONDecodeError, UnicodeDecodeError):
            raise MediaCredentialFailure("V3_MEDIA_ENVELOPE_INVALID", 400) from None
        revocation_token, lease = media_credential_lease_store.issue(channel, envelope)
        response = JSONResponse(
            status_code=201,
            content={
                "ok": True,
                "data": {"lease": lease, "revocationToken": revocation_token},
            },
        )
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)


@app.delete("/v1/media/credential-leases/{lease_id}")
async def revoke_media_credential_lease(lease_id: str, request: Request):
    try:
        authorization = request.headers.get("authorization", "")
        prefix = "Navia-Media-Revoke "
        if not authorization.startswith(prefix) or len(authorization) <= len(prefix):
            raise MediaCredentialFailure("V3_MEDIA_LEASE_REVOKED", 403)
        lease = media_credential_lease_store.revoke(
            lease_id,
            authorization.removeprefix(prefix),
        )
        response = JSONResponse(status_code=200, content={"ok": True, "data": {"lease": lease}})
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)


CAPTURE_GRANT_REQUEST_FIELDS = {
    "taskId", "adapterId", "pageIdentitySha256", "tabId", "tabIdSha256", "surface",
}


@app.post("/v1/media/capture-grants", status_code=201)
async def create_media_capture_grant(request: Request):
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        raw = await request.body()
        if len(raw) > 4096:
            raise MediaCaptureFailure("V3_MEDIA_CAPTURE_BINDING_INVALID", 413)
        try:
            body = json.loads(raw)
        except (json.JSONDecodeError, UnicodeDecodeError):
            raise MediaCaptureFailure("V3_MEDIA_CAPTURE_BINDING_INVALID", 400) from None
        if not isinstance(body, dict) or set(body) != CAPTURE_GRANT_REQUEST_FIELDS:
            raise MediaCaptureFailure("V3_MEDIA_CAPTURE_BINDING_INVALID", 400)
        eligibility = media_acquisition_coordinator.capture_eligibility(body["taskId"])
        if not eligibility["captureFallbackEligible"]:
            raise MediaCaptureFailure("V3_MEDIA_CAPTURE_NOT_ELIGIBLE", 409)
        ticket, grant = media_capture_grant_service.issue(body)
        media_acquisition_coordinator.bind_capture_grant(body["taskId"], grant["grantId"])
        response = JSONResponse(status_code=201, content={"ok": True, "data": {"grant": grant, "ticket": ticket}})
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)
    except MediaCaptureFailure as error:
        return media_capture_error_response(error)
    except MediaAcquisitionError as error:
        return media_capture_error_response(MediaCaptureFailure(error.code, error.status))


@app.get("/v1/media/capture-grants/{grant_id}")
def get_media_capture_grant(grant_id: str):
    grant = media_capture_grant_service.public_record(grant_id)
    if grant is None:
        return media_capture_error_response(MediaCaptureFailure("V3_MEDIA_CAPTURE_GRANT_INVALID", 404))
    response = JSONResponse(content={"ok": True, "data": {"grant": grant}})
    response.headers["Cache-Control"] = "no-store"
    return response


@app.delete("/v1/media/capture-grants/{grant_id}")
def revoke_media_capture_grant(grant_id: str):
    try:
        grant = media_capture_grant_service.revoke(grant_id)
        cleanup = runtime_capture_sink.abort()
        response = JSONResponse(content={"ok": True, "data": {"grant": grant, "cleanup": cleanup}})
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCaptureFailure as error:
        return media_capture_error_response(error)


CAPTURE_START_FIELDS = {
    "type", "ticket", "taskId", "adapterId", "pageIdentitySha256", "tabId", "tabIdSha256",
    "surface", "sourceIdentity", "acquisitionRecordId", "sampleRateHz", "channels", "sampleWidthBytes",
}


@app.websocket("/v1/media/capture-stream")
async def media_capture_stream(websocket: WebSocket):
    origin = websocket.headers.get("origin")
    if not media_credential_authenticator.is_exact_origin(origin):
        import hashlib
        expected_origin = media_credential_authenticator.configured_extension_origin() or ""
        logger.warning(
            "V3 capture websocket diagnostic code=V3_MEDIA_CAPTURE_ORIGIN_MISMATCH "
            "observedOriginSha256=%s expectedOriginSha256=%s",
            hashlib.sha256((origin or "").encode("utf-8")).hexdigest(),
            hashlib.sha256(expected_origin.encode("utf-8")).hexdigest(),
        )
        await websocket.close(code=4403, reason="V3_MEDIA_CAPTURE_ORIGIN_MISMATCH")
        return
    await websocket.accept()
    terminal = False
    # R4: cleanup ownership follows the CONNECTION. A handshake that never
    # reached `begin()` — a replayed ticket, a bad binding, an Origin-free
    # second socket — must not abort a capture owned by somebody else. The
    # sink is a process singleton, so an unconditional `finally` here let any
    # rejected connection tear down an unrelated in-flight capture.
    owns_capture = False
    try:
        start = await websocket.receive_json()
        if not isinstance(start, dict) or set(start) != CAPTURE_START_FIELDS or start.get("type") != "start":
            raise MediaCaptureFailure("V3_MEDIA_CAPTURE_BINDING_INVALID", 400)
        binding = {key: start[key] for key in CAPTURE_GRANT_REQUEST_FIELDS}
        grant = media_capture_grant_service.consume(start["ticket"], binding)
        runtime_capture_sink.begin(
            task_id=start["taskId"],
            source_identity=start["sourceIdentity"],
            acquisition_record_id=start["acquisitionRecordId"],
            grant=grant,
            sample_rate_hz=start["sampleRateHz"],
            channels=start["channels"],
            sample_width_bytes=start["sampleWidthBytes"],
        )
        owns_capture = True
        await websocket.send_json({"type": "started", "grant": grant})
        sequence = 0
        while True:
            message = await websocket.receive()
            if message.get("bytes") is not None:
                observation = runtime_capture_sink.write(sequence, message["bytes"])
                await websocket.send_json({"type": "chunkAccepted", "observation": observation})
                sequence += 1
                continue
            text = message.get("text")
            if text is None:
                raise CaptureSinkFailure("V3_MEDIA_CAPTURE_STREAM_INVALID")
            try:
                command = json.loads(text)
            except json.JSONDecodeError:
                raise CaptureSinkFailure("V3_MEDIA_CAPTURE_STREAM_INVALID") from None
            if command == {"type": "stop", "reason": "completed"}:
                reference, capture = runtime_capture_sink.finalize()
                logger.warning(
                    "V3 capture finalized task=%s capturedMs=%s chunks=%s nonZeroSamples=%s peakAbsSample=%s",
                    start["taskId"], capture["capturedMs"], capture["chunkCount"],
                    capture["nonZeroSampleCount"], capture["peakAbsSample"],
                )
                terminal = True
                transcript = media_transcript_service.create(TranscriptTask(reference))
                transcript = await run_in_threadpool(media_transcript_service.start, transcript["taskId"])
                await websocket.send_json({
                    "type": "completed",
                    "capture": capture,
                    "transcript": transcript,
                    "stop": {
                        "reason": "completed", "terminalStatus": "succeeded",
                        "tracksStopped": True, "socketClosed": True, "offscreenClosed": True,
                        "sinkClosed": True, "activeCaptureCount": 0, "residualRawAudioCount": 0,
                        "stoppedAt": utc_now(), "failureCode": None,
                    },
                })
                await websocket.close(code=1000)
                return
            if command.get("type") == "stop" and command.get("reason") in {
                "cancelled", "navigation", "tab_closed", "consent_revoked", "runtime_disconnected", "timeout", "failed"
            } and set(command) == {"type", "reason"}:
                cleanup = runtime_capture_sink.abort()
                terminal = True
                await websocket.send_json({"type": "cancelled", "reason": command["reason"], "cleanup": cleanup})
                await websocket.close(code=1000)
                return
            logger.warning(
                "V3 capture rejected text command type=%s reason=%s keys=%s",
                command.get("type"), command.get("reason"), sorted(command),
            )
            raise CaptureSinkFailure("V3_MEDIA_CAPTURE_STREAM_INVALID")
    except WebSocketDisconnect:
        pass
    except (MediaCaptureFailure, CaptureSinkFailure) as error:
        if owns_capture:
            observation = runtime_capture_sink.observation()
            logger.warning(
                "V3 capture failed code=%s capturedMs=%s chunks=%s bytes=%s "
                "nonZeroSamples=%s peakAbsSample=%s",
                error.code,
                observation["capturedMs"],
                observation["chunkCount"],
                observation["byteLength"],
                observation["nonZeroSampleCount"],
                observation["peakAbsSample"],
            )
        try:
            await websocket.send_json({"type": "failed", "failureCode": error.code})
            await websocket.close(code=4409)
        except RuntimeError:
            pass
    finally:
        if not terminal and owns_capture:
            runtime_capture_sink.abort()


@app.get("/v1/models/status")
def models_status(request: Request):
    asr_settings = asr_model_manager.settings()
    return success(
        {
            "intent": {"status": "ready", "mode": "rule_based", "provider": "rule-based"},
            "mindmap": {"status": "ready", "mode": "deterministic", "provider": "deterministic-fallback"},
            "llm": {"status": "ready", "mode": "deterministic", "provider": "deterministic-reading-tools"},
            "asr": {
                "status": "ready" if asr_settings["effectiveModelId"] else "unavailable",
                "mode": "local_provider_catalog",
                "endpoint": "local",
                "requestedModelId": asr_settings["requestedModelId"],
                "effectiveModelId": asr_settings["effectiveModelId"],
                "fallbackActive": asr_settings["fallbackActive"],
                "fallbackReason": asr_settings["fallbackReason"],
            },
        },
        request_id=request.headers.get("x-request-id"),
    )


MEDIA_ACQUISITION_REQUEST_FIELDS = {
    "taskId", "sourceIdentity", "adapterId", "mediaId", "playbackUnitId", "partId",
    "consentPolicyId", "consentPolicyRevision",
}


@app.post("/v1/media/acquisitions", status_code=201)
async def create_media_acquisition(request: Request):
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        body = await request_json_or_empty(request)
        if set(body) != MEDIA_ACQUISITION_REQUEST_FIELDS:
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Media acquisition request fields do not match the frozen contract.")
        task = media_acquisition_coordinator.create(request_from_payload(body))
        response = JSONResponse(status_code=201, content=success({"task": task}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)
    except (KeyError, TypeError, ValueError):
        return media_acquisition_error_response(MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Media acquisition request is invalid."), request)
    except MediaAcquisitionError as error:
        return media_acquisition_error_response(error, request)


@app.post("/v1/media/acquisitions/resolve")
async def resolve_media_acquisition(request: Request):
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        body = await request_json_or_empty(request)
        if set(body) != MEDIA_ACQUISITION_REQUEST_FIELDS:
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Media source resolution fields do not match the contract.")
        resolved = media_acquisition_coordinator.resolve(request_from_payload(body))
        response = JSONResponse(
            status_code=201 if resolved["disposition"] == "created" else 200,
            content=success(resolved, request_id=request.headers.get("x-request-id")),
        )
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)
    except (KeyError, TypeError, ValueError):
        return media_acquisition_error_response(MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Media source resolution is invalid."), request)
    except MediaAcquisitionError as error:
        return media_acquisition_error_response(error, request)


@app.post("/v1/media/acquisitions/replace-policy")
async def replace_media_acquisition_policy(request: Request):
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        body = await request_json_or_empty(request)
        expected = MEDIA_ACQUISITION_REQUEST_FIELDS | {
            "expectedPreviousTaskId", "expectedPreviousConsentPolicyId",
            "expectedPreviousConsentPolicyRevision", "confirmation",
        }
        if not isinstance(body, dict) or set(body) != expected:
            raise MediaAcquisitionError("V3_MEDIA_POLICY_SWITCH_INVALID", "Policy switch fields are invalid.")
        resolved = media_acquisition_coordinator.replace_published_policy(
            request_from_payload(body), old_task_id=body["expectedPreviousTaskId"],
            old_policy_id=body["expectedPreviousConsentPolicyId"],
            old_policy_revision=body["expectedPreviousConsentPolicyRevision"],
            confirmation=body["confirmation"],
        )
        response = JSONResponse(
            status_code=201 if resolved["disposition"] == "created" else 200,
            content=success(resolved, request_id=request.headers.get("x-request-id")),
        )
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)
    except (KeyError, TypeError, ValueError):
        return media_acquisition_error_response(MediaAcquisitionError("V3_MEDIA_POLICY_SWITCH_INVALID", "Policy switch request is invalid."), request)
    except MediaAcquisitionError as error:
        return media_acquisition_error_response(error, request)


@app.post("/v1/media/acquisitions/recover")
async def recover_media_acquisition(request: Request):
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        body = await request_json_or_empty(request)
        if set(body) != {"sourceIdentity"} or not isinstance(body["sourceIdentity"], str):
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Recovery requires one exact media source identity.")
        recovered = media_acquisition_coordinator.recover_interrupted(
            body["sourceIdentity"], media_product_materializer.cleanup_abandoned,
            media_audio_stager.recover_cleanup,
        )
        response = JSONResponse(content=success(recovered, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)
    except MediaAcquisitionError as error:
        return media_acquisition_error_response(error, request)


@app.get("/v1/media/source-authority")
def get_media_source_authority(sourceIdentity: str, request: Request):
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        authority = media_acquisition_coordinator.source_authority(sourceIdentity)
        response = JSONResponse(content=success({"authority": authority}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)
    except MediaAcquisitionError as error:
        return media_acquisition_error_response(error, request)


@app.get("/v1/media/acquisitions/{task_id}")
def get_media_acquisition(task_id: str, request: Request):
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        response = JSONResponse(content=success({"task": media_acquisition_coordinator.get(task_id)}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)
    except MediaAcquisitionError as error:
        return media_acquisition_error_response(error, request)


@app.post("/v1/media/acquisitions/{task_id}/execute")
async def execute_media_acquisition(task_id: str, request: Request):
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        if await request.body():
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Execute does not accept a request body.")
        lock_key = f"{id(media_acquisition_coordinator)}:{task_id}"
        lock = media_execute_locks.get(lock_key)
        if lock is None:
            lock = asyncio.Lock()
            media_execute_locks[lock_key] = lock
        async with lock:
            # R6: the Runtime's own task cancellation and the source
            # replacement stop the auxiliary local work through the SAME
            # owner that holds the lifetime binding.
            try:
                media_acquisition_coordinator.register_cancel_hook(
                    task_id,
                    lambda: media_processing_handoff_owner.request_stop(task_id, "task_cancel"),
                )
            except MediaAcquisitionError:
                pass
            try:
                # The SIGNAL-ONLY stop of the task: it latches the stop even
                # while the acquisition is still executing, and it never
                # deletes an input.  The cleanup hook above stays the worker
                # owned cleanup.
                media_acquisition_coordinator.register_stop_signal(
                    task_id,
                    lambda: media_processing_handoff_owner.request_stop(task_id, "task_cancel"),
                )
            except MediaAcquisitionError:
                pass
            task_before = media_acquisition_coordinator.get(task_id)
            result = media_acquisition_coordinator.selected_input(task_id) if task_before["state"] == "succeeded" else None
            if result is None:
                # WP-A: bind ONE verified dependency snapshot for this task
                # before any route runs, and use it for acquisition, visual and
                # transcript. A newly published generation cannot swap a tool
                # under a task that already started.
                task_dependency_snapshot = media_dependency_manager.acquire_snapshot(task_id)
                result = await run_in_threadpool(
                    media_acquisition_coordinator.acquire_input,
                    task_id,
                    lease_store=(
                        media_credential_resolver
                        if media_portal_settings_store.status()["enabled"]
                        else media_credential_lease_store
                    ),
                    acquirers=build_media_acquirers(task_dependency_snapshot),
                    preserve_expected_failures=True,
                )
            if result.get("outcome") == "awaiting_public_subtitle":
                outcome = result
            else:
                transcript = None
                if result.get("route") == "credentialed_media_asr":
                    try:
                        transcript = media_transcript_service.get(task_id)
                    except AsrProviderError as error:
                        if error.code != "V3_MEDIA_TRANSCRIPT_TASK_INVALID":
                            raise
                    except AttributeError:
                        pass
                    if transcript is None:
                        reference = media_acquisition_coordinator.audio_reference(task_id)
                        # The CREDENTIALED primary binds the ACTUAL stop
                        # owner: the inference observes the owner's Event and
                        # its publication is serialized with the owner's stop.
                        transcript = media_transcript_service.create(
                            TranscriptTask(reference),
                            stop_owner=_credentialed_stop_owner(task_id, reference),
                        )
                    transcript = media_transcript_service.start(transcript["taskId"])
                elif result.get("route") == "credentialed_subtitle" and task_before["state"] != "succeeded":
                    media_acquisition_coordinator.complete(task_id)
                outcome = {
                    "outcome": "input_acquired",
                    "input": result,
                    "failures": media_acquisition_coordinator.capture_eligibility(task_id)["failures"],
                    "transcript": transcript,
                }
        response = JSONResponse(content={"ok": True, "data": {"task": media_acquisition_coordinator.get(task_id), **outcome}})
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        media_dependency_manager.release_lease(task_id)
        return media_credential_error_response(error)
    except TaskArtifactError as error:
        media_dependency_manager.release_lease(task_id)
        return media_acquisition_error_response(
            MediaAcquisitionError(error.code, str(error), status=500), request
        )
    except MediaAcquisitionError as error:
        media_dependency_manager.release_lease(task_id)
        return media_acquisition_error_response(error, request)


@app.get("/v1/media/task-projections")
def get_latest_media_task_projection(sourceIdentity: str, request: Request):
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        projection = media_transcript_projection_service.latest_for_source(sourceIdentity)
        response = JSONResponse(content=success({"projection": projection}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)
    except MediaAcquisitionError as error:
        return media_acquisition_error_response(error, request)


@app.get("/v1/media/task-projections/{task_id}")
def get_media_task_projection(task_id: str, request: Request):
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        projection = media_transcript_projection_service.get(task_id)
        response = JSONResponse(content=success({"projection": projection}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)
    except MediaAcquisitionError as error:
        return media_acquisition_error_response(error, request)


@app.delete("/v1/media/task-projections/{task_id}")
def cancel_media_task_projection(task_id: str, request: Request):
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        try:
            transcript = media_transcript_service.get(task_id)
        except AsrProviderError:
            transcript = None
        if transcript is not None and transcript["state"] not in {"succeeded", "failed", "cancelled"}:
            media_transcript_service.cancel(task_id)
        elif media_acquisition_coordinator.get(task_id)["state"] == "succeeded":
            media_product_materializer.cancel(task_id)
        elif media_acquisition_coordinator.get(task_id)["state"] not in {
            "succeeded", "degraded", "blocked", "failed", "cancelled"
        }:
            media_acquisition_coordinator.cancel(task_id)
        projection = media_transcript_projection_service.get(task_id)
        response = JSONResponse(content=success({"projection": projection}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)
    except MediaAcquisitionError as error:
        return media_acquisition_error_response(error, request)


def authenticate_media_outline_request(request: Request) -> JSONResponse | None:
    try:
        companion_session_broker.authenticate(request.headers.get("authorization"), request.headers.get("origin"))
    except CompanionFailure as error:
        return companion_error_response(error, request.headers.get("origin"))
    return None


@app.get("/v1/media/local-import-observations/{import_id}")
def get_local_import_observations(import_id: str, request: Request):
    """WP-B — the E2E-ONLY, READ-ONLY local-import observation channel.

    It is UNAVAILABLE unless the explicit owned-E2E flag is set, so a
    production Runtime and a default startup never expose it. It authenticates
    the exact extension origin and a live companion session, and it only
    reports NUMBERS the product already produced. It creates, uploads,
    cancels, polls, binds, materializes and cleans nothing.
    """
    if not local_import_observations.enabled():
        # Absent, not forbidden: an ordinary Runtime has no such surface.
        return JSONResponse(status_code=404, content={"ok": False, "data": None, "error": None})
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        record = local_media_import_store.get(import_id)
    except LocalMediaImportError:
        return JSONResponse(status_code=404, content={"ok": False, "data": None, "error": None})
    media_root = Path(local_media_import_manager._media_root) / import_id
    snapshot = local_import_observations.build_snapshot(
        import_id,
        source_root=media_root,
        sandbox_root=default_media_task_root() / record["taskId"],
    )
    response = JSONResponse(
        content=success(snapshot, request_id=request.headers.get("x-request-id")),
        headers={"Cache-Control": "no-store"},
    )
    return response


@app.post("/v1/media/outline-tasks", status_code=201)
async def create_media_outline_task(request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        body = await request_json_or_empty(request)
        if set(body) != {"sourceIdentity"} or not isinstance(body.get("sourceIdentity"), str):
            raise MediaTaskStoreError("TASK_IDENTITY_MISMATCH", "Only sourceIdentity may be submitted.")
        # Route A: one authoritative task per media source. Acquisition
        # resolution may already have reserved the source task before the
        # outline row exists; reuse that ID instead of manufacturing a second
        # task that would immediately become historical/read-only.
        authority = media_outline_task_store.source_authority(body["sourceIdentity"])
        task_id = authority["task_id"] if authority is not None else f"media_task_{secrets.token_hex(16)}"
        task = media_outline_task_store.create(task_id, body["sourceIdentity"])
        response = JSONResponse(status_code=201, content=success({"task": task}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)


@app.get("/v1/media/outline-tasks")
def get_media_outline_tasks(request: Request, sourceIdentity: str | None = None, limit: int = 50):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        data = (
            {"task": media_outline_task_store.latest_for_source(sourceIdentity)}
            if sourceIdentity is not None
            else {"tasks": media_outline_task_store.list_tasks(limit=limit)}
        )
        response = JSONResponse(content=success(data, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)


@app.get("/v1/media/outline-tasks/{task_id}")
def get_media_outline_task(task_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        response = JSONResponse(content=success({"task": media_outline_task_store.get(task_id)}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)


@app.get("/v1/media/tasks/{task_id}/comprehension")
def get_media_workspace_comprehension(task_id: str, request: Request, revision: int | None = None):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        projection = media_comprehension_service.get(task_id, revision)
        response = JSONResponse(content=success({"projection": projection}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)


@app.api_route("/v1/media/reading-routes", methods=["GET", "PATCH"])
async def reading_route_settings(request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    origin = request.headers.get("origin")
    if not automatic_reading.extension_origin or (
        (request.method != "GET" or origin is not None) and origin != automatic_reading.extension_origin
    ):
        return media_credential_error_response(MediaCredentialFailure("V3_MEDIA_RUNTIME_ORIGIN_MISMATCH", 403))
    try:
        if request.method == "PATCH":
            body = bytearray()
            async for chunk in request.stream():
                if len(body) + len(chunk) > 4096:
                    raise MediaTaskStoreError("INVALID_READING_ROUTE", "模型绑定过大。", status=413)
                body.extend(chunk)
            routes = await run_in_threadpool(reading_routes.save, json.loads(body))
        else:
            routes = await run_in_threadpool(reading_routes.describe)
        return JSONResponse(content=success(routes, request_id=request.headers.get("x-request-id")),
                            headers={"Cache-Control": "no-store"})
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)
    except (ValueError, OSError):
        return media_outline_error_response(MediaTaskStoreError("INVALID_READING_ROUTE", "无法保存模型绑定。", status=400), request)


@app.api_route("/v1/media/automatic-reading", methods=["GET", "PATCH"])
async def reading_preference(request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    origin = request.headers.get("origin")
    if not automatic_reading.extension_origin or (
        (request.method != "GET" or origin is not None) and origin != automatic_reading.extension_origin
    ):
        return media_credential_error_response(MediaCredentialFailure("V3_MEDIA_RUNTIME_ORIGIN_MISMATCH", 403))
    try:
        if request.method == "PATCH":
            body = await request_json_or_empty(request)
            if not isinstance(body, dict) or set(body) != {"mode", "providerConfigSha256"}:
                raise ValueError()
            await run_in_threadpool(automatic_reading.set, body["mode"], body["providerConfigSha256"])
        recipient = await run_in_threadpool(media_comprehension_service._synthesis_recipient)
        configuration = "available"
        if not recipient:
            selected = (settings_store.get_settings().get("chatProvider") or {}).get("llmProviderId")
            configuration = "unverified" if selected or vision_provider_store.selected_provider_id() else "missing"
        return JSONResponse(content=success({"preference": automatic_reading.get(),
            "recipient": recipient, "configuration": configuration},
            request_id=request.headers.get("x-request-id")), headers={"Cache-Control": "no-store"})
    except (ValueError, OSError):
        return media_outline_error_response(MediaTaskStoreError(
            "V3510B_CONSENT_REQUIRED", "无法保存理解偏好，请核对模型后重新确认。", status=409), request)


async def materialization_options(request: Request) -> dict:
    try:
        body = await request.json() if await request.body() else {}
        if isinstance(body, dict) and ("automaticRecipient" not in body or (
            isinstance(body["automaticRecipient"], str) and len(body["automaticRecipient"]) == 64
            and all(c in "0123456789abcdef" for c in body["automaticRecipient"])
        )):
            return body
    except ValueError:
        pass
    raise MediaTaskStoreError("TASK_IDENTITY_MISMATCH", "Invalid materialization options.")


def schedule_reading(task, digest):
    if isinstance(digest, str) and task.get("state") in ("ready", "degraded"):
        automatic_reading.schedule(task["taskId"], task["revision"], expected_digest=digest)


@app.post("/v1/media/tasks/{task_id}/comprehension/queue")
async def queue_reading(task_id: str, request: Request):
    """Explicit opt-in on an existing task. The client never owns generation."""
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    body = await request_json_or_empty(request)
    revision = body.get("expectedRevision")
    digest = body.get("providerConfigSha256")
    if (not automatic_reading.extension_origin or request.headers.get("origin") != automatic_reading.extension_origin
            or set(body) != {"expectedRevision", "providerConfigSha256"} or type(revision) is not int
            or not isinstance(digest, str) or len(digest) != 64):
        return media_credential_error_response(MediaCredentialFailure("V3_MEDIA_RUNTIME_ORIGIN_MISMATCH", 403))
    try:
        status = await run_in_threadpool(media_comprehension_service.synthesis_status, task_id, revision)
        if status["state"] == "eligible":
            accepted = await run_in_threadpool(automatic_reading.schedule, task_id, revision, expected_digest=digest)
            if not accepted and not automatic_reading.pending(task_id, revision):
                raise MediaTaskStoreError("V3510B_CONSENT_REQUIRED", "请核对理解授权。", status=409)
        return JSONResponse(content=success({"queued": automatic_reading.pending(task_id, revision)},
                            request_id=request.headers.get("x-request-id")), headers={"Cache-Control": "no-store"})
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)


@app.get("/v1/media/tasks/{task_id}/comprehension/synthesis-status")
def media_synthesis_status(task_id: str, revision: int, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        media_outline_task_store.require_current_authority(task_id)
        status = ({"state": "pending", "recipient": None} if automatic_reading.pending(task_id, revision)
                  else media_comprehension_service.synthesis_status(task_id, revision))
        return JSONResponse(content=success({"status": status, "timings": timings(task_id)}, request_id=request.headers.get("x-request-id")),
                            headers={"Cache-Control": "no-store"})
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)


@app.post("/v1/media/tasks/{task_id}/comprehension/synthesize")
async def synthesize_media_workspace_comprehension(task_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        media_outline_task_store.require_current_authority(task_id)
        body = await request_json_or_empty(request)
        fields = {"expectedRevision", "consent", "style"}
        digest = body.get("providerConfigSha256")
        auto = (set(body) == fields | {"automatic", "providerConfigSha256"}
                and body["automatic"] is True and body["style"] == "structured"
                and isinstance(digest, str) and len(digest) == 64
                and all(c in "0123456789abcdef" for c in digest))
        first_only = set(body) == fields | {"firstOnly"} and body["firstOnly"] is True
        if (set(body) != fields and not auto and not first_only) or type(body.get("expectedRevision")) is not int or body.get("consent") is not True or not isinstance(body.get("style"), str):
            raise MediaTaskStoreError(
                "V3510B_CONSENT_REQUIRED",
                "expectedRevision and explicit task consent are required.",
                status=403,
            )
        projection = await run_in_threadpool(
            media_comprehension_service.synthesize,
            task_id,
            body["expectedRevision"],
            True,
            body["style"],
            first_only=first_only,
            **({"automatic": True, "provider_config_sha256": digest} if auto else {}),
        )
        media_ask_service.invalidate(task_id, body["expectedRevision"])
        response = JSONResponse(content=success({"projection": projection}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except (MediaTaskStoreError, VisionProviderError, SecretStoreError) as error:
        if isinstance(error, MediaTaskStoreError):
            return media_outline_error_response(error, request)
        return vision_error_response(error, request)


@app.get("/v1/media/tasks/{task_id}/evidence/{evidence_id}/thumbnail")
def get_media_workspace_thumbnail(task_id: str, evidence_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        thumbnail = media_comprehension_service.thumbnail(task_id, evidence_id)
        response = Response(content=thumbnail.read_bytes(), media_type="image/png")
        response.headers["Cache-Control"] = "private, no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)


@app.post("/v1/media/outline-tasks/{task_id}/materialize")
async def materialize_media_outline_task(task_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        body = await materialization_options(request)
        if set(body) - {"automaticRecipient"}:
            raise MediaTaskStoreError("TASK_IDENTITY_MISMATCH", "Unexpected materialization options.")
        task = await run_in_threadpool(media_product_materializer.materialize, task_id)
        schedule_reading(task, body.get("automaticRecipient"))
        response = JSONResponse(content=success({"task": task}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except (MediaTaskStoreError, MediaAcquisitionError) as error:
        return media_outline_error_response(error, request)


@app.post("/v1/media/outline-tasks/{task_id}/materialize-visual")
async def materialize_visual_media_outline_task(task_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        body = await materialization_options(request)
        if set(body) - {"credentialLeaseId", "automaticRecipient"} or (
            "credentialLeaseId" in body and not isinstance(body.get("credentialLeaseId"), str)
        ):
            raise MediaTaskStoreError("TASK_IDENTITY_MISMATCH", "Persistent settings or a task-bound credential lease is required.")
        task = await run_in_threadpool(
            media_product_materializer.materialize_visual,
            task_id,
            body.get("credentialLeaseId"),
        )
        schedule_reading(task, body.get("automaticRecipient"))
        response = JSONResponse(content=success({"task": task}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)
    except (MediaTaskStoreError, MediaAcquisitionError) as error:
        return media_outline_error_response(error, request)


@app.post("/v1/media/outline-tasks/{task_id}/ask")
async def ask_media_outline_task(task_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        media_outline_task_store.require_current_authority(task_id)
        body = await request_json_or_empty(request)
        if set(body) != {"expectedRevision", "question"} or type(body.get("expectedRevision")) is not int:
            raise MediaTaskStoreError("ASK_QUESTION_INVALID", "expectedRevision and question are required.")
        result = await run_in_threadpool(
            media_ask_service.ask,
            task_id,
            body["expectedRevision"],
            body.get("question"),
        )
        response = JSONResponse(content=success({"result": result}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)


@app.get("/v1/media/outline-tasks/{task_id}/asks")
def get_media_outline_task_asks(task_id: str, request: Request, revision: int):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        task = media_outline_task_store.get(task_id)
        if task["revision"] != revision:
            raise MediaTaskStoreError("TASK_REVISION_CONFLICT", "Task revision changed.", status=409)
        results = media_ask_service.list_results(task_id, revision)
        response = JSONResponse(content=success({"results": results}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)


@app.post("/v1/media/outline-tasks/{task_id}/exports")
async def export_media_outline_task(task_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        media_outline_task_store.require_current_authority(task_id)
        body = await request_json_or_empty(request)
        if set(body) != {"expectedRevision", "format"} or type(body.get("expectedRevision")) is not int:
            raise MediaTaskStoreError("EXPORT_FORMAT_INVALID", "expectedRevision and format are required.")
        manifest = await run_in_threadpool(
            media_export_service.create,
            task_id,
            body["expectedRevision"],
            body.get("format"),
        )
        response = JSONResponse(content=success({"manifest": manifest}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)


@app.get("/v1/media/outline-tasks/{task_id}/exports/{export_id}")
def download_media_outline_export(task_id: str, export_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        artifact, media_type = media_export_service.artifact(task_id, export_id)
        response = Response(content=artifact.read_bytes(), media_type=media_type)
        response.headers["Content-Disposition"] = f'attachment; filename="{artifact.name}"'
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)


@app.post("/v1/media/outline-tasks/{task_id}/cancel")
async def cancel_media_outline_task(task_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        media_outline_task_store.require_current_authority(task_id)
        body = await request_json_or_empty(request)
        if set(body) != {"expectedRevision"} or type(body.get("expectedRevision")) is not int:
            raise MediaTaskStoreError("TASK_REVISION_CONFLICT", "expectedRevision is required.")
        task = media_outline_task_store.cancel(task_id, body["expectedRevision"])
        return success({"task": task}, request_id=request.headers.get("x-request-id"))
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)


@app.post("/v1/media/outline-tasks/{task_id}/retry")
async def retry_media_outline_task(task_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        media_outline_task_store.require_current_authority(task_id)
        body = await request_json_or_empty(request)
        if set(body) != {"expectedRevision"} or type(body.get("expectedRevision")) is not int:
            raise MediaTaskStoreError("TASK_REVISION_CONFLICT", "expectedRevision is required.")
        task = media_outline_task_store.retry(task_id, body["expectedRevision"])
        return success({"task": task}, request_id=request.headers.get("x-request-id"))
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)


@app.delete("/v1/media/acquisitions/{task_id}")
def cancel_media_acquisition(task_id: str, request: Request):
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        response = JSONResponse(content=success({"task": media_acquisition_coordinator.cancel(task_id)}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)
    except MediaAcquisitionError as error:
        return media_acquisition_error_response(error, request)


@app.post("/v1/media/capture-eligibility/{task_id}/failures")
async def record_media_capture_route_failure(task_id: str, request: Request):
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        body = await request_json_or_empty(request)
        if set(body) != {"route", "failureCode"}:
            raise MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Route failure fields do not match the contract.")
        if body["route"] != "public_or_page_subtitle":
            raise MediaAcquisitionError(
                "V3_MEDIA_ROUTE_ORDER_INVALID",
                "Credentialed route failures are authored only by Runtime execution.",
                status=403,
            )
        result = media_acquisition_coordinator.record_route_failure(task_id, body["route"], body["failureCode"])
        response = JSONResponse(content={"ok": True, "data": result})
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)
    except (KeyError, TypeError, ValueError):
        return media_acquisition_error_response(MediaAcquisitionError("V3_MEDIA_TASK_INVALID", "Route failure is invalid."), request)
    except MediaAcquisitionError as error:
        return media_acquisition_error_response(error, request)


@app.get("/v1/media/capture-eligibility/{task_id}")
def get_media_capture_eligibility(task_id: str, request: Request):
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
        response = JSONResponse(content={"ok": True, "data": media_acquisition_coordinator.capture_eligibility(task_id)})
        response.headers["Cache-Control"] = "no-store"
        return response
    except MediaCredentialFailure as error:
        return media_credential_error_response(error)
    except MediaAcquisitionError as error:
        return media_acquisition_error_response(error, request)


MEDIA_TRANSCRIPT_REQUEST_FIELDS = {
    "taskId", "sourceIdentity", "acquisitionRecordId", "artifact", "durationMs",
    "sampleRateHz", "channels", "sampleWidthBytes",
}
MEDIA_TRANSCRIPT_ARTIFACT_FIELDS = {"artifactId", "kind", "byteLength", "sha256"}


@app.post("/v1/media/transcripts", status_code=202)
async def create_media_transcript(request: Request):
    try:
        body = await request_json_or_empty(request)
        artifact = body.get("artifact")
        if set(body) != MEDIA_TRANSCRIPT_REQUEST_FIELDS or not isinstance(artifact, dict) or set(artifact) != MEDIA_TRANSCRIPT_ARTIFACT_FIELDS:
            raise AsrProviderError("V3_MEDIA_TRANSCRIPT_TASK_INVALID", "Transcript request fields do not match the frozen contract.")
        reference = AcquisitionAudioRef(
            task_id=body["taskId"],
            source_identity=body["sourceIdentity"],
            acquisition_record_id=body["acquisitionRecordId"],
            artifact=ArtifactRef(
                task_id=body["taskId"],
                artifact_id=artifact["artifactId"],
                kind=artifact["kind"],
                byte_length=artifact["byteLength"],
                sha256=artifact["sha256"],
            ),
            duration_ms=body["durationMs"],
            sample_rate_hz=body["sampleRateHz"],
            channels=body["channels"],
            sample_width_bytes=body["sampleWidthBytes"],
        )
        task = media_transcript_service.create(TranscriptTask(reference))
        task = media_transcript_service.start(task["taskId"])
        response = JSONResponse(status_code=202, content=success({"task": task}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except (KeyError, TypeError, ValueError):
        return media_transcript_error_response(AsrProviderError("V3_MEDIA_TRANSCRIPT_TASK_INVALID", "Transcript request is invalid."), request)
    except AsrProviderError as error:
        return media_transcript_error_response(error, request)


@app.get("/v1/media/transcripts/{task_id}")
def get_media_transcript(task_id: str, request: Request):
    try:
        task = media_transcript_service.get(task_id)
        data: dict[str, Any] = {"task": task}
        if task["state"] == "succeeded":
            data["segments"] = media_transcript_service.private_segments(task_id)
        response = JSONResponse(content=success(data, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except AsrProviderError as error:
        return media_transcript_error_response(error, request)


@app.delete("/v1/media/transcripts/{task_id}")
def cancel_media_transcript(task_id: str, request: Request):
    try:
        response = JSONResponse(content=success({"task": media_transcript_service.cancel(task_id)}, request_id=request.headers.get("x-request-id")))
        response.headers["Cache-Control"] = "no-store"
        return response
    except AsrProviderError as error:
        return media_transcript_error_response(error, request)


# ---------------------------------------------------------------------------
# WP-A media dependency readiness API
#
# Exactly four authenticated loopback routes. The success envelope is the
# frozen `{ok,data,error,request_id}` shape and the status lives directly in
# `data`; a job lives in `data.job`.
# ---------------------------------------------------------------------------


def dependency_failure_response(error: MediaDependencyError, request: Request):
    """The frozen dependency error envelope.

    It carries the public failure code, a category message and the safe
    details only. No absolute path, download URL, raw exception, command line,
    cookie, token or API key may ever appear here.
    """
    return JSONResponse(
        status_code=error.http_status,
        content={
            "ok": False,
            "data": None,
            "error": {
                "code": error.code,
                "message": error.public_message,
                "recoverable": error.recoverable,
                "details": error.details,
            },
            "request_id": request.headers.get("x-request-id") or "req_dependency",
        },
    )


def dependency_authenticate(request: Request):
    """The dependency API is privileged: exact extension origin + bootstrap auth.

    A rejected credential keeps the SAME frozen dependency error envelope, so
    the client never has to parse two different error shapes.
    """
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
    except MediaCredentialFailure as error:
        return JSONResponse(
            status_code=error.status,
            content={
                "ok": False,
                "data": None,
                "error": {
                    "code": error.code,
                    "message": "Media dependency request was rejected.",
                    "recoverable": False,
                    "details": {},
                },
                "request_id": request.headers.get("x-request-id") or "req_dependency",
            },
        )
    return None


@app.get("/v1/media/dependencies")
def get_media_dependencies(request: Request):
    denied = dependency_authenticate(request)
    if denied is not None:
        return denied
    try:
        return success(media_dependency_manager.status(), request_id=request.headers.get("x-request-id"))
    except MediaDependencyError as error:
        return dependency_failure_response(error, request)


@app.post("/v1/media/dependency-installations", status_code=202)
async def create_media_dependency_installation(request: Request):
    denied = dependency_authenticate(request)
    if denied is not None:
        return denied
    try:
        body = await request_json_or_empty(request)
        if set(body) != {"dependencyIds"} or not isinstance(body.get("dependencyIds"), list):
            raise MediaDependencyError("REQUEST_INVALID", "dependencyIds must be the only field.")
        job = media_dependency_manager.start_install(body["dependencyIds"])
        # The job runs on its own thread so Settings can poll real progress.
        # The Runtime remains the only owner; the client never drives it.
        threading.Thread(
            target=media_dependency_manager.run_job,
            args=(job["jobId"],),
            name="media-dependency-repair",
            daemon=True,
        ).start()
        return JSONResponse(
            status_code=202,
            content=success({"job": job}, request_id=request.headers.get("x-request-id")),
        )
    except MediaDependencyError as error:
        return dependency_failure_response(error, request)


@app.get("/v1/media/dependency-installations/{job_id}")
def get_media_dependency_installation(job_id: str, request: Request):
    denied = dependency_authenticate(request)
    if denied is not None:
        return denied
    try:
        job = media_dependency_manager.job(job_id)
        return success({"job": job}, request_id=request.headers.get("x-request-id"))
    except MediaDependencyError as error:
        return dependency_failure_response(error, request)


@app.delete("/v1/media/dependency-installations/{job_id}")
def delete_media_dependency_installation(job_id: str, request: Request):
    denied = dependency_authenticate(request)
    if denied is not None:
        return denied
    try:
        job = media_dependency_manager.cancel(job_id)
        return success({"job": job}, request_id=request.headers.get("x-request-id"))
    except MediaDependencyError as error:
        return dependency_failure_response(error, request)



# ---------------------------------------------------------------------------
# WP-B local media import API
#
# The rejection order is FIXED and every negative case proves no writer was
# constructed:  middleware exact Origin -> endpoint bearer -> contract/token
# -> writer. Content-Type, Content-Length and Content-Encoding are all proven
# BEFORE the writer exists, and the body is read only through request.stream().
# ---------------------------------------------------------------------------

LOCAL_IMPORT_METHODS = "POST,GET,PUT,DELETE,OPTIONS"
LOCAL_IMPORT_ALLOWED_HEADERS = (
    "Content-Type,X-Request-Id,Authorization,X-Navia-Import-Token"
)


def _local_import_failure(error: LocalMediaImportError, request: Request, status: int | None = None):
    envelope = error.to_envelope(request.headers.get("x-request-id"))
    return JSONResponse(status_code=status or error.http_status, content=envelope)


def _local_import_authorize(request: Request):
    """Endpoint bearer. The exact Origin is already enforced by middleware."""
    try:
        media_credential_authenticator.authenticate_bootstrap(
            request.headers.get("authorization"), request.headers.get("origin")
        )
    except MediaCredentialFailure:
        return JSONResponse(
            status_code=401,
            content=LocalMediaImportError(
                "AUTH_REQUIRED", "Local import request requires the companion bearer."
            ).to_envelope(request.headers.get("x-request-id")),
        )
    return None


@app.options("/v1/media/local-imports")
@app.options("/v1/media/local-imports/{import_id}")
@app.options("/v1/media/local-imports/{import_id}/content")
async def options_local_import(request: Request):
    origin = request.headers.get("origin")
    if not media_credential_authenticator.is_exact_origin(origin):
        return _local_import_failure(
            LocalMediaImportError("ORIGIN_MISMATCH", "Origin is not allowed."), request, 403
        )
    return Response(
        status_code=200,
        content=b"",
        media_type=None,
        headers={
            "Access-Control-Allow-Methods": LOCAL_IMPORT_METHODS,
            "Access-Control-Allow-Headers": LOCAL_IMPORT_ALLOWED_HEADERS,
            "Access-Control-Max-Age": "600",
            "Cache-Control": "no-store",
        },
    )


@app.post("/v1/media/local-imports", status_code=201)
async def create_local_import(request: Request):
    denied = _local_import_authorize(request)
    if denied is not None:
        return denied
    try:
        body = await request.json()
        # The CONTRACT gate precedes any dependency resolution: a body that is
        # not exactly the frozen four fields is refused as REQUEST_INVALID even
        # when the task could not have been bound anyway.
        validate_local_import_create_body(body)
        data = local_media_import_manager.create(
            body, dependency_generation=_local_import_generation(body["taskId"])
        )
        return JSONResponse(
            status_code=201,
            content=success(data, request_id=request.headers.get("x-request-id")),
            headers={"Cache-Control": "no-store"},
        )
    except LocalMediaImportError as error:
        return _local_import_failure(error, request)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return _local_import_failure(
            LocalMediaImportError("REQUEST_INVALID", "Create body is not valid JSON."), request
        )


@app.get("/v1/media/local-imports/{import_id}")
def get_local_import(import_id: str, request: Request):
    denied = _local_import_authorize(request)
    if denied is not None:
        return denied
    try:
        data = {"import": local_media_import_manager.status(import_id)}
        return JSONResponse(
            status_code=200,
            content=success(data, request_id=request.headers.get("x-request-id")),
            headers={"Cache-Control": "no-store"},
        )
    except LocalMediaImportError as error:
        return _local_import_failure(error, request)


@app.delete("/v1/media/local-imports/{import_id}")
def delete_local_import(import_id: str, request: Request):
    denied = _local_import_authorize(request)
    if denied is not None:
        return denied
    try:
        local_import_observations.observations.record_cancel_request(import_id)
        data = {"import": local_media_import_manager.cancel(import_id)}
        return JSONResponse(
            status_code=200,
            content=success(data, request_id=request.headers.get("x-request-id")),
            headers={"Cache-Control": "no-store"},
        )
    except LocalMediaImportError as error:
        return _local_import_failure(error, request)


#: Test-only seam. Production never assigns it, so the effective owner is
#: always the live `media_dependency_manager`.
local_import_generation_resolver: Callable[..., str | None] | None = None


@app.put("/v1/media/local-imports/{import_id}/content")
async def put_local_import_content(import_id: str, request: Request):
    """Stream the raw body into a sliced writer.

    Every gate below runs BEFORE the writer exists:
    Origin (middleware) -> bearer -> token -> Content-Type/Length/Encoding ->
    writer. The body is read only through ``request.stream()``; a transport
    chunk larger than 1 MiB is legal and is sliced, never rejected.
    """
    denied = _local_import_authorize(request)
    if denied is not None:
        return denied
    try:
        token = request.headers.get("x-navia-import-token") or ""
        if not token:
            raise LocalMediaImportError("TOKEN_INVALID", "Upload token is required.")
        if request.headers.get("content-encoding"):
            raise LocalMediaImportError(
                "REQUEST_INVALID", "Content-Encoding is not accepted for local import."
            )
        declared = request.headers.get("content-length")
        declared_length = int(declared) if declared is not None and declared.isdigit() else None
        # The manager proves the token, the content type and the declared length
        # BEFORE it constructs the writer.
        # `begin_stream` is SYNCHRONOUS and proves every gate BEFORE it
        # constructs the writer.
        local_media_import_manager.begin_stream(
            import_id,
            token=token,
            content_type=request.headers.get("content-type", ""),
            declared_content_length=declared_length,
        )
        # `request.stream()` is an ASGI async generator: it MUST be consumed
        # with `async for`. A transport chunk larger than 1 MiB is legal and is
        # sliced by the writer, never rejected here.
        async for chunk in request.stream():
            if not chunk:
                continue
            local_media_import_manager.feed(import_id, chunk)
        digest = local_media_import_manager.finish(import_id)
        record = local_media_import_manager.complete(import_id, digest)
        # C4: the durable EOF is the ONLY trigger. Preparation, binding, the
        # audio owner receipt and the release all happen in the orchestrator.
        schedule_local_import_orchestration(import_id)
        return JSONResponse(
            status_code=200,
            content=success({"import": record}, request_id=request.headers.get("x-request-id")),
            headers={"Cache-Control": "no-store"},
        )
    except ClientDisconnect:
        # A real tab identity change tears down the Side Panel XHR and asks the
        # stable Background owner to DELETE the import at nearly the same time.
        # Give that explicit user cancellation a short bounded chance to win;
        # otherwise the transport disconnect remains a fail-closed write error.
        loop = asyncio.get_running_loop()
        deadline = loop.time() + 0.25
        while loop.time() < deadline:
            record = local_media_import_manager.store.find(import_id)
            if record is not None and record["state"] in {"cancelling", "cancelled"}:
                return _local_import_failure(
                    LocalMediaImportError("CANCELLED", "The upload was cancelled."), request
                )
            await asyncio.sleep(0.01)
        local_media_import_manager.abort(import_id)
        return _local_import_failure(
            LocalMediaImportError("WRITE_FAILED", "The upload could not be completed."), request
        )
    except LocalMediaImportError as error:
        # A rejection that happened BEFORE the writer exists must leave the
        # import untouched and still awaiting its upload: the one-shot token may
        # legitimately be retried with the correct value.
        if local_media_import_manager.has_session(import_id):
            local_media_import_manager.abort(import_id)
        return _local_import_failure(error, request)
    except Exception:
        # A transport or disk failure must leave nothing behind: the handle is
        # closed, the live session is dropped and the staging is purged.
        local_media_import_manager.abort(import_id)
        return _local_import_failure(
            LocalMediaImportError("WRITE_FAILED", "The upload could not be completed."), request
        )


def _local_import_generation(task_id: str) -> str:
    """Acquire the task's frozen dependency snapshot, or fail closed."""
    resolver = local_import_generation_resolver
    try:
        if resolver is not None:
            try:
                generation = resolver(task_id)
            except TypeError:
                # Existing isolated contract tests use the historical no-arg
                # seam. Production never enters this compatibility branch.
                generation = resolver()
        else:
            snapshot = media_dependency_manager.acquire_snapshot(task_id)
            generation = getattr(snapshot, "generation", None)
        if isinstance(generation, str) and generation:
            return generation
    except Exception:  # noqa: BLE001
        pass
    raise LocalMediaImportError(
        "TASK_NOT_ELIGIBLE",
        "Media dependencies are not ready for this task.",
        details={"maximumBytes": LOCAL_IMPORT_MAX_BYTES},
    )



@app.get("/v1/asr/catalog")
def get_asr_catalog(request: Request):
    return success(asr_model_manager.catalog(), request_id=request.headers.get("x-request-id"))


@app.get("/v1/asr/settings")
def get_asr_settings(request: Request):
    return success(asr_model_manager.settings(), request_id=request.headers.get("x-request-id"))


@app.patch("/v1/asr/settings")
async def patch_asr_settings(request: Request):
    try:
        body = await request_json_or_empty(request)
        if set(body) not in ({"requestedModelId"}, {"devicePreference"}):
            raise AsrModelManagerError("V3_ASR_REQUEST_INVALID", "Change either requestedModelId or devicePreference.")
        return success(asr_model_manager.patch_settings(body), request_id=request.headers.get("x-request-id"))
    except AsrModelManagerError as error:
        return asr_model_error_response(error, request)


@app.post("/v1/asr/installations", status_code=202)
async def create_asr_installation(request: Request):
    try:
        body = await request_json_or_empty(request)
        if set(body) != {"modelId"}:
            raise AsrModelManagerError("V3_ASR_REQUEST_INVALID", "Only an allowlisted modelId may be submitted.")
        model_id = body.get("modelId")
        if not isinstance(model_id, str) or not model_id:
            raise AsrModelManagerError("V3_ASR_MODEL_REQUIRED", "modelId is required.")
        job = asr_model_manager.start_install(model_id)
        return JSONResponse(status_code=202, content=success({"job": job}, request_id=request.headers.get("x-request-id")))
    except AsrModelManagerError as error:
        return asr_model_error_response(error, request)


@app.get("/v1/asr/installations/{job_id}")
def get_asr_installation(job_id: str, request: Request):
    try:
        return success({"job": asr_model_manager.get_job(job_id)}, request_id=request.headers.get("x-request-id"))
    except AsrModelManagerError as error:
        return asr_model_error_response(error, request)


@app.get("/v1/asr/installations/{job_id}/events")
def stream_asr_installation(job_id: str, request: Request):
    try:
        asr_model_manager.get_job(job_id)
    except AsrModelManagerError as error:
        return asr_model_error_response(error, request)

    def events():
        last_sequence = -1
        while True:
            job = asr_model_manager.get_job(job_id)
            sequence = int(job.get("sequence", 0))
            if sequence != last_sequence:
                yield f"event: installation\ndata: {json.dumps(job, separators=(',', ':'))}\n\n"
                last_sequence = sequence
            if job.get("state") in {"ready", "failed", "corrupt", "cancelled"}:
                break
            time.sleep(0.2)

    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-store"})


@app.delete("/v1/asr/installations/{job_id}")
def cancel_asr_installation(job_id: str, request: Request):
    try:
        return success({"job": asr_model_manager.cancel_job(job_id)}, request_id=request.headers.get("x-request-id"))
    except AsrModelManagerError as error:
        return asr_model_error_response(error, request)


@app.delete("/v1/asr/models/{model_id}")
def uninstall_asr_model(model_id: str, request: Request):
    try:
        return success(asr_model_manager.uninstall(model_id), request_id=request.headers.get("x-request-id"))
    except AsrModelManagerError as error:
        return asr_model_error_response(error, request)


@app.put("/v1/asr/models/import/{model_id}", status_code=202)
async def import_asr_model(model_id: str, request: Request):
    package_path: Path | None = None
    try:
        _, package_path = asr_model_manager.create_import_path(model_id)
        received = 0
        with package_path.open("xb") as output:
            try:
                package_path.chmod(0o600)
            except OSError:
                pass
            async for chunk in request.stream():
                received += len(chunk)
                if received > MAX_OFFLINE_PACKAGE_BYTES:
                    raise AsrModelManagerError("V3_ASR_PACKAGE_TOO_LARGE", "Offline ASR package exceeds the size limit.", status=413)
                output.write(chunk)
        if received == 0:
            raise AsrModelManagerError("V3_ASR_PACKAGE_INVALID", "Offline ASR package is empty.")
        job = asr_model_manager.start_import(model_id, package_path)
        return JSONResponse(status_code=202, content=success({"job": job}, request_id=request.headers.get("x-request-id")))
    except AsrModelManagerError as error:
        if package_path:
            package_path.unlink(missing_ok=True)
        return asr_model_error_response(error, request)


@app.get("/v1/pi/sidecar/health")
def pi_sidecar_health(request: Request):
    request_id = request.headers.get("x-request-id")
    try:
        health_payload = pi_sidecar_client.health()
        return success(
            {
                "status": "ok",
                "provider": "piagent",
                "sidecar": "reachable",
                "health": health_payload if isinstance(health_payload, dict) else {},
                "checkedAt": utc_now(),
            },
            request_id=request_id,
        )
    except PiSidecarError:
        return success(
            {
                "status": "unavailable",
                "provider": "piagent",
                "sidecar": "unreachable",
                "recoverable": True,
                "code": "piagent_sidecar_unavailable",
                "message": "Pi Sidecar 未启动或暂不可用。",
                "nextSteps": ["启动 Pi Sidecar", "检查 DeepSeek Provider / model", "或在 Settings 中手动切换到 LLM Direct"],
                "checkedAt": utc_now(),
            },
            request_id=request_id,
        )


@app.get("/v1/settings")
def get_settings(request: Request):
    return success(settings_store.get_settings(), request_id=request.headers.get("x-request-id"))


@app.patch("/v1/settings")
async def patch_settings(request: Request):
    body = await request.json()
    try:
        return success(settings_store.patch_settings(body), request_id=request.headers.get("x-request-id"))
    except ProviderSettingsError as exc:
        return provider_failure_response(exc, request)


@app.get("/v1/llm/providers")
def list_llm_providers(request: Request):
    return success({"providers": settings_store.list_providers()}, request_id=request.headers.get("x-request-id"))


@app.post("/v1/llm/providers")
async def create_llm_provider(request: Request):
    body = await request.json()
    return await import_llm_provider_body(body, request)


@app.patch("/v1/llm/providers")
async def patch_llm_provider_from_body(request: Request):
    body = await request.json()
    provider_id = body.get("id")
    if not isinstance(provider_id, str) or not provider_id:
        return provider_failure_response(
            ProviderSettingsError("Provider id is required.", code="provider_missing"),
            request,
        )
    try:
        provider = settings_store.patch_provider(provider_id, body)
        return success({"provider": provider, "settings": settings_store.get_settings()}, request_id=request.headers.get("x-request-id"))
    except ProviderSettingsError as exc:
        return provider_failure_response(exc, request)


@app.patch("/v1/llm/providers/{provider_id}")
async def patch_llm_provider(provider_id: str, request: Request):
    body = await request.json()
    try:
        provider = settings_store.patch_provider(provider_id, body)
        return success({"provider": provider, "settings": settings_store.get_settings()}, request_id=request.headers.get("x-request-id"))
    except ProviderSettingsError as exc:
        return provider_failure_response(exc, request)


@app.delete("/v1/llm/providers")
async def delete_llm_provider_from_body(request: Request):
    body = await request.json()
    provider_id = body.get("id")
    if not isinstance(provider_id, str) or not provider_id:
        return provider_failure_response(
            ProviderSettingsError("Provider id is required.", code="provider_missing"),
            request,
        )
    try:
        return success(settings_store.delete_provider(provider_id), request_id=request.headers.get("x-request-id"))
    except ProviderSettingsError as exc:
        return provider_failure_response(exc, request)


@app.delete("/v1/llm/providers/{provider_id}")
def delete_llm_provider(provider_id: str, request: Request):
    try:
        return success(settings_store.delete_provider(provider_id), request_id=request.headers.get("x-request-id"))
    except ProviderSettingsError as exc:
        return provider_failure_response(exc, request)


@app.post("/v1/llm/providers/import")
async def import_llm_provider(request: Request):
    body = await request.json()
    return await import_llm_provider_body(body, request)


@app.post("/v1/llm/providers/{provider_id}/test")
def test_llm_provider(provider_id: str, request: Request, strict: bool = False):
    if strict:
        denied = authenticate_media_outline_request(request)
        if denied is not None:
            return denied
        if not automatic_reading.extension_origin or request.headers.get("origin") != automatic_reading.extension_origin:
            return media_credential_error_response(MediaCredentialFailure("V3_MEDIA_RUNTIME_ORIGIN_MISMATCH", 403))
    provider = settings_store.get_provider(provider_id, include_secret=True, for_test=True)
    if not provider:
        return provider_failure_response(ProviderMissingError(), request)
    try:
        probe = DeepSeekProvider(provider, provider_registry.client_factory)
        test_result = probe.test(strict=True) if strict else probe.test()
        visible_provider = settings_store.update_test_status(provider_id, test_result, expected=provider)
        return success({"result": test_result, "provider": visible_provider}, request_id=request.headers.get("x-request-id"))
    except ProviderSettingsError as exc:
        return provider_failure_response(exc, request)
    except RuntimeError as exc:
        error_result = {"status": "error", "message": str(exc), "latencyMs": 0}
        try:
            visible_provider = settings_store.update_test_status(provider_id, error_result, expected=provider)
        except ProviderSettingsError as changed:
            return provider_failure_response(changed, request)
        return success({"result": error_result, "provider": visible_provider}, request_id=request.headers.get("x-request-id"))


@app.post("/v1/sessions")
async def create_session(request: Request):
    body = await request.json()
    session = session_store.create(new_id("sess_"), utc_now(), metadata=body.get("metadata", {}))
    return success(
        {
            "session_id": session["session_id"],
            "created_at": session["created_at"],
        },
        request_id=request.headers.get("x-request-id"),
    )


@app.get("/v1/chat/sessions")
def list_chat_sessions(request: Request):
    sessions = [chat_session_summary(session) for session in session_store.list_sessions(include_archived=False)]
    return success({"sessions": sessions}, request_id=request.headers.get("x-request-id"))


@app.post("/v1/chat/sessions")
async def create_chat_session(request: Request):
    body = await request_json_or_empty(request)
    metadata = {
        "title": normalize_session_title(body.get("title")) or "新会话",
        "profile": normalize_session_profile(body.get("profile")),
        "archived": False,
        "source": body.get("source") or "sidepanel",
        "messageCount": 0,
    }
    page_ref = normalize_page_ref(body.get("pageRef"))
    if page_ref:
        metadata["pageRef"] = page_ref
    session = session_store.create(new_id("sess_"), utc_now(), metadata=metadata)
    return success({"session": chat_session_summary(session)}, request_id=request.headers.get("x-request-id"))


@app.get("/v1/chat/sessions/{session_id}")
def get_chat_session(session_id: str, request: Request):
    record = session_store.get_session_record(session_id)
    if not record:
        return JSONResponse(
            status_code=404,
            content=failure(ErrorCode.SESSION_NOT_FOUND, "Session not found.", request_id=request.headers.get("x-request-id")),
        )
    return success({"session": chat_session_summary(record)}, request_id=request.headers.get("x-request-id"))


@app.patch("/v1/chat/sessions/{session_id}")
async def patch_chat_session(session_id: str, request: Request):
    body = await request_json_or_empty(request)
    if not session_store.exists(session_id):
        return JSONResponse(
            status_code=404,
            content=failure(ErrorCode.SESSION_NOT_FOUND, "Session not found.", request_id=request.headers.get("x-request-id")),
        )
    metadata: dict[str, Any] = {}
    page_ref = normalize_page_ref(body.get("pageRef"))
    if page_ref:
        metadata["pageRef"] = page_ref
    session = session_store.update_session(
        session_id,
        title=normalize_session_title(body.get("title")) if "title" in body else None,
        profile=normalize_session_profile(body.get("profile")) if "profile" in body else None,
        archived=bool(body.get("archived")) if "archived" in body else None,
        metadata=metadata or None,
    )
    return success({"session": chat_session_summary(session or {})}, request_id=request.headers.get("x-request-id"))


@app.delete("/v1/chat/sessions/{session_id}")
def delete_chat_session(session_id: str, request: Request):
    if not session_store.exists(session_id):
        return JSONResponse(
            status_code=404,
            content=failure(ErrorCode.SESSION_NOT_FOUND, "Session not found.", request_id=request.headers.get("x-request-id")),
        )
    session = session_store.update_session(session_id, archived=True)
    return success({"session": chat_session_summary(session or {})}, request_id=request.headers.get("x-request-id"))


@app.get("/v1/chat/sessions/{session_id}/messages")
def get_chat_session_messages(session_id: str, request: Request):
    record = session_store.get_session_record(session_id)
    if not record:
        return JSONResponse(
            status_code=404,
            content=failure(ErrorCode.SESSION_NOT_FOUND, "Session not found.", request_id=request.headers.get("x-request-id")),
        )
    return success(
        {
            "session": chat_session_summary(record),
            "messages": chat_message_records(record),
            "artifacts": record.get("artifacts", []),
        },
        request_id=request.headers.get("x-request-id"),
    )


@app.get("/v1/sessions/{session_id}")
def get_session(session_id: str, request: Request):
    record = session_store.get_session_record(session_id)
    if not record:
        return JSONResponse(
            status_code=404,
            content=failure(ErrorCode.SESSION_NOT_FOUND, "Session not found.", request_id=request.headers.get("x-request-id")),
        )
    active_page = record.get("active_page") if isinstance(record.get("active_page"), dict) else None
    return success(
        {
            "session_id": record["session_id"],
            "created_at": record["created_at"],
            "updated_at": record["updated_at"],
            "metadata": record.get("metadata", {}),
            "activePage": {
                "page_id": active_page.get("page_id"),
                "url": active_page.get("url"),
                "title": active_page.get("title"),
                "domain": active_page.get("domain"),
                "content_hash": active_page.get("content_hash"),
                "captured_at": active_page.get("captured_at"),
                "perception": active_page.get("perception"),
            }
            if active_page
            else None,
            "messages": record.get("messages", []),
            "artifacts": record.get("artifacts", []),
            "toolCalls": record.get("tool_calls", []),
            "budgetLedger": record.get("budget_ledger", []),
            "checkpoints": record.get("checkpoints", []),
        },
        request_id=request.headers.get("x-request-id"),
    )


@app.post("/v1/page/context")
async def page_context(request: Request):
    body = await request.json()
    request_id = request.headers.get("x-request-id") or new_id("req_")
    session_id = body.get("session_id")
    if not isinstance(session_id, str) or not session_store.exists(session_id):
        return JSONResponse(
            status_code=404,
            content=failure(ErrorCode.SESSION_NOT_FOUND, "Session not found.", request_id=request_id),
        )

    missing_fields = [
        field
        for field in ["url", "title", "domain"]
        if not isinstance(body.get(field), str) or not body.get(field)
    ]
    if missing_fields:
        return JSONResponse(
            status_code=400,
            content=failure(
                ErrorCode.REQUEST_INVALID,
                "Page context is missing required fields.",
                request_id=request_id,
                recoverable=True,
                details={"missing_fields": missing_fields},
            ),
        )

    perception_result = build_high_signal_page_perception(page_reading_input(session_id, body))
    if not perception_result["ok"]:
        return JSONResponse(
            status_code=400,
            content=failure(
                ErrorCode.PAGE_CONTEXT_REQUIRED,
                perception_result["error"]["message"],
                request_id=request_id,
                recoverable=True,
                details={"source": "page_reading"},
            ),
        )
    page = with_legacy_page_aliases(perception_result["structuredPage"], body)
    structured_page_snapshot = dict(page)
    page["perception"] = {
        "structuredPage": structured_page_snapshot,
        "highSignalPage": perception_result["highSignalPage"],
        "perceptionDigest": perception_result["perceptionDigest"],
        "sourceMap": perception_result["sourceMap"],
        "qualityReport": perception_result["qualityReport"],
        "candidateExtraction": perception_result.get("candidateExtraction"),
    }
    page["highSignalPage"] = perception_result["highSignalPage"]
    page["perceptionDigest"] = perception_result["perceptionDigest"]
    page["sourceMap"] = perception_result["sourceMap"]
    page["qualityReport"] = perception_result["qualityReport"]
    page_id = page["page_id"]
    content_hash = page["content_hash"]
    session_store.set_active_page(session_id, page)
    persist_and_publish(
        agent_event(
            AgentEventType.PAGE_CONTEXT_RECEIVED,
            session_id=session_id,
            request_id=request_id,
            data={"page_id": page_id, "content_hash": content_hash, "url": page["url"]},
        )
    )
    return success(
        {
            "page_id": page_id,
            "content_hash": content_hash,
            "status": "accepted",
            "structuredPage": page,
            "highSignalPage": perception_result["highSignalPage"],
            "perceptionDigest": perception_result["perceptionDigest"],
            "sourceMap": perception_result["sourceMap"],
            "qualityReport": perception_result["qualityReport"],
            "perception": page["perception"],
        },
        request_id=request_id,
    )


@app.post("/v1/chat/stream")
async def chat_stream(request: Request):
    body = await request.json()
    request_id = body.get("request_id") or request.headers.get("x-request-id") or new_id("req_")
    session_id = resolve_chat_stream_session_id(body)
    if not isinstance(session_id, str) or not session_id.startswith("sess_"):
        err = agent_event(
            AgentEventType.ERROR,
            session_id=session_id or "sess_invalid",
            request_id=request_id,
            data={"code": ErrorCode.SESSION_NOT_FOUND.value, "message": "session_id is invalid"},
        )
        persist_and_publish(err)
        return StreamingResponse(sse([err]), media_type="text/event-stream")

    if not session_store.exists(session_id):
        err = agent_event(
            AgentEventType.ERROR,
            session_id=session_id,
            request_id=request_id,
            data={"code": ErrorCode.SESSION_NOT_FOUND.value, "message": "Session not found."},
        )
        persist_and_publish(err)
        return StreamingResponse(sse([err]), media_type="text/event-stream")

    message = str(body.get("message") or "")
    active_page = session_store.get_active_page(session_id)
    intent = detect_chat_intent(message, body)
    maybe_update_session_title(session_id, message, intent, active_page)
    settings_snapshot = settings_store.get_settings()
    profile_resolution = resolve_profile(settings_snapshot, body)
    deferred_intent = detect_deferred_intent(
        message,
        body.get("intentHint") if isinstance(body.get("intentHint"), str) else None,
        intent=intent,
        has_active_page=active_page is not None,
    )
    if deferred_intent:
        events = deferred_intent_events(session_id, request_id, deferred_intent)
        persist_turn_result(session_id, message, turn_result_from_events(events, status="deferred"))
        for event in events:
            persist_and_publish(event)
        return StreamingResponse(sse(events), media_type="text/event-stream")
    if profile_resolution.profile == "agent":
        events = agent_profile_preflight_events(session_id, request_id)
        persist_turn_result(session_id, message, turn_result_from_events(events, status="deferred"))
        for event in events:
            persist_and_publish(event)
        return StreamingResponse(sse(events), media_type="text/event-stream")
    context_strategy = resolve_context_strategy(intent, message)
    if context_strategy.type == "page_context" and body.get("autoContext") is True and active_page is None:
        err = page_context_auto_capture_event(session_id, request_id)
        persist_and_publish(err)
        return StreamingResponse(sse([err]), media_type="text/event-stream")
    if body.get("coreProvider") == "mock" and intent in {"summarize_page", "mindmap_page", "explain_selection", "page_qa"}:
        result = run_agentic_turn(
            {
                "sessionId": session_id,
                "requestId": request_id,
                "userMessage": message,
                "activePage": active_page,
                "recentMessages": normalize_recent_messages(session_store.get_session_record(session_id)),
                "budget": body.get("budget") if isinstance(body.get("budget"), dict) else {},
                "adapterRegistry": integration_adapter_registry(),
                "forceAdapterId": "fixture.denied" if is_high_risk_message(message) else body.get("forceAdapterId"),
            }
        )
        persist_turn_result(session_id, message, result)
        for event in result["events"]:
            persist_and_publish(event)
        return StreamingResponse(sse(result["events"]), media_type="text/event-stream")
    if is_explicit_core_provider_request(body):
        core_config_or_error = resolve_core_config(body, session_id=session_id, request_id=request_id)
        if isinstance(core_config_or_error, dict) and "provider" in core_config_or_error:
            result = await run_core_provider_turn_async(
                {
                    "sessionId": session_id,
                    "requestId": request_id,
                    "userMessage": message,
                    "activePage": active_page,
                    "recentMessages": normalize_recent_messages(session_store.get_session_record(session_id)),
                    "budget": body.get("budget") if isinstance(body.get("budget"), dict) else {},
                    "coreConfig": {**core_config_or_error, "mode": "reading" if active_page else "chat"},
                }
            )
            persist_turn_result(session_id, message, result)
            for event in result["events"]:
                persist_and_publish(event)
            return StreamingResponse(sse(result["events"]), media_type="text/event-stream")
        if isinstance(core_config_or_error, dict):
            err = core_config_or_error
            persist_and_publish(err)
            return StreamingResponse(sse([err]), media_type="text/event-stream")

    if should_use_agentic_tools(message, body, intent=intent, active_page=active_page):
        result = run_agentic_turn(
            {
                "sessionId": session_id,
                "requestId": request_id,
                "userMessage": message,
                "activePage": active_page,
                "recentMessages": normalize_recent_messages(session_store.get_session_record(session_id)),
                "budget": body.get("budget") if isinstance(body.get("budget"), dict) else {},
                "adapterRegistry": integration_adapter_registry(),
                "forceAdapterId": "fixture.denied" if is_high_risk_message(message) else body.get("forceAdapterId"),
            }
        )
        persist_turn_result(session_id, message, result)
        for event in result["events"]:
            persist_and_publish(event)
        return StreamingResponse(sse(result["events"]), media_type="text/event-stream")

    return StreamingResponse(sse(stream_llm_turn(session_id, request_id, message, active_page)), media_type="text/event-stream")


@app.get("/v1/sessions/{session_id}/trace")
def session_trace(session_id: str, request: Request, turn_id: str | None = None):
    events = event_store.list_by_session(session_id)
    if turn_id is not None:
        events = [event for event in events if event.get("turn_id") == turn_id]
    return success(
        {
            "session_id": session_id,
            "turn_id": turn_id,
            "events": events,
        },
        request_id=request.headers.get("x-request-id"),
    )


@app.get("/v1/agent/state")
def agent_state(request: Request):
    return success({"state": runtime_projection["state"]}, request_id=request.headers.get("x-request-id"))


@app.get("/v1/agent/state-machine/mermaid")
def state_machine_mermaid(request: Request):
    return success({"mermaid": mermaid_graph()}, request_id=request.headers.get("x-request-id"))


@app.get("/v1/knowledge/status")
def knowledge_status(request: Request):
    return success(knowledge_adapter.status(), request_id=request.headers.get("x-request-id"))


@app.get("/v1/knowledge/workspaces")
def knowledge_workspaces(request: Request):
    return success(knowledge_adapter.list_workspaces(), request_id=request.headers.get("x-request-id"))


@app.get("/v1/knowledge/sources")
def knowledge_sources(request: Request, workspaceId: str):
    return success(knowledge_adapter.list_sources(workspaceId), request_id=request.headers.get("x-request-id"))


@app.post("/v1/knowledge/sources")
async def knowledge_save_source(request: Request):
    idempotency_key = request.headers.get("Idempotency-Key")
    if not isinstance(idempotency_key, str) or len(idempotency_key) < 8:
        return JSONResponse(
            status_code=400,
            content=failure(
                ErrorCode.REQUEST_INVALID,
                "Idempotency-Key header is required for V2 knowledge source save.",
                request_id=request.headers.get("x-request-id"),
                details={"header": "Idempotency-Key"},
            ),
        )
    body = await request_json_or_empty(request)
    reject_local_candidate(body, idempotency_key)
    missing = [field for field in ["candidateId", "workspaceId", "sourceType", "createdAt"] if not body.get(field)]
    if missing:
        return JSONResponse(
            status_code=400,
            content=failure(
                ErrorCode.REQUEST_INVALID,
                "MemoryCandidate is missing required fields.",
                request_id=request.headers.get("x-request-id"),
                details={"missing": missing},
            ),
        )
    result = knowledge_adapter.save_source(body, idempotency_key=idempotency_key)
    return JSONResponse(
        status_code=202,
        content=success(result, request_id=request.headers.get("x-request-id")),
    )


@app.get("/v1/knowledge/sources/{sourceId}")
def knowledge_source(sourceId: str, request: Request):
    source = knowledge_adapter.get_source(sourceId)
    if source is None:
        return JSONResponse(
            status_code=404,
            content=failure(ErrorCode.ARTIFACT_NOT_FOUND, "Knowledge source not found.", request_id=request.headers.get("x-request-id")),
        )
    return success({"source": source}, request_id=request.headers.get("x-request-id"))


@app.get("/v1/knowledge/operations/{operationId}")
def knowledge_operation(operationId: str, request: Request):
    operation = knowledge_adapter.get_operation(operationId)
    if operation is None:
        return JSONResponse(
            status_code=404,
            content=failure(ErrorCode.ARTIFACT_NOT_FOUND, "Knowledge operation not found.", request_id=request.headers.get("x-request-id")),
        )
    return success({"operation": operation}, request_id=request.headers.get("x-request-id"))


@app.post("/v1/knowledge/query")
async def knowledge_query(request: Request):
    body = await request_json_or_empty(request)
    workspace_id = body.get("workspaceId")
    question = body.get("question")
    if not isinstance(workspace_id, str) or not isinstance(question, str) or not question.strip():
        return JSONResponse(
            status_code=400,
            content=failure(
                ErrorCode.REQUEST_INVALID,
                "workspaceId and question are required.",
                request_id=request.headers.get("x-request-id"),
            ),
        )
    source_ids = body.get("sourceIds") if isinstance(body.get("sourceIds"), list) else None
    return success(knowledge_adapter.query(workspace_id, question, source_ids), request_id=request.headers.get("x-request-id"))


@app.get("/v1/knowledge/graph")
def knowledge_graph(request: Request, workspaceId: str):
    return success(knowledge_adapter.graph(workspaceId), request_id=request.headers.get("x-request-id"))


@app.get("/v1/knowledge/source/{sourceId}/trace")
def knowledge_source_trace(sourceId: str, request: Request):
    trace = knowledge_adapter.trace(sourceId)
    if trace is None:
        return JSONResponse(
            status_code=404,
            content=failure(ErrorCode.ARTIFACT_NOT_FOUND, "Knowledge source not found.", request_id=request.headers.get("x-request-id")),
        )
    return success(trace, request_id=request.headers.get("x-request-id"))


@app.post("/v1/knowledge/permissions")
async def knowledge_grant_permission(request: Request):
    return JSONResponse(
        status_code=202,
        content=success(permission_service.grant(await request_json_or_empty(request)), request_id=request.headers.get("x-request-id")),
    )


@app.get("/v1/knowledge/permissions")
def knowledge_list_permissions(request: Request, workspaceId: str):
    return success(permission_service.list(workspaceId), request_id=request.headers.get("x-request-id"))


@app.post("/v1/knowledge/permissions/{permissionRootId}/scan")
async def knowledge_scan_permission(permissionRootId: str, request: Request):
    body = await request_json_or_empty(request)
    if set(body) != {"workspaceId"} or not isinstance(body["workspaceId"], str) or not body["workspaceId"]:
        raise PermissionFailure("invalid_request", 400)
    result = await run_in_threadpool(permission_service.scan, permissionRootId, body["workspaceId"])
    return success(result, request_id=request.headers.get("x-request-id"))


@app.post("/v1/knowledge/permissions/{permissionRootId}/imports")
async def knowledge_import_permission(permissionRootId: str, request: Request):
    result = await run_in_threadpool(permission_service.import_files, permissionRootId,
                                    await request_json_or_empty(request), request.headers.get("idempotency-key", ""))
    return JSONResponse(status_code=202, content=success(result, request_id=request.headers.get("x-request-id")))


@app.delete("/v1/knowledge/permissions/{permissionRootId}")
def knowledge_revoke_permission(permissionRootId: str, request: Request):
    result = permission_service.revoke(permissionRootId)
    return JSONResponse(status_code=202, content=success(result, request_id=request.headers.get("x-request-id")))


@app.post("/v1/knowledge/sources/{sourceId}/forget")
async def knowledge_forget_source(sourceId: str, request: Request):
    body = await request_json_or_empty(request)
    validate_forget_input(body)
    result = knowledge_adapter.forget_source(sourceId, body)
    if result is None:
        return JSONResponse(
            status_code=404,
            content=failure(ErrorCode.ARTIFACT_NOT_FOUND, "Knowledge source not found.", request_id=request.headers.get("x-request-id")),
        )
    return JSONResponse(status_code=202, content=success(result, request_id=request.headers.get("x-request-id")))


@app.post("/v3/knowledge/drafts")
async def v3_knowledge_create_draft(request: Request):
    auth_error = authenticate_vision_request(request)
    if auth_error is not None:
        return auth_error
    draft = knowledge_v3_store.create_draft(await request_json_or_empty(request))
    return JSONResponse(status_code=201, content=success({"draft": draft}, request_id=request.headers.get("x-request-id")))


@app.get("/v3/knowledge/drafts/{draftId}")
def v3_knowledge_get_draft(draftId: str, request: Request):
    auth_error = authenticate_vision_request(request)
    if auth_error is not None:
        return auth_error
    return success({"draft": knowledge_v3_store.get_draft(draftId)}, request_id=request.headers.get("x-request-id"))


@app.patch("/v3/knowledge/drafts/{draftId}")
async def v3_knowledge_update_draft(draftId: str, request: Request):
    auth_error = authenticate_vision_request(request)
    if auth_error is not None:
        return auth_error
    draft = knowledge_v3_store.update_draft(draftId, await request_json_or_empty(request))
    return success({"draft": draft}, request_id=request.headers.get("x-request-id"))


@app.post("/v3/knowledge/drafts/{draftId}/cancel")
def v3_knowledge_cancel_draft(draftId: str, request: Request):
    auth_error = authenticate_vision_request(request)
    if auth_error is not None:
        return auth_error
    return success({"draft": knowledge_v3_store.cancel_draft(draftId)}, request_id=request.headers.get("x-request-id"))


@app.post("/v3/knowledge/drafts/{draftId}/save")
def v3_knowledge_save_draft(draftId: str, request: Request):
    auth_error = authenticate_vision_request(request)
    if auth_error is not None:
        return auth_error
    return success(knowledge_v3_store.save_draft(draftId), request_id=request.headers.get("x-request-id"))


@app.get("/v3/knowledge/items")
def v3_knowledge_list_items(request: Request, sort: str = "updated_desc"):
    auth_error = authenticate_vision_request(request)
    if auth_error is not None:
        return auth_error
    return success({"items": knowledge_v3_store.list_items(sort=sort)}, request_id=request.headers.get("x-request-id"))


@app.get("/v3/knowledge/items/{itemId}")
def v3_knowledge_get_item(itemId: str, request: Request):
    auth_error = authenticate_vision_request(request)
    if auth_error is not None:
        return auth_error
    return success({"item": knowledge_v3_store.get_item(itemId)}, request_id=request.headers.get("x-request-id"))


@app.patch("/v3/knowledge/items/{itemId}")
async def v3_knowledge_update_item(itemId: str, request: Request):
    auth_error = authenticate_vision_request(request)
    if auth_error is not None:
        return auth_error
    item = knowledge_v3_store.update_item(itemId, await request_json_or_empty(request))
    return success({"item": item}, request_id=request.headers.get("x-request-id"))


@app.delete("/v3/knowledge/items/{itemId}")
def v3_knowledge_delete_item(itemId: str, request: Request):
    auth_error = authenticate_vision_request(request)
    if auth_error is not None:
        return auth_error
    return success(knowledge_v3_store.delete_item(itemId), request_id=request.headers.get("x-request-id"))


@app.post("/v2/runtime/evidence")
async def v2_runtime_evidence(request: Request):
    body = await request.json()
    try:
        result = run_controlled_runtime_evidence(v2_artifact_store, body, source="http")
    except SchemaValidationError as exc:
        return JSONResponse(
            status_code=400,
            content=failure(
                ErrorCode.SCHEMA_VALIDATION_FAILED,
                str(exc),
                request_id=request.headers.get("x-request-id"),
                details={"path": exc.path},
            ),
        )
    return success(
        {
            "status": "accepted" if result["ok"] else "denied_or_failed",
            "artifact": result["artifact"],
        },
        request_id=request.headers.get("x-request-id"),
    )


@app.get("/v2/artifacts/{artifact_id}")
def v2_get_artifact(artifact_id: str, request: Request):
    artifact = v2_artifact_store.get(artifact_id)
    if not artifact:
        return JSONResponse(
            status_code=404,
            content=failure(ErrorCode.ARTIFACT_NOT_FOUND, "V2 artifact not found.", request_id=request.headers.get("x-request-id")),
        )
    return success({"artifact": artifact}, request_id=request.headers.get("x-request-id"))


@app.post("/v2/snapshots/diff")
async def v2_snapshot_diff(request: Request):
    body = await request.json()
    try:
        result = compute_snapshot_diff(v2_artifact_store, body, source="http")
    except SchemaValidationError as exc:
        return JSONResponse(
            status_code=400,
            content=failure(
                ErrorCode.SCHEMA_VALIDATION_FAILED,
                str(exc),
                request_id=request.headers.get("x-request-id"),
                details={"path": exc.path},
            ),
        )
    return success(result, request_id=request.headers.get("x-request-id"))


@app.post("/v2/workbench")
async def v2_workbench(request: Request):
    body = await request.json()
    try:
        result = build_workbench(v2_artifact_store, body, source="http")
    except SchemaValidationError as exc:
        return JSONResponse(
            status_code=400,
            content=failure(
                ErrorCode.SCHEMA_VALIDATION_FAILED,
                str(exc),
                request_id=request.headers.get("x-request-id"),
                details={"path": exc.path},
            ),
        )
    return success(result, request_id=request.headers.get("x-request-id"))


async def import_llm_provider_body(body: dict[str, Any], request: Request):
    provider_type = str(body.get("type") or body.get("providerType") or "").strip().lower()
    if provider_type not in {"deepseek", "minimax"}:
        return provider_failure_response(
            ProviderSettingsError("Select a supported provider before saving credentials.", code="provider_unsupported"),
            request,
        )
    try:
        provider = settings_store.import_provider({**body, "type": provider_type}, new_id("prov_"))
        return success({"provider": provider, "settings": settings_store.get_settings()}, request_id=request.headers.get("x-request-id"))
    except ProviderSettingsError as exc:
        return provider_failure_response(exc, request)


def provider_failure_response(exc: ProviderSettingsError, request: Request) -> JSONResponse:
    status_code = 404 if exc.code == "provider_missing" else 400
    error_code = ErrorCode.MODEL_UNAVAILABLE if exc.code.startswith("provider") else ErrorCode.REQUEST_INVALID
    return JSONResponse(
        status_code=status_code,
        content=failure(
            error_code,
            str(exc),
            request_id=request.headers.get("x-request-id"),
            recoverable=exc.recoverable,
            details={"code": exc.code},
        ),
    )


def asr_model_error_response(exc: AsrModelManagerError, request: Request) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status,
        content={
            "ok": False,
            "data": None,
            "error": {
                "code": exc.code,
                "message": str(exc),
                "recoverable": exc.status < 500,
                "details": {},
            },
            "request_id": request.headers.get("x-request-id") or new_id("req_"),
        },
    )


async def request_json_or_empty(request: Request) -> dict[str, Any]:
    try:
        body = await request.json()
    except Exception:
        return {}
    return body if isinstance(body, dict) else {}


def resolve_chat_stream_session_id(body: dict[str, Any]) -> str | None:
    session_id = body.get("session_id")
    if isinstance(session_id, str) and session_id:
        return session_id
    recent = session_store.get_recent_session()
    if recent:
        return str(recent["session_id"])
    session = session_store.create(new_id("sess_"), utc_now(), metadata={"source": "chat_stream", "profile": "chat"})
    return str(session["session_id"])


def normalize_session_title(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    title = value.strip()
    return title[:80] if title else None


def normalize_session_profile(value: Any) -> str:
    return value if value in {"chat", "agent"} else "chat"


def normalize_page_ref(value: Any) -> dict[str, Any] | None:
    if not isinstance(value, dict):
        return None
    url = value.get("url")
    title = value.get("title")
    domain = value.get("domain")
    if not isinstance(url, str) or not isinstance(title, str) or not isinstance(domain, str):
        return None
    return {
        "id": str(value.get("id") or value.get("page_id") or value.get("pageId") or new_id("page_ref_")),
        "url": url,
        "title": title,
        "domain": domain,
        "capturedAt": str(value.get("capturedAt") or value.get("captured_at") or utc_now()),
        **({"contentHash": value["contentHash"]} if isinstance(value.get("contentHash"), str) else {}),
        **({"contentHash": value["content_hash"]} if isinstance(value.get("content_hash"), str) else {}),
    }


def chat_session_summary(record: dict[str, Any]) -> dict[str, Any]:
    metadata = record.get("metadata") if isinstance(record.get("metadata"), dict) else {}
    page_ref = metadata.get("pageRef") if isinstance(metadata.get("pageRef"), dict) else None
    active_page = record.get("active_page") if isinstance(record.get("active_page"), dict) else None
    if not page_ref and active_page:
        page_ref = {
            "id": active_page.get("page_id"),
            "url": active_page.get("url"),
            "title": active_page.get("title"),
            "domain": active_page.get("domain"),
            "capturedAt": active_page.get("captured_at"),
            "contentHash": active_page.get("content_hash"),
        }
    message_count = metadata.get("messageCount")
    if not isinstance(message_count, int):
        messages = record.get("messages")
        message_count = len(messages) if isinstance(messages, list) else 0
    return {
        "id": record.get("session_id"),
        "title": metadata.get("title") or "新会话",
        "profile": metadata.get("profile") if metadata.get("profile") in {"chat", "agent"} else "chat",
        "createdAt": record.get("created_at"),
        "updatedAt": record.get("updated_at"),
        "lastMessageAt": metadata.get("lastMessageAt"),
        "pageRef": page_ref,
        "messageCount": message_count,
        "archived": bool(metadata.get("archived")),
        "lastMessageExcerpt": metadata.get("lastMessageExcerpt"),
        "hasArtifacts": bool(metadata.get("hasArtifacts")),
    }


def chat_message_records(record: dict[str, Any]) -> list[dict[str, Any]]:
    artifacts_by_turn: dict[str, list[str]] = {}
    for artifact in record.get("artifacts", []):
        if not isinstance(artifact, dict):
            continue
        turn_id = artifact.get("turnId")
        artifact_id = artifact.get("artifactId")
        if isinstance(turn_id, str) and isinstance(artifact_id, str):
            artifacts_by_turn.setdefault(turn_id, []).append(artifact_id)
    messages = record.get("messages") if isinstance(record.get("messages"), list) else []
    normalized: list[dict[str, Any]] = []
    for message in messages:
        if not isinstance(message, dict):
            continue
        metadata = message.get("metadata") if isinstance(message.get("metadata"), dict) else {}
        turn_id = message.get("turn_id")
        normalized.append(
            {
                "id": message.get("message_id"),
                "sessionId": message.get("session_id") or record.get("session_id"),
                "turnId": turn_id,
                "role": message.get("role"),
                "kind": metadata.get("kind") or "normal",
                "content": message.get("content") or "",
                "createdAt": message.get("created_at"),
                "artifactIds": artifacts_by_turn.get(turn_id, []),
                "pageContextId": metadata.get("pageContextId"),
            }
        )
    return normalized


def maybe_update_session_title(session_id: str, user_message: str, intent: str, active_page: dict[str, Any] | None) -> None:
    record = session_store.get_session_record(session_id)
    if not record:
        return
    metadata = record.get("metadata") if isinstance(record.get("metadata"), dict) else {}
    if metadata.get("title") not in {None, "", "新会话"}:
        return
    title = title_for_first_message(user_message, intent, active_page)
    session_store.update_session(session_id, title=title)


def title_for_first_message(user_message: str, intent: str, active_page: dict[str, Any] | None) -> str:
    page_title = active_page.get("title") if isinstance(active_page, dict) else None
    if intent == "summarize_page" and isinstance(page_title, str) and page_title:
        return f"总结：{page_title}"[:80]
    if intent == "mindmap_page" and isinstance(page_title, str) and page_title:
        return f"Mindmap：{page_title}"[:80]
    trimmed = user_message.strip()
    return trimmed[:20] if trimmed else "新会话"


def stream_llm_turn(session_id: str, request_id: str, user_message: str, active_page: dict[str, Any] | None) -> Iterable[dict[str, Any]]:
    turn_id = new_id("turn_")
    response_text = ""
    try:
        provider = provider_registry.get_default_provider()
        for chunk in provider.stream_chat(user_message, page_context=active_page):
            response_text += chunk
            yield persist_and_publish(
                agent_event(
                    AgentEventType.RESPONSE_DELTA,
                    session_id=session_id,
                    turn_id=turn_id,
                    request_id=request_id,
                    data={"text": chunk},
                )
            )
        persist_llm_messages(session_id, turn_id, user_message, response_text)
        yield persist_and_publish(
            agent_event(
                AgentEventType.RESPONSE_DONE,
                session_id=session_id,
                turn_id=turn_id,
                request_id=request_id,
                data={"status": "done"},
            )
        )
    except ProviderSettingsError as exc:
        yield persist_and_publish(provider_error_event(session_id, turn_id, request_id, exc.code, str(exc), exc.recoverable))
    except RuntimeError as exc:
        yield persist_and_publish(provider_error_event(session_id, turn_id, request_id, "provider_call_failed", str(exc), True))


def provider_error_event(session_id: str, turn_id: str, request_id: str, code: str, message: str, recoverable: bool) -> dict[str, Any]:
    return agent_event(
        AgentEventType.ERROR,
        session_id=session_id,
        turn_id=turn_id,
        request_id=request_id,
        data={"code": code, "message": message, "recoverable": recoverable},
    )


def page_context_auto_capture_event(session_id: str, request_id: str) -> dict[str, Any]:
    return agent_event(
        AgentEventType.ERROR,
        session_id=session_id,
        request_id=request_id,
        data={
            "code": "page_context_auto_capture_required",
            "message": "需要读取当前页面后继续。",
            "recoverable": True,
            "action": "capture_page_and_retry",
        },
    )


def deferred_intent_events(session_id: str, request_id: str, intent: str) -> list[dict[str, Any]]:
    turn_id = new_id("turn_")
    trace_id = new_id("trace_")
    return [
        agent_event(
            AgentEventType.INTENT_DETECTED,
            session_id=session_id,
            turn_id=turn_id,
            trace_id=trace_id,
            request_id=request_id,
            data={"provider": "runtime_profile", "adapter_id": intent, "confidence": 1.0, "status": "deferred"},
        ),
        agent_event(
            AgentEventType.STATE_TRANSITION,
            session_id=session_id,
            turn_id=turn_id,
            trace_id=trace_id,
            request_id=request_id,
            data={"from": "intent_detecting", "to": "capability_boundary", "reason": intent},
        ),
        agent_event(
            AgentEventType.RESPONSE_DELTA,
            session_id=session_id,
            turn_id=turn_id,
            trace_id=trace_id,
            request_id=request_id,
            data={"text": DEFERRED_MESSAGE},
        ),
        agent_event(
            AgentEventType.RESPONSE_DONE,
            session_id=session_id,
            turn_id=turn_id,
            trace_id=trace_id,
            request_id=request_id,
            data={"status": "done"},
        ),
    ]


def agent_profile_preflight_events(session_id: str, request_id: str) -> list[dict[str, Any]]:
    turn_id = new_id("turn_")
    trace_id = new_id("trace_")
    message = "Agent 模式会在后续版本支持工具和长任务。当前暂未开放天气查询、实时搜索、Deep Research、PPT 生成、Code Task、本地文件和命令工具。你仍可继续使用 Chat。"
    return [
        agent_event(
            AgentEventType.INTENT_DETECTED,
            session_id=session_id,
            turn_id=turn_id,
            trace_id=trace_id,
            request_id=request_id,
            data={"provider": "runtime_profile", "adapter_id": "agent_preflight", "confidence": 1.0, "status": "deferred"},
        ),
        agent_event(
            AgentEventType.STATE_TRANSITION,
            session_id=session_id,
            turn_id=turn_id,
            trace_id=trace_id,
            request_id=request_id,
            data={"from": "agent_checking", "to": "agent_unavailable", "reason": "agent_deferred"},
        ),
        agent_event(
            AgentEventType.RESPONSE_DELTA,
            session_id=session_id,
            turn_id=turn_id,
            trace_id=trace_id,
            request_id=request_id,
            data={"text": message},
        ),
        agent_event(
            AgentEventType.RESPONSE_DONE,
            session_id=session_id,
            turn_id=turn_id,
            trace_id=trace_id,
            request_id=request_id,
            data={"status": "done"},
        ),
    ]


def turn_result_from_events(events: list[dict[str, Any]], status: str) -> dict[str, Any]:
    first = events[0] if events else {}
    return {
        "turnId": first.get("turn_id") or new_id("turn_"),
        "traceId": first.get("trace_id") or new_id("trace_"),
        "requestId": first.get("request_id") or new_id("req_"),
        "status": status,
        "events": events,
        "artifacts": [],
        "toolCalls": [],
        "state": "done" if status == "done" else status,
    }


def persist_llm_messages(session_id: str, turn_id: str, user_message: str, assistant_message: str) -> None:
    now = utc_now()
    session_store.add_message(
        session_id,
        {
            "message_id": new_id("msg_"),
            "turn_id": turn_id,
            "role": "user",
            "content": user_message,
            "created_at": now,
            "metadata": {"source": "typed"},
        },
    )
    session_store.add_message(
        session_id,
        {
            "message_id": new_id("msg_"),
            "turn_id": turn_id,
            "role": "assistant",
            "content": assistant_message,
            "created_at": now,
            "metadata": {"source": "llm_direct"},
        },
    )


def detect_chat_intent(message: str, body: dict[str, Any]) -> str:
    hint = body.get("intentHint")
    if isinstance(hint, str) and hint:
        return hint
    lowered = message.lower()
    if any(keyword in lowered for keyword in ["mindmap", "思维导图", "脑图", "mermaid"]):
        return "mindmap_page"
    if any(keyword in lowered for keyword in ["总结", "summary", "summarize"]):
        return "summarize_page"
    if any(keyword in lowered for keyword in ["解释选区", "解释选中", "selection", "selected text"]):
        return "explain_selection"
    if any(keyword in lowered for keyword in ["当前页面", "这个页面", "这页", "这篇", "这篇文章", "这段", "上面内容", "文章"]):
        return "page_qa"
    if any(keyword in lowered for keyword in ["改写", "rewrite", "润色"]):
        return "rewrite"
    return "general_chat"


def intent_requires_page_context(intent: str, message: str) -> bool:
    if intent in {"page_qa", "summarize_page", "mindmap_page", "explain_selection"}:
        return True
    lowered = message.lower()
    return any(keyword in lowered for keyword in ["当前页面", "这个页面", "这页", "这篇", "这篇文章", "这段", "上面内容"])


def should_use_agentic_tools(message: str, body: dict[str, Any], *, intent: str | None = None, active_page: dict[str, Any] | None = None) -> bool:
    lowered = message.lower()
    if is_high_risk_message(message):
        return True
    if isinstance(body.get("budget"), dict) or body.get("forceAdapterId"):
        return True
    selected_intent = intent or detect_chat_intent(message, body)
    if selected_intent in {"summarize_page", "mindmap_page", "explain_selection", "page_qa"}:
        return True
    return active_page is not None and any(keyword in lowered for keyword in ["什么", "为什么", "如何", "how", "what", "why", "?"])


def is_explicit_core_provider_request(body: dict[str, Any]) -> bool:
    return body.get("coreProvider") in {"mock", "llm_direct", "piagent"}


def resolve_core_config(body: dict[str, Any], *, session_id: str, request_id: str) -> dict[str, Any] | None:
    try:
        selected = settings_store.resolve_chat_provider(body)
        core_provider = selected.get("coreProvider") or os.environ.get("NAVIA_CORE_PROVIDER")
        if core_provider not in {"mock", "llm_direct", "piagent"}:
            return None
        config: dict[str, Any] = {"provider": core_provider}
        if core_provider in {"llm_direct", "piagent"}:
            provider = settings_store.get_llm_provider_for_chat(
                selected.get("llmProviderId"),
                selected.get("model"),
                include_secret=True,
            )
            config["llmProviderId"] = provider["id"]
            config["model"] = provider["selectedModel"]
            config["options"] = {"modelProvider": model_provider_payload(provider)}
        return config
    except ProviderSettingsError as exc:
        return provider_error_event(session_id, new_id("turn_"), request_id, exc.code, str(exc), exc.recoverable)


def model_provider_payload(provider: dict[str, Any]) -> dict[str, Any]:
    return {
        "type": provider["type"],
        "baseUrl": provider["baseUrl"],
        "model": provider["selectedModel"],
        "apiKey": provider.get("apiKey"),
        "apiKeyRef": provider.get("apiKeyRef"),
        "capabilities": {
            "streaming": True,
            "toolCalls": False,
            "jsonOutput": True,
            "reasoning": provider["selectedModel"] in {"deepseek-v4-pro", "deepseek-reasoner"},
        },
    }


def page_reading_input(session_id: str, body: dict[str, Any]) -> dict[str, Any]:
    return {
        "sessionId": session_id,
        "pageId": body.get("page_id") or body.get("pageId"),
        "url": body["url"],
        "title": body["title"],
        "domain": body["domain"],
        "capturedAt": body.get("captured_at") or body.get("capturedAt") or utc_now(),
        "headings": body.get("headings", []),
        "selectedText": body.get("selected_text") or body.get("selectedText"),
        "visibleText": body.get("visible_text") or body.get("visibleText"),
        "cleanedText": body.get("cleaned_text") or body.get("cleanedText") or body.get("visible_text") or body.get("visibleText") or "",
        "html": body.get("html"),
        "metadata": body.get("metadata", {}),
        "dom_signals": body.get("dom_signals") or body.get("domSignals") or {},
    }


def with_legacy_page_aliases(page: dict[str, Any], body: dict[str, Any]) -> dict[str, Any]:
    page_id = str(page["pageId"])
    content_hash = str(page["contentHash"])
    captured_at = str(page["capturedAt"])
    chunks = []
    for chunk in page.get("chunks", []):
        if isinstance(chunk, dict):
            chunks.append(
                {
                    **chunk,
                    "chunk_id": chunk.get("chunkId"),
                    "page_id": chunk.get("pageId"),
                    "heading_path": chunk.get("headingPath", []),
                    "token_estimate": chunk.get("tokenEstimate"),
                }
            )
    return {
        **page,
        "page_id": page_id,
        "session_id": page.get("sessionId"),
        "tab_id": body.get("tab_id"),
        "content_hash": content_hash,
        "captured_at": captured_at,
        "selected_text": body.get("selected_text"),
        "visible_text": body.get("visible_text"),
        "cleaned_text": body.get("cleaned_text") or body.get("visible_text") or "",
        "headings": body.get("headings", []),
        "chunks": chunks,
    }


def normalize_recent_messages(record: dict[str, Any] | None) -> list[dict[str, Any]]:
    if not record:
        return []
    messages = record.get("messages") if isinstance(record.get("messages"), list) else []
    return [
        {
            "messageId": message.get("message_id"),
            "role": message.get("role"),
            "content": message.get("content"),
            "turnId": message.get("turn_id"),
        }
        for message in messages[-12:]
        if isinstance(message, dict)
    ]


def is_high_risk_message(message: str) -> bool:
    lowered = message.lower()
    return any(token in lowered for token in ["read_local_file", "/etc/passwd", "本地文件", "shell", "browser automation"])


def persist_turn_result(session_id: str, user_message: str, result: dict[str, Any]) -> None:
    turn_id = str(result["turnId"])
    trace_id = str(result["traceId"])
    request_id = str(result["requestId"])
    session_store.add_message(
        session_id,
        {
            "message_id": new_id("msg_"),
            "session_id": session_id,
            "turn_id": turn_id,
            "role": "user",
            "content": user_message,
            "created_at": utc_now(),
            "metadata": {"request_id": request_id, "trace_id": trace_id},
        },
    )
    assistant_text = "".join(
        str(event.get("data", {}).get("text") or "")
        for event in result.get("events", [])
        if isinstance(event, dict) and event.get("type") == AgentEventType.RESPONSE_DELTA.value
    )
    session_store.add_message(
        session_id,
        {
            "message_id": new_id("msg_"),
            "session_id": session_id,
            "turn_id": turn_id,
            "role": "assistant",
            "content": assistant_text,
            "created_at": utc_now(),
            "metadata": {"request_id": request_id, "trace_id": trace_id},
        },
    )
    for tool_result in result.get("toolResults", []):
        if not isinstance(tool_result, dict):
            continue
        session_store.add_tool_call(
            session_id,
            {
                "tool_call_id": tool_result["tool_call_id"],
                "session_id": session_id,
                "turn_id": turn_id,
                "tool_name": tool_result["tool_name"],
                "status": tool_result["status"],
                "created_at": utc_now(),
                "tool_result": tool_result,
            },
        )
        session_store.add_budget_entry(
            session_id,
            {
                "session_id": session_id,
                "turn_id": turn_id,
                "tool_call_id": tool_result["tool_call_id"],
                "created_at": utc_now(),
                "status": tool_result["status"],
                "budget_cost": tool_result.get("budget_cost", {}),
            },
        )
    for artifact in result.get("artifacts", []):
        if isinstance(artifact, dict):
            session_store.add_artifact(session_id, artifact)
    if assistant_text:
        session_store.upsert_checkpoint(
            session_id,
            {
                "checkpoint_id": new_id("ckpt_"),
                "session_id": session_id,
                "turn_id": turn_id,
                "created_at": utc_now(),
                "summary": assistant_text[:240],
                "metadata": {"request_id": request_id, "trace_id": trace_id, "strategy": "latest_turn_summary"},
            },
        )


def integration_adapter_registry() -> AdapterRegistry:
    registry = default_adapter_registry()
    registry.register(
        {
            "adapterId": "mindmap.generate",
            "name": "Generate Mindmap",
            "kind": "internal_tool",
            "capability": "mindmap_generation",
            "requiredContext": ["activePage"],
            "riskLevel": "safe",
            "budgetHint": {
                "model_calls": 0,
                "tool_calls": 1,
                "input_tokens": 0,
                "output_tokens": 0,
                "context_bytes": 0,
                "runtime_ms": 1,
            },
        },
        c_mindmap_adapter,
    )
    return registry


def c_mindmap_adapter(invocation: dict[str, Any]) -> dict[str, Any]:
    page = invocation.get("input", {}).get("activePage")
    page_record = page if isinstance(page, dict) else {}
    perception = page_record.get("perception") if isinstance(page_record.get("perception"), dict) else {}
    perception_digest = perception.get("perceptionDigest") or page_record.get("perceptionDigest")
    source_map = perception.get("sourceMap") or page_record.get("sourceMap")
    quality_report = perception.get("qualityReport") or page_record.get("qualityReport")
    result = generate_mindmap_payload(
        {
            "sessionId": invocation["sessionId"],
            "turnId": invocation["turnId"],
            "toolCallId": invocation["toolCallId"],
            "structuredPage": page,
            "perceptionDigest": perception_digest,
            "sourceMap": source_map,
            "qualityReport": quality_report,
        }
    )
    if not result["ok"]:
        return {
            "adapterId": invocation["adapterId"],
            "toolCallId": invocation["toolCallId"],
            "status": "failed",
            "content": {},
            "artifacts": [],
            "budgetCost": {
                "model_calls": 0,
                "tool_calls": 1,
                "input_tokens": 0,
                "output_tokens": 0,
                "context_bytes": 0,
                "runtime_ms": 1,
            },
            "warnings": [],
            "error": result["error"],
        }
    artifact = {
        "artifactId": new_id("art_"),
        "sessionId": invocation["sessionId"],
        "turnId": invocation["turnId"],
        "toolCallId": invocation["toolCallId"],
        "type": "mindmap",
        "sourcePageId": result["sourcePageId"],
        "sourceChunkIds": result["sourceChunkIds"],
        "source": "page",
        "content": result["mermaidSource"],
        "metadata": result["metadata"],
        "createdAt": utc_now(),
    }
    return {
        "adapterId": invocation["adapterId"],
        "toolCallId": invocation["toolCallId"],
        "status": "succeeded",
        "content": {"answer": "已基于当前页面生成 Mermaid 思维导图。", "mermaid": result["mermaidSource"]},
        "artifacts": [artifact],
        "budgetCost": {
            "model_calls": 0,
            "tool_calls": 1,
            "input_tokens": 0,
            "output_tokens": max(1, len(str(result["mermaidSource"])) // 4),
            "context_bytes": 0,
            "runtime_ms": 1,
        },
        "warnings": result.get("warnings", []),
        "error": None,
    }


# ----------------------------------------------------------------------
# GC-B6AE: the versioned chapter display representation API
# ----------------------------------------------------------------------
#
# These routes are a NEW version family.  The existing /v1/media routes keep
# their exact bytes, their exact fields and their exact behaviour; a display
# frame is never mapped onto a semantic evidence id.


def media_display_error_response(error: DisplayOperationError, request: Request):
    """Return the public envelope of a display failure.

    Only the stable public code and the approved copy leave the Runtime: no
    path, no raw media, no credential and no arbitrary exception text.
    """

    response = JSONResponse(
        status_code=error.status,
        content={
            "ok": False,
            "data": None,
            "error": {
                "code": error.code,
                "message": "Display operation unavailable.",
                "recoverable": error.status < 500,
            },
            "request_id": request.headers.get("x-request-id"),
        },
    )
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.get("/v2/media/tasks/{task_id}/workspace")
def v2_media_workspace(task_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        workspace = media_display_service.workspace(task_id)
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)
    except DisplayOperationError as error:
        return media_display_error_response(error, request)
    response = JSONResponse(
        content=success({"workspace": workspace}, request_id=request.headers.get("x-request-id"))
    )
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.get("/v2/media/tasks/{task_id}/semantic-generations/{generation_id}/derivative")
def v2_media_semantic_derivative(task_id: str, generation_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        payload = media_display_service.derivative_bytes(task_id, generation_id)
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)
    except DisplayOperationError as error:
        return media_display_error_response(error, request)
    response = Response(content=payload, media_type="application/json")
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["ETag"] = '"' + hashlib.sha256(payload).hexdigest() + '"'
    return response


@app.post("/v2/media/tasks/{task_id}/display-representations")
async def v2_media_display_representations(
    task_id: str, request: Request, background_tasks: BackgroundTasks
):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        body = display_strict_json_loads((await request.body()).decode("utf-8"))
    except Exception:
        return media_display_error_response(
            DisplayOperationError("DISPLAY_REQUEST_INVALID", "The request body is not valid JSON.", status=400),
            request,
        )
    semantic_generation_id = ""
    policy_id = ""
    if isinstance(body, dict):
        expected = body.get("expected")
        if isinstance(expected, dict):
            semantic_generation_id = str(expected.get("semanticGenerationId") or "")
        policy_id = str(body.get("policyId") or "")
    existing = (
        media_display_service.existing_operation(task_id, semantic_generation_id, policy_id)
        if semantic_generation_id and policy_id
        else None
    )
    try:
        operation = media_display_service.request(task_id, body)
    except DisplayContractError:
        return media_display_error_response(
            DisplayOperationError("DISPLAY_REQUEST_INVALID", "The display request is invalid.", status=400), request
        )
    except DisplayOperationError as error:
        return media_display_error_response(error, request)
    except MediaTaskStoreError as error:
        return media_outline_error_response(error, request)
    if existing is None:
        background_tasks.add_task(
            media_display_service.execute, task_id, operation["operationId"]
        )
        status_code = 202
    else:
        status_code = 200
    response = JSONResponse(
        status_code=status_code,
        content=success({"operation": operation}, request_id=request.headers.get("x-request-id")),
    )
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.get("/v2/media/tasks/{task_id}/display-operations/{operation_id}")
def v2_media_display_operation(task_id: str, operation_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    operation = media_display_service.operation(task_id, operation_id)
    if operation is None:
        return media_display_error_response(
            DisplayOperationError(
                "DISPLAY_OPERATION_NOT_FOUND", "The display operation was not found.", status=404
            ),
            request,
        )
    response = JSONResponse(
        content=success({"operation": operation}, request_id=request.headers.get("x-request-id"))
    )
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.delete("/v2/media/tasks/{task_id}/display-operations/{operation_id}")
def v2_media_cancel_display_operation(task_id: str, operation_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        operation = media_display_service.cancel(task_id, operation_id)
    except DisplayOperationError as error:
        return media_display_error_response(error, request)
    response = JSONResponse(
        content=success({"operation": operation}, request_id=request.headers.get("x-request-id"))
    )
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.get("/v2/media/tasks/{task_id}/display-generations/{generation_id}")
def v2_media_display_generation(task_id: str, generation_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        manifest = media_display_service.display_generation(task_id, generation_id)
    except DisplayOperationError as error:
        return media_display_error_response(error, request)
    response = JSONResponse(
        content=success({"manifest": manifest}, request_id=request.headers.get("x-request-id"))
    )
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["ETag"] = '"' + contracts_canonical_hash(manifest) + '"'
    return response


@app.get("/v2/media/tasks/{task_id}/display-generations/{generation_id}/frames/{frame_id}")
def v2_media_display_frame(task_id: str, generation_id: str, frame_id: str, request: Request):
    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    try:
        payload = media_display_service.frame_bytes(task_id, generation_id, frame_id)
    except DisplayOperationError as error:
        return media_display_error_response(error, request)
    response = Response(content=payload, media_type="image/png")
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["ETag"] = '"' + hashlib.sha256(payload).hexdigest() + '"'
    return response


_strict_graph_preview = None


def _concept_graph_provider_factory(recipient: dict[str, Any]) -> Any:
    """The ONE adapter instance of a PINNED concept graph recipient.

    The credentials are resolved from the PINNED registry owner and the
    SAME identity is used for the whole bounded operation: the settings
    selecting factory is never called again and the credential never enters
    the operation, the grant or a receipt.
    """

    provider_id = str(recipient.get("providerId") or "")
    if provider_id == "hpreview-deepseek-graph":
        return _strict_graph_preview.adapter(recipient) if _strict_graph_preview is not None else None
    endpoint_class = str(recipient.get("endpointClass") or "")
    if endpoint_class == "deepseek_strict_tool":
        configuration = settings_store.provider_credential_snapshot(provider_id)
        if configuration is None:
            raise MediaTaskStoreError(
                "CONCEPT_PROVIDER_UNAVAILABLE",
                "The pinned provider has no verified credential.",
                status=409,
            )
        # The SAME projection the synthesis owner uses: the settings owner
        # names the model with its DEFAULT MODEL, and the adapter reads the
        # model of the confirmed recipient.
        provider = DeepSeekStrictGroundedSynthesisProvider({
            "id": configuration["id"],
            "model": configuration["defaultModel"],
            "baseUrl": configuration["baseUrl"],
            "apiKey": configuration["apiKey"],
        })
    else:
        configuration = vision_provider_store.credential_snapshot(provider_id)
        if configuration is None:
            raise MediaTaskStoreError(
                "CONCEPT_PROVIDER_UNAVAILABLE",
                "The pinned provider has no verified credential.",
                status=409,
            )
        provider = MiniMaxGroundedSynthesisProvider(configuration)
    # The RESOLVED configuration must be the CONFIRMED one: the request
    # JSON uses the pinned model and the HTTP uses the resolved endpoint,
    # so a drifted configuration would send a different call than the one
    # that was confirmed.
    resolved = recipient_snapshot(provider)
    if str(resolved.get("providerConfigSha256") or "") != str(
        recipient.get("providerConfigSha256") or ""
    ):
        raise MediaTaskStoreError(
            "CONCEPT_PROVIDER_IDENTITY_DRIFT",
            "The resolved provider configuration differs from the confirmed one.",
            status=409,
        )
    return provider


def _concept_graph_recipient_configuration(recipient: dict[str, Any]) -> dict[str, Any] | None:
    """The METADATA ONLY configuration of the pinned recipient.

    It never touches the credential store: the discovery compares the
    PINNED recipient with the CURRENT configuration of the provider
    without reading a key, and an unverified or a drifted provider is
    never reported as usable.
    """

    provider_id = str(recipient.get("providerId") or "")
    if provider_id == "hpreview-deepseek-graph":
        return _strict_graph_preview.configuration(recipient) if _strict_graph_preview is not None else None
    pinned_endpoint_class = str(recipient.get("endpointClass") or "")
    if pinned_endpoint_class == "deepseek_strict_tool":
        configuration = settings_store.verified_configuration(provider_id)
        if configuration is None:
            return None
        model_id = str(configuration.get("defaultModel") or "")
        base_url = str(configuration.get("baseUrl") or "")
        adapter_kind = ""
        endpoint_class = "deepseek_strict_tool"
        structure_mode = "deepseek_beta_strict_tool_v1"
    else:
        configuration = vision_provider_store.verified_configuration(provider_id)
        if configuration is None:
            return None
        model_id = str(configuration.get("model") or "")
        base_url = str(configuration.get("baseUrl") or "")
        adapter_kind = str(configuration.get("adapterKind") or "")
        endpoint_class = adapter_kind or "minimax_chat_completions"
        structure_mode = "openai_chat_object"
    return {
        "providerId": provider_id,
        "modelId": model_id,
        "endpointClass": endpoint_class,
        "structureMode": structure_mode,
        "endpointOrigin": recipient_origin(base_url),
        "providerConfigSha256": recipient_config_sha256(
            provider_id,
            model_id,
            endpoint_class,
            structure_mode,
            adapter_kind,
            base_url,
        ),
    }


# GC-C3: the concept graph owner.  It publishes a SEPARATE immutable graph
# that is bound to the unchanged semantic bytes and to the SHARED outbound
# allowance of the task.
media_concept_graph_service = ConceptGraphService(
    store=media_outline_task_store,
    private_root=default_media_task_root() / "product-evidence",
    storage_accountant=media_display_storage,
    comprehension=media_comprehension_service,
    registered_policies=dict(REGISTERED_ADAPTER_POLICIES),
    provider_factory=_concept_graph_provider_factory,
    configuration_factory=_concept_graph_recipient_configuration,
)


async def _start_strict_graph_preview_channel() -> None:
    global _strict_graph_preview
    scope = os.environ.get("NAVIA_PREVIEW_STRICT_GRAPH_SCOPE")
    if scope is None:
        return
    from navia_runtime.modules.media_companion.comprehension.strict_graph_preview import StrictGraphPreview

    preview = StrictGraphPreview(scope, media_concept_graph_service, media_outline_task_store)
    preview.start(3, parent_pid=os.getppid())
    _strict_graph_preview = preview


app.router.on_startup.append(_start_strict_graph_preview_channel)

#: The bounded body of ONE C3 request.  The request carries a confirmation
#: and a bounded layout snapshot, never an unbounded payload.
MAX_CONCEPT_REQUEST_BYTES = 65_536


async def _bounded_concept_body(request: Request, *, code: str) -> bytes:
    """The BOUNDED body of ONE concept request.

    The body is read WHILE it arrives and the cap is enforced during
    the read: an oversized body is refused without ever being
    materialised, and the cap itself never changes.
    """

    chunks: list[bytes] = []
    total = 0
    async for chunk in request.stream():
        total += len(chunk)
        if total > MAX_CONCEPT_REQUEST_BYTES:
            raise ConceptGraphError(code, "the request body is too large", status=413)
        chunks.append(chunk)
    return b"".join(chunks)

# GC-C3: the POST MUTATOR cleanup of the C3 owned bytes.  A revoked task
# releases its owned bytes and its capacity when the mutator commits, and
# not only at the next startup.
media_outline_task_store.set_concept_cleanup_hook(
    lambda task_id: media_concept_graph_service.cleanup_revoked_task(task_id)
)


def media_concept_error_response(error: ConceptGraphError, request: Request):
    """Return the public envelope of a concept graph refusal.

    Only the stable public code, the approved copy and the recoverability
    leave the Runtime: no path, no evidence text, no credential and no
    arbitrary exception text.
    """

    response = JSONResponse(
        status_code=error.status,
        content={
            "ok": False,
            "data": None,
            "error": {
                "code": error.code,
                "message": "The concept graph is unavailable.",
                "recoverable": bool(error.recoverable),
                # The frozen error envelope carries an EXACT details object.
                # The public refusal never exposes a path, a body, a
                # credential or a stack, so the details stay empty.
                "details": {},
            },
            "request_id": request.headers.get("x-request-id"),
        },
    )
    response.headers["Cache-Control"] = "private, no-store"
    return response


def _concept_session_facts(request: Request):
    """The ISSUANCE AUDIT facts of the authenticated session.

    The facts never become a worker bearer lookup and they never carry the
    token itself.
    """

    try:
        session = companion_session_broker.authenticate(
            request.headers.get("authorization"), request.headers.get("origin")
        )
    except CompanionFailure as error:
        return None, companion_error_response(error, request.headers.get("origin"))
    facts = {
        "sessionBindingSha256": contracts_canonical_hash({
            "sessionId": str(session.get("sessionId") or ""),
            "runtimeInstanceId": str(session.get("runtimeInstanceId") or ""),
            "extensionOriginSha256": str(session.get("extensionOriginSha256") or ""),
        })
    }
    return facts, None


@app.get("/v2/media/tasks/{task_id}/concept-representations")
def v2_media_concept_representations(task_id: str, request: Request):
    """The READ ONLY discovery of the current concept slot."""

    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied

    def _materialize(document: dict[str, Any], status_code: int) -> JSONResponse:
        """The REAL success envelope and the REAL response bytes.

        The bytes are constructed INSIDE the owner fence of the reply:
        the answer of the discovery is the answer of the fence and never
        a document that is rebuilt after it ended.
        """

        return JSONResponse(
            status_code=status_code,
            content=success(
                {"status": document}, request_id=request.headers.get("x-request-id")
            ),
        )

    try:
        response = media_concept_graph_service.current_status(
            task_id, response_materializer=_materialize
        )
    except ConceptGraphError as error:
        return media_concept_error_response(error, request)
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.post("/v2/media/tasks/{task_id}/concept-representations")
async def v2_media_concept_request(
    task_id: str, request: Request, background_tasks: BackgroundTasks
):
    """The ONLY creator of a concept graph."""

    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    if not companion_session_broker.is_exact_origin(request.headers.get("origin")):
        return media_concept_error_response(
            ConceptGraphError(
                "CONCEPT_REQUEST_INVALID", "the mutation needs the exact extension origin", status=403
            ),
            request,
        )
    facts, session_error = _concept_session_facts(request)
    if session_error is not None:
        return session_error
    try:
        raw = await _bounded_concept_body(request, code="CONCEPT_REQUEST_INVALID")
        body = display_strict_json_loads(raw.decode("utf-8"))
    except ConceptGraphError as error:
        return media_concept_error_response(error, request)
    except Exception:
        return media_concept_error_response(
            ConceptGraphError(
                "CONCEPT_REQUEST_INVALID", "the request body is not valid JSON", status=400
            ),
            request,
        )

    if _strict_graph_preview is not None and not _strict_graph_preview.consume_post(
        task_id, request.headers.get("x-navia-preview-graph-release"), body,
    ):
        return media_concept_error_response(
            ConceptGraphError("CONCEPT_CONFIRMATION_INVALID", "the preview graph release is invalid", status=403),
            request,
        )

    def _materialize(document: dict[str, Any], status_code: int) -> JSONResponse:
        """The REAL success envelope and the REAL response bytes.

        The bytes are constructed INSIDE the owner fence of the reply:
        the answer of the admission is the answer of the fence and never
        a document that is rebuilt after it ended.
        """

        return JSONResponse(
            status_code=status_code,
            content=success(
                {"operation": document}, request_id=request.headers.get("x-request-id")
            ),
        )

    try:
        (
            operation,
            created,
            provider,
            prepared,
            response,
        ) = media_concept_graph_service.request_generation(
            task_id, body, session_facts=facts or {}, response_materializer=_materialize
        )
    except ConceptGraphError as error:
        return media_concept_error_response(error, request)
    if created:
        try:
            background_tasks.add_task(
                media_concept_graph_service.execute,
                task_id,
                operation["operationId"],
                provider,
                prepared,
            )
        except Exception:
            # The REGISTRATION of the worker failed: the NEW claim is
            # DEFINITIVELY unscheduled and it is settled with the exact
            # owner compare and swap, so the slot is never stuck behind
            # an owner that will never run.
            media_concept_graph_service.settle_unscheduled_claim(
                task_id, str(operation["operationId"]), "CONCEPT_INTERNAL_FAILURE"
            )
            raise
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.get("/v2/media/tasks/{task_id}/concept-operations/{operation_id}")
def v2_media_concept_operation(task_id: str, operation_id: str, request: Request):
    """The state consistent read of ONE concept operation."""

    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    def _materialize(document: dict[str, Any], status_code: int) -> JSONResponse:
        """The REAL success envelope and the REAL response bytes.

        The bytes are constructed INSIDE the owner fence of the reply.
        """

        return JSONResponse(
            status_code=status_code,
            content=success(
                {"operation": document}, request_id=request.headers.get("x-request-id")
            ),
        )

    try:
        response = media_concept_graph_service.operation_read(
            task_id, operation_id, response_materializer=_materialize
        )
    except ConceptGraphError as error:
        return media_concept_error_response(error, request)
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.delete("/v2/media/tasks/{task_id}/concept-operations/{operation_id}")
async def v2_media_concept_cancel(task_id: str, operation_id: str, request: Request):
    """The cancellation of ONE pending concept operation."""

    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    if not companion_session_broker.is_exact_origin(request.headers.get("origin")):
        return media_concept_error_response(
            ConceptGraphError(
                "CONCEPT_REQUEST_INVALID", "the mutation needs the exact extension origin", status=403
            ),
            request,
        )
    def _materialize(document: dict[str, Any], status_code: int) -> JSONResponse:
        """The REAL success envelope and the REAL response bytes.

        The bytes are constructed INSIDE the owner fence of the reply.
        """

        return JSONResponse(
            status_code=status_code,
            content=success(
                {"operation": document}, request_id=request.headers.get("x-request-id")
            ),
        )

    try:
        response = await media_concept_graph_service.cancel_operation(
            task_id, operation_id, response_materializer=_materialize
        )
    except ConceptGraphError as error:
        return media_concept_error_response(error, request)
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.get("/v2/media/tasks/{task_id}/concept-generations/{generation_id}")
def v2_media_concept_generation(task_id: str, generation_id: str, request: Request):
    """The published concept graph and its verified artifact byte digest."""

    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    def _materialize(document: dict[str, Any], status_code: int) -> JSONResponse:
        """The REAL success envelope and the REAL response bytes.

        The bytes are constructed INSIDE the owner fence of the reply.
        """

        return JSONResponse(
            status_code=status_code,
            content=success(document, request_id=request.headers.get("x-request-id")),
        )

    try:
        response = media_concept_graph_service.graph_document(
            task_id, generation_id, response_materializer=_materialize
        )
    except ConceptGraphError as error:
        return media_concept_error_response(error, request)
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.get("/v2/media/tasks/{task_id}/concept-generations/{generation_id}/layout")
def v2_media_concept_layout(task_id: str, generation_id: str, request: Request):
    """The saved layout of ONE generation, or an explicit absent answer."""

    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    def _materialize(document: dict[str, Any], status_code: int) -> JSONResponse:
        """The REAL success envelope and the REAL response bytes.

        The bytes are constructed INSIDE the owner fence of the reply.
        """

        return JSONResponse(
            status_code=status_code,
            content=success(
                {"layout": document}, request_id=request.headers.get("x-request-id")
            ),
        )

    try:
        response = media_concept_graph_service.layout_document(
            task_id, generation_id, response_materializer=_materialize
        )
    except ConceptGraphError as error:
        return media_concept_error_response(error, request)
    response.headers["Cache-Control"] = "private, no-store"
    return response
@app.patch("/v2/media/tasks/{task_id}/concept-generations/{generation_id}/layout")
async def v2_media_concept_save_layout(task_id: str, generation_id: str, request: Request):
    """The compare and swap of ONE generation bound layout."""

    denied = authenticate_media_outline_request(request)
    if denied is not None:
        return denied
    if not companion_session_broker.is_exact_origin(request.headers.get("origin")):
        return media_concept_error_response(
            ConceptGraphError(
                "CONCEPT_REQUEST_INVALID", "the mutation needs the exact extension origin", status=403
            ),
            request,
        )
    try:
        raw = await _bounded_concept_body(request, code="CONCEPT_LAYOUT_INVALID")
        body = display_strict_json_loads(raw.decode("utf-8"))
    except ConceptGraphError as error:
        return media_concept_error_response(error, request)
    except Exception:
        return media_concept_error_response(
            ConceptGraphError(
                "CONCEPT_LAYOUT_INVALID", "the request body is not valid JSON", status=400
            ),
            request,
        )
    def _materialize(document: dict[str, Any], status_code: int) -> JSONResponse:
        """The REAL success envelope and the REAL response bytes.

        The bytes are constructed INSIDE the final current response
        transaction of the owner, after the bounded read of the winner and
        before the save is completed and its owner is released.
        """

        return JSONResponse(
            status_code=status_code,
            content=success(
                {"layout": document}, request_id=request.headers.get("x-request-id")
            ),
        )

    try:
        response = media_concept_graph_service.save_layout(
            task_id, generation_id, body, response_materializer=_materialize
        )
    except ConceptGraphError as error:
        return media_concept_error_response(error, request)
    response.headers["Cache-Control"] = "private, no-store"
    return response
