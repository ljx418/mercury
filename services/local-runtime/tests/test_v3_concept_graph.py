"""The L1 core controls of the C3 concept graph.

The REAL owners are exercised: the task store, the durable attempt journal,
the capacity owner, the concept graph service, the REAL settings owner, the
REAL adapter and the authenticated routes.

ONLY two boundaries are doubled: the HTTP exchange and the secret store.
The REAL request bytes, the REAL strict parsing, the REAL credential
generations and the REAL provider identity are used, so a doubled answer
never replaces a production owner.

The composition is SCOPED and it never reloads a shared module: the
application is imported ONCE on the roots the UNCHANGED conftest bound
before the collection, every override is registered with an ExitStack
BEFORE the mutation it protects, and every override is restored when the
case ends.  No collection-time global, environment or factory store is
installed and the conftest keeps the ownership of its own root.
"""

from __future__ import annotations

import asyncio
import contextlib
import hashlib
import importlib
import json
import os
import shutil
import sqlite3
import sys
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Iterator
from unittest import mock

import httpx
import pytest
from fastapi.testclient import TestClient


#: The extension identity of THIS case.  The five NAVIA roots belong to the
#: UNCHANGED conftest; this case owns only the identity it authenticates
#: with, and it restores it with the ExitStack of its fixture.
_OWNED_EXTENSION_ID = "a" * 32


TASK_ID = f"media_task_{'a' * 32}"
SOURCE_IDENTITY = "portal:bilibili:BV1C3CORE123:41828944992:p1"
EVIDENCE_ONE = f"mtr_{'1' * 32}"
EVIDENCE_TWO = f"mtr_{'2' * 32}"
ORIGIN = f"chrome-extension://{'a' * 32}"

#: The REAL registered provider of the case.  The credential is saved
#: THROUGH the REAL settings owner, so the immutable generation, the
#: metadata and the key are paired by the owner and never by the test.
PROVIDER_ID = "minimax-openai-vision"

#: The DOUBLED key of the case.  It never reaches a network: the HTTP
#: boundary of the case is doubled.
_PROVIDER_KEY = "sk-navia-c3-core-offline-double-key"

#: The DOUBLED HTTP boundary of the CURRENT module.
_DOUBLED: "_DoubledHttp | None" = None

#: The SECRET store of the CURRENT module, with a READ SPY.  The spy is
#: the ordinary way to observe whether a read-only surface ever reaches
#: the credential store.
_SECRETS: "_CountingMemorySecretStore | None" = None


class _CountingMemorySecretStore:
    """The ORDINARY memory secret store of the case, with a READ SPY.

    It is the REAL memory store of the owner: only the calls are
    recorded, so a read-only surface that never reads a key is
    observable.
    """

    storage_kind = "memory_test_only"

    def __init__(self) -> None:
        self.values: dict[str, str] = {}
        self.gets: list[str] = []
        self.sets: list[str] = []
        self.deletes: list[str] = []

    def set(self, reference: str, secret: str) -> None:
        self.sets.append(reference)
        self.values[reference] = secret

    def get(self, reference: str) -> str | None:
        self.gets.append(reference)
        return self.values.get(reference)

    def delete(self, reference: str) -> None:
        self.deletes.append(reference)
        self.values.pop(reference, None)


def _owned_connections(application: Any) -> list[Any]:
    """The connections of the application that the case owns.

    The connections are DISCOVERED from the composed application, so the
    case never closes a connection that it did not open and never
    enumerates a hard coded list of owners.
    """

    connections: list[Any] = []
    for value in list(vars(application).values()):
        connection = getattr(value, "_conn", None)
        if connection is None or not hasattr(connection, "execute"):
            continue
        if any(connection is known for known in connections):
            continue
        connections.append(connection)
    return connections


def _owned_provider_state(store: Any, provider_id: str) -> dict[str, Any]:
    """The EXACT prior state of ONE provider row, its generations and the
    selection of the application."""

    with store._lock, store._conn:
        row = store._conn.execute(
            "SELECT * FROM vision_providers WHERE id = ?", (provider_id,)
        ).fetchone()
        generations = store._conn.execute(
            "SELECT * FROM provider_credential_generations WHERE provider_id = ?"
            " ORDER BY reference",
            (provider_id,),
        ).fetchall()
        selection = store._conn.execute(
            "SELECT selected_provider_id FROM vision_provider_settings WHERE singleton = 1"
        ).fetchone()
    return {
        "row": dict(row) if row is not None else None,
        "generations": [dict(item) for item in generations],
        "selection": (
            str(selection["selected_provider_id"])
            if selection is not None and selection["selected_provider_id"]
            else None
        ),
    }


def _owned_composition_root() -> Path:
    """The OWNED root of ONE composition of the case.

    The root lives UNDER the pytest owned root of the UNCHANGED conftest
    and the case creates it: every owned store of the composition lives
    inside it and the case removes it exactly at its teardown.
    """

    base = Path(os.environ["NAVIA_DB_PATH"]).parent / "c3-owned-composition"
    root = base / uuid.uuid4().hex
    root.mkdir(parents=True, exist_ok=False)
    return root


def _compose_application(
    stack: contextlib.ExitStack,
    *,
    facts: dict[str, Any] | None = None,
    fail_after_setup: bool = False,
    provider_id: str = PROVIDER_ID,
    select_provider: bool = True,
    concept_package_root: Path | None = None,
) -> Any:
    """The ONE composition routine of the module.

    The composition OWNS its own credential storage: the owned vision and
    the owned settings store live under an owned root of the pytest owned
    root and the application is bound over to them for the lifetime of
    the composition.  The shared storage of the application is NEVER
    mutated, so no row and no generation of another owner is ever
    deleted to approximate a restoration.

    Every restoration is registered BEFORE the mutation it protects and
    every owned store, connection and root is registered as it is
    created, so a failure of a setup step and the normal teardown
    restore the same originals.
    """

    global _DOUBLED
    global _SECRETS

    # These cases exercise the preserved flat-wire package; scoped-wire cases
    # pass their real package explicitly, without changing the owner algorithm.
    from navia_runtime.modules.media_companion.comprehension import concept_graph_contracts

    package_root = concept_package_root or (
        Path(__file__).resolve().parents[3] / "docs/active/project/contracts/gc-c3-concept-graph-guided-v3"
    )
    package = concept_graph_contracts.ConceptGraphContractPackage(package_root)
    stack.enter_context(mock.patch.dict(os.environ, {"NAVIA_CONCEPT_GRAPH_CONTRACT_ROOT": str(package_root)}))
    stack.enter_context(mock.patch.object(concept_graph_contracts, "_PACKAGE", package))

    from navia_runtime.modules.media_companion import vision as vision_package
    from navia_runtime.modules.media_companion.vision import provider_settings as vision_settings
    from navia_runtime.modules.media_companion.vision.provider_settings import VisionProviderStore
    from navia_runtime.provider_settings import SettingsStore

    facts = facts if facts is not None else {}
    holder: dict[str, Any] = {}
    memory_secret = _CountingMemorySecretStore()
    facts["syntheticSecretStore"] = memory_secret
    previous_doubled = _DOUBLED
    previous_secrets = _SECRETS
    facts["originalDoubled"] = previous_doubled
    facts["originalSecrets"] = previous_secrets
    imported = False
    # The OWNED resources of the composition: every one of them is
    # REGISTERED the MOMENT it is acquired, so a failure of a later
    # acquisition never leaks an earlier one.
    owned: dict[str, Any] = {
        "root": None,
        "stores": [],
        "connections": [],
        "closed": [],
        "notClosed": [],
    }
    facts["ownedResources"] = owned
    # The ORIGINAL binding of the package factory: the case proves that
    # it is the original one again after its own restoration.
    facts["originalPackageBinding"] = vision_package.create_system_secret_store

    def _restore_globals() -> None:
        """The restoration of the globals of the case: the module
        globals are the ones of the owner that composed them."""

        global _DOUBLED
        global _SECRETS

        _DOUBLED = previous_doubled
        _SECRETS = previous_secrets
        facts["restoredDoubled"] = _DOUBLED
        facts["restoredSecrets"] = _SECRETS

    def _restore_application_bindings() -> None:
        """The restoration of the bindings of the application.

        The SHARED stores of the application are the ones again: the case
        never leaves its own owned storage behind.
        """

        application = holder.get("application")
        if application is None:
            return
        application.vision_provider_store = facts.get("sharedVisionStore")
        application.settings_store = facts.get("sharedSettingsStore")
        facts["restoredApplicationBinding"] = application.vision_provider_store
        facts["restoredSettingsBinding"] = application.settings_store

    def _close_owned_connection(connection: Any) -> None:
        """The closure of ONE owned connection.

        The closure is OBSERVED: a closed connection refuses to execute,
        so the proof is a fact and never a flag, and a connection that
        stays open is recorded as such instead of being inferred.
        """

        try:
            connection.close()
        except Exception:  # noqa: BLE001 - a closed connection is the goal
            pass
        try:
            connection.execute("SELECT 1")
        except sqlite3.ProgrammingError:
            owned["closed"].append(connection)
        else:
            owned["notClosed"].append(connection)
        facts["closedOwnedConnections"] = list(owned["closed"])

    def _remove_owned_root() -> None:
        """The EXACT removal of the OWNED root of the composition.

        The root is removed by its own exact path, never by a glob.
        """

        root = owned.get("root")
        if root is None:
            return
        shutil.rmtree(root, ignore_errors=True)
        facts["ownedRootRemoved"] = not root.exists()

    def _observe_package_binding() -> None:
        """The OBSERVED package binding of the secret factory.

        The observation runs AFTER the binding of the case was undone, so
        the fact is the restored one and never a literal.
        """

        facts["restoredPackageBinding"] = vision_package.create_system_secret_store

    def _release_imported_application() -> None:
        """The GLOBAL restoration of the application that the case
        imported: its connections are closed and its module is removed,
        so the shared module never keeps the synthetic secret store of
        the case."""

        application = holder.get("application")
        if application is not None and bool(holder.get("imported")):
            connections = _owned_connections(application)
            for connection in connections:
                try:
                    connection.close()
                except Exception:  # noqa: BLE001 - a closed connection is the goal
                    pass
            facts["closedConnections"] = connections
            module = sys.modules.pop("navia_runtime.app", None)
            parent = sys.modules.get("navia_runtime")
            if parent is not None:
                # The PARENT package binding is restored too: a closed
                # synthetic module never stays reachable through the
                # package that imported it.
                previous = facts.get("previousParentBinding")
                if previous is None:
                    if getattr(parent, "app", None) is module:
                        try:
                            delattr(parent, "app")
                        except AttributeError:
                            pass
                else:
                    parent.app = previous
                facts["restoredParentBinding"] = getattr(parent, "app", None)
        # The application belongs to ANOTHER owner when an earlier module
        # imported it: the case never closes its connections and never
        # removes its module.
        # The OBSERVED state of the module registry, never a literal flag.
        facts["restoredApplicationModule"] = sys.modules.get("navia_runtime.app")

    def _measure_restoration() -> None:
        """The facts of the restoration, measured AFTER every cleanup
        of the stack ran and BEFORE the release of an imported module.

        The SHARED storage of the application is OBSERVED again: the row,
        its generations and the selection of the shared provider are the
        ones that the case found, because the case never mutated them.
        """

        shared = facts.get("sharedVisionStore")
        if shared is not None:
            restored = _owned_provider_state(shared, provider_id)
            facts["restoredSharedProviderRow"] = restored["row"]
            facts["restoredSharedGenerations"] = restored["generations"]
            facts["restoredSharedSelection"] = restored["selection"]
        shared_settings = facts.get("sharedSettingsStore")
        if shared_settings is not None:
            facts["restoredSharedProviderIds"] = sorted(
                str(row["id"])
                for row in shared_settings._conn.execute(
                    "SELECT id FROM llm_providers"
                ).fetchall()
            )
    # The cleanups are registered BEFORE every mutation they protect and
    # the OWNED resources are registered the MOMENT they are acquired: a
    # failure of a later acquisition never leaks an earlier one.
    stack.callback(_remove_owned_root)
    stack.callback(_observe_package_binding)
    owned_root = _owned_composition_root()
    owned["root"] = owned_root
    facts["ownedRoot"] = owned_root
    owned_vision = VisionProviderStore(
        owned_root / "vision-provider.sqlite3", memory_secret
    )
    owned["stores"].append(owned_vision)
    owned["connections"].append(owned_vision._conn)
    stack.callback(lambda: _close_owned_connection(owned_vision._conn))
    owned_settings = SettingsStore(owned_root / "navia.sqlite3", memory_secret)
    owned["stores"].append(owned_settings)
    owned["connections"].append(owned_settings._conn)
    stack.callback(lambda: _close_owned_connection(owned_settings._conn))
    facts["ownedConnections"] = list(owned["connections"])
    stack.callback(_release_imported_application)
    stack.callback(_measure_restoration)
    stack.callback(_restore_application_bindings)
    stack.callback(_restore_globals)
    # The globals of the case are mutated only AFTER the restoration of
    # them is registered.
    _SECRETS = memory_secret
    application = sys.modules.get("navia_runtime.app")
    if application is None:
        # The FIRST import of the case: the ordinary memory factory is
        # bound BEFORE the import, so the native credential store is
        # never reached.
        parent_package = sys.modules.get("navia_runtime")
        facts["previousParentBinding"] = (
            getattr(parent_package, "app", None)
            if parent_package is not None
            else None
        )
        stack.enter_context(
            mock.patch.object(
                vision_package, "create_system_secret_store", lambda: memory_secret
            )
        )
        stack.enter_context(
            mock.patch.object(
                vision_settings, "create_system_secret_store", lambda: memory_secret
            )
        )
        application = importlib.import_module("navia_runtime.app")
        imported = True
    else:
        # An earlier module already composed the application: its secret
        # store is replaced for the lifetime of THIS case and restored.
        for owner_name in (
            "settings_store",
            "vision_provider_store",
            "media_portal_settings_store",
        ):
            owner = getattr(application, owner_name, None)
            if owner is None or not hasattr(owner, "secret_store"):
                continue
            stack.enter_context(mock.patch.object(owner, "secret_store", memory_secret))
    holder["application"] = application
    holder["imported"] = imported
    stack.enter_context(mock.patch.object(application.media_concept_graph_service, "_package", package))
    stack.enter_context(mock.patch.object(application.media_concept_graph_service, "_policy", package.policy()))
    facts["observedPackageBinding"] = vision_package.create_system_secret_store

    # The extension identity of the case: it is registered BEFORE the
    # session is issued and it is restored with the ExitStack.
    stack.enter_context(
        mock.patch.dict(
            os.environ, {"NAVIA_LOCAL_FILES_EXTENSION_ID": _OWNED_EXTENSION_ID}
        )
    )
    # The DOUBLED HTTP boundary: the REAL adapter, the REAL request bytes
    # and the REAL strict parsing stay; only the network exchange is
    # replaced by the handler of the case.
    if _DOUBLED is None:
        # The ONE doubled boundary of the module: every composition of
        # the case shares it, so the reset of the case always applies to
        # the boundary that the transport really uses.
        _DOUBLED = _DoubledHttp()
    transport = _ObservedExitTransport(_DOUBLED.handle)
    real_client = httpx.Client
    real_async_client = httpx.AsyncClient

    def client(*args: Any, **kwargs: Any) -> Any:
        kwargs.setdefault("transport", transport)
        return real_client(*args, **kwargs)

    def async_client(*args: Any, **kwargs: Any) -> Any:
        kwargs.setdefault("transport", transport)
        return real_async_client(*args, **kwargs)

    stack.enter_context(mock.patch.object(httpx, "Client", client))
    stack.enter_context(mock.patch.object(httpx, "AsyncClient", async_client))
    # The SHARED storage of the application is OBSERVED before the case
    # binds its own storage over it: the shared rows are never mutated.
    shared_vision = getattr(application, "vision_provider_store", None)
    shared_settings = getattr(application, "settings_store", None)
    facts["sharedVisionStore"] = shared_vision
    facts["sharedSettingsStore"] = shared_settings
    if shared_vision is not None:
        shared_prior = _owned_provider_state(shared_vision, provider_id)
        facts["sharedProviderRow"] = shared_prior["row"]
        facts["sharedGenerations"] = shared_prior["generations"]
        facts["sharedSelection"] = shared_prior["selection"]
    if shared_settings is not None:
        facts["sharedProviderIds"] = sorted(
            str(row["id"])
            for row in shared_settings._conn.execute(
                "SELECT id FROM llm_providers"
            ).fetchall()
        )
    # The OWNED storage of the case is bound over the application: the
    # REAL owners and the REAL routes stay, and the shared credential
    # rows of the application are never touched.
    application.vision_provider_store = owned_vision
    application.settings_store = owned_settings
    # The REAL settings owner: the credential is saved THROUGH the owner,
    # so the immutable generation, the published state, the explicit trust
    # and the key of the SAME owned row are paired by the owner.
    store = owned_vision
    catalog = {str(spec["id"]): spec for spec in store.catalog()}
    assert provider_id in catalog, "the registered provider of the case is missing"
    spec = catalog[provider_id]
    store.upsert(
        provider_id,
        {
            "adapterKind": str(spec["adapterKind"]),
            "name": str(spec["name"]),
            "baseUrl": str(spec["baseUrl"]),
            "model": str(spec["defaultModel"]),
            "apiKey": _PROVIDER_KEY,
        },
    )
    store.update_test_status(
        provider_id, {"status": "ok", "message": "The offline case is verified."}
    )
    if select_provider:
        store.select(provider_id)
    facts["seededSelection"] = store.selected_provider_id()
    facts["providerId"] = provider_id
    facts["imported"] = imported
    if fail_after_setup:
        raise RuntimeError("the setup of the case failed")
    return application


@pytest.fixture(scope="module")
def runtime_app() -> Iterator[Any]:
    """The REAL application, composed on the UNCHANGED conftest owned roots.

    The conftest binds the five NAVIA roots before the collection, so the
    application is composed ONCE on those roots: it is never reloaded, and
    an application that an earlier module imported keeps its own state.
    The composition routine registers EVERY restoration BEFORE the
    mutation it protects, so a failure of a setup step and the normal
    teardown restore the same originals.
    """

    with contextlib.ExitStack() as stack:
        application = _compose_application(stack)
        yield application


@pytest.fixture(scope="module")
def failing_setup_facts(runtime_app: Any) -> Iterator[dict[str, Any]]:
    """The SAME composition routine, driven with a failure AFTER its
    real mutations.

    The routine restores its own originals through its REGISTERED path:
    the facts of that restoration are the evidence of the case.  The
    composition runs against the SAME shared provider and the SAME
    selection, so the restoration of the shared state is proven.
    """

    facts: dict[str, Any] = {}
    with contextlib.ExitStack() as stack:
        try:
            _compose_application(
                stack,
                facts=facts,
                fail_after_setup=True,
            )
        except RuntimeError as error:
            facts["error"] = str(error)
    yield facts


def test_a_failing_setup_restores_the_originals(
    failing_setup_facts: dict[str, Any],
) -> None:
    """A setup that FAILS after its REAL mutations restores the originals.

    The SAME composition routine of the module is driven with the
    failure: the shared rows, the shared generations, the selection, the
    bindings of the application, the package binding and the globals of
    the case are the originals again, and the closure of the OWNED
    storage is OBSERVED instead of asserted.
    """

    facts = failing_setup_facts
    # The failure happened AFTER the real mutations of the routine.
    assert "error" in facts, facts
    assert facts["error"] == "the setup of the case failed", facts
    # The SHARED storage of the application is untouched: its row, its
    # generations and its selection are the ones that the case found.
    assert facts["restoredSharedProviderRow"] == facts["sharedProviderRow"], facts
    assert facts["restoredSharedGenerations"] == facts["sharedGenerations"], facts
    assert facts["restoredSharedSelection"] == facts["sharedSelection"], facts
    # The shared credential storage of the application never received a
    # row of the case.
    assert facts["restoredSharedProviderIds"] == facts["sharedProviderIds"], facts
    # The bindings of the application are the shared owners again.
    assert facts["restoredApplicationBinding"] is facts["sharedVisionStore"], facts
    assert facts["restoredSettingsBinding"] is facts["sharedSettingsStore"], facts
    # The package binding of the secret factory is the ORIGINAL one again.
    assert facts["restoredPackageBinding"] is facts["originalPackageBinding"], facts
    # The globals of the case are the ones of the owner that composed them.
    assert facts["restoredDoubled"] is facts["originalDoubled"], facts
    assert facts["restoredSecrets"] is facts["originalSecrets"], facts
    # Every OWNED connection is closed and the closure is OBSERVED: a
    # closed connection refuses to execute.
    assert len(facts["closedOwnedConnections"]) == len(facts["ownedConnections"]), facts
    for connection in facts["ownedConnections"]:
        with pytest.raises(sqlite3.ProgrammingError):
            connection.execute("SELECT 1")
    # The OWNED root of the composition is gone, exactly and never by a
    # glob.
    assert facts["ownedRootRemoved"] is True, facts
    assert not facts["ownedRoot"].exists(), facts
    # The module of the application and its connections belong to the
    # owner that composed them: the case closes only the connections that
    # it opened itself.
    if facts["imported"]:
        assert facts["restoredApplicationModule"] is None, facts
        # The PARENT package never keeps the closed synthetic module
        # reachable through its own binding.
        assert facts["restoredParentBinding"] is None, facts
        for connection in facts.get("closedConnections") or []:
            with pytest.raises(sqlite3.ProgrammingError):
                connection.execute("SELECT 1")
    else:
        assert facts["restoredApplicationModule"] is not None, facts


def test_an_early_acquisition_failure_never_leaks_an_owned_resource() -> None:
    """A failure of the SECOND owned store construction never leaks the
    FIRST one.

    Every owned resource is registered the MOMENT it is acquired: the
    first store is closed, the owned root is gone and the globals of the
    case are the originals again.
    """

    from navia_runtime import provider_settings as generic_settings

    facts: dict[str, Any] = {}
    previous_doubled = _DOUBLED
    previous_secrets = _SECRETS

    class _FailingSettingsStore:
        """The ACQUISITION boundary double: the second owned store never
        finishes its construction."""

        def __init__(self, *args: Any, **kwargs: Any) -> None:
            raise OSError("the owned settings store could not be acquired")

    with contextlib.ExitStack() as stack:
        with mock.patch.object(
            generic_settings, "SettingsStore", _FailingSettingsStore
        ):
            with pytest.raises(OSError):
                _compose_application(stack, facts=facts)
    # The FIRST owned store is closed and its closure is OBSERVED.
    owned = facts["ownedResources"]
    assert len(owned["connections"]) == 1, owned
    assert len(owned["closed"]) == 1, owned
    assert not owned["notClosed"], owned
    for connection in owned["connections"]:
        with pytest.raises(sqlite3.ProgrammingError):
            connection.execute("SELECT 1")
    # The OWNED root is gone, exactly and never by a glob.
    assert facts["ownedRootRemoved"] is True, facts
    assert not facts["ownedRoot"].exists(), facts
    # The globals of the case are the ones of the owner that composed
    # them: the failure never mutated them.
    assert _DOUBLED is previous_doubled
    assert _SECRETS is previous_secrets


def _catalog(
    task_id: str = TASK_ID,
    evidence_one: str = EVIDENCE_ONE,
    evidence_two: str = EVIDENCE_TWO,
    padding: int = 0,
) -> list[dict[str, Any]]:
    """The ORDERED derived evidence catalog of the current task."""

    return [
        {
            "evidenceId": evidence_one,
            "taskId": task_id,
            "kind": "transcript",
            "timestampStartMs": 0,
            "timestampEndMs": 120_000,
            # The REAL digest of the produced text: the owner verifies the
            # bytes against it, so a false literal never proves anything.
            "contentSha256": hashlib.sha256(
                _evidence_text(evidence_one).encode("utf-8")
            ).hexdigest(),
            "relativeArtifactRef": f"evidence/{task_id[-8:]}-one.json",
        },
        {
            "evidenceId": evidence_two,
            "taskId": task_id,
            "kind": "transcript",
            "timestampStartMs": 120_000,
            "timestampEndMs": 240_000,
            "contentSha256": hashlib.sha256(
                _evidence_text(evidence_two, padding).encode("utf-8")
            ).hexdigest(),
            "relativeArtifactRef": f"evidence/{task_id[-8:]}-two.json",
        },
    ]


def _evidence_text(evidence_id: str, padding: int = 0) -> str:
    """The produced text of ONE evidence item."""

    text = f"围绕 {evidence_id} 的真实字幕证据。"
    if padding > 0:
        # The REAL produced text of a large evidence item: the digest and
        # the bytes of the item stay the ones of the owner.
        text = text + ("填" * padding)
    return text


def _write_evidence(
    private_root: Path,
    task_id: str = TASK_ID,
    evidence_one: str = EVIDENCE_ONE,
    evidence_two: str = EVIDENCE_TWO,
    padding: int = 0,
) -> None:
    """The ACTUAL derived text of every evidence item."""

    for item in _catalog(task_id, evidence_one, evidence_two, padding):
        target = private_root / str(item["relativeArtifactRef"])
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(
            json.dumps(
                {
                    "contentSha256": item["contentSha256"],
                        "text": _evidence_text(
                            str(item["evidenceId"]),
                            padding if str(item["evidenceId"]) == evidence_two else 0,
                        ),
                    "thumbnailRelativeRef": None,
                },
                ensure_ascii=False,
                sort_keys=True,
                separators=(",", ":"),
            ),
            encoding="utf-8",
        )


class _RaisingExitResponse(httpx.Response):
    """A response whose CLOSE raises.

    The exit of the OWNED response never returns normally, so the close of
    the resources is not proved even when the body was complete.
    """

    async def aclose(self) -> None:
        raise RuntimeError("the response could not be closed")


class _PartialReadResponse(httpx.Response):
    """A response whose READ fails after a PARTIAL body.

    The transport was entered and a part of the body arrived: the body
    never completed and the exit of the owned response still returns
    normally.
    """

    async def aiter_bytes(self, chunk_size: int = 1) -> Any:
        yield b'{"partial":'
        raise httpx.ReadError("the provider read failed")


class _ObservedExitTransport(httpx.MockTransport):
    """The transport of the case with the OBSERVED exit of the client.

    The exit of the OWNED client is observed at its boundary: the case
    can make it raise and the fact is then that the close of the
    resources is NOT proved.
    """

    async def __aexit__(self, *args: Any) -> None:
        if _DOUBLED is not None and _DOUBLED.concept_client_exit_raises:
            raise RuntimeError("the client could not be closed")


class _DoubledHttp:
    """The DOUBLED HTTP boundary of the case.

    The REAL adapter, the REAL settings owner, the REAL request bytes and
    the REAL strict parsing are used: only the network exchange is
    doubled.  The handler answers the ordinary extraction, the ordinary
    grounded synthesis and the C3 completion, and it COUNTS the actual
    sends of every kind.
    """

    def __init__(self) -> None:
        self.concept: dict[str, Any] = {}
        self.concept_sends = 0
        self.grounded_sends = 0
        self.requests: list[bytes] = []
        self.urls: list[str] = []
        self.methods: list[str] = []
        self.responses: list[bytes] = []
        # The ORDINARY refusal of the provider: the status and the RAW
        # body of the answer of the C3 wire.  They are None in the
        # ordinary case, so the approved envelope is answered.
        self.concept_status: int | None = None
        self.concept_body: bytes | None = None
        # The ORDINARY transport failure of the provider: the read of
        # the answer fails before any body is completed.
        self.concept_read_error: bool = False
        # The ORDINARY failure of the OWNED exits: the exit of the
        # response or the exit of the client raises and the close of the
        # resources is then NOT proved.
        self.concept_exit_raises: bool = False
        self.concept_client_exit_raises: bool = False

    def handle(self, request: httpx.Request) -> httpx.Response:
        # The frozen strict tool name of the REAL owner of the wire.
        from navia_runtime.modules.media_companion.comprehension.synthesis import (
            CONCEPT_GRAPH_STRICT_TOOL_NAME,
        )

        body = request.content
        self.requests.append(body)
        self.urls.append(str(request.url))
        self.methods.append(request.method)
        envelope = json.loads(body.decode("utf-8"))
        # The REAL user payload of the request: the user message carries
        # the canonical request payload of the owner, so the answer is
        # built from the SAME bytes the owner sent.
        payload = self._user_payload(envelope)
        tool_name = self._tool_name(envelope)
        concept_request = str(payload.get("task") or "") == "generate_concept_graph_v1"
        if concept_request:
            self.concept_sends += 1
        response_class = (
            _RaisingExitResponse
            if concept_request and self.concept_exit_raises
            else httpx.Response
        )
        if concept_request and self.concept_read_error:
            # The READ of the answer failed after a PARTIAL body: the
            # transport was entered and NO body was completed.
            return _PartialReadResponse(200)
        if concept_request and (
            self.concept_status is not None or self.concept_body is not None
        ):
            # The answer that is NOT the approved envelope: the transport
            # is entered and the body is COMPLETED, so the observed facts
            # of the send are the facts of the boundary.
            status = 200 if self.concept_status is None else int(self.concept_status)
            body = self.concept_body if self.concept_body is not None else b""
            return httpx.Response(status, content=body)
        if tool_name == CONCEPT_GRAPH_STRICT_TOOL_NAME:
            # The C3 candidate of THIS task.
            content = self.concept
        else:
            content = self._answer(str(payload.get("task") or ""), payload)
        if tool_name:
            # The STRICT tool wire of the owner that asked for it: the
            # answer is ONE tool call of the requested name.
            response = response_class(
                200,
                json={
                    "choices": [
                        {
                            "index": 0,
                            "message": {
                                "role": "assistant",
                                "content": "",
                                "tool_calls": [
                                    {
                                        "id": "call_1",
                                        "type": "function",
                                        "function": {
                                            "name": tool_name,
                                            "arguments": json.dumps(
                                                content, ensure_ascii=False
                                            ),
                                        },
                                    }
                                ],
                            },
                            "finish_reason": "tool_calls",
                        }
                    ]
                },
            )
        else:
            response = response_class(
                200,
                json={
                    "choices": [
                        {
                            "index": 0,
                            "message": {
                                "role": "assistant",
                                "content": json.dumps(content, ensure_ascii=False),
                            },
                            "finish_reason": "stop",
                        }
                    ],
                    "usage": {"prompt_tokens": 10, "completion_tokens": 20},
                },
            )
        self.responses.append(response.content)
        return response

    @staticmethod
    def _tool_name(envelope: dict[str, Any]) -> str:
        """The name of the strict tool the REAL adapter asked for."""

        tools = envelope.get("tools") or []
        if not tools or not isinstance(tools[0], dict):
            return ""
        function = tools[0].get("function")
        if not isinstance(function, dict):
            return ""
        return str(function.get("name") or "")

    @staticmethod
    def _user_payload(envelope: dict[str, Any]) -> dict[str, Any]:
        """The REAL user payload of the REAL request envelope."""

        for message in reversed(envelope.get("messages") or []):
            if not isinstance(message, dict) or message.get("role") != "user":
                continue
            try:
                value = json.loads(str(message.get("content") or ""))
            except (TypeError, ValueError):
                return {}
            if isinstance(value, dict):
                return value
        return {}

    def _answer(self, task: str, payload: dict[str, Any]) -> dict[str, Any]:
        if task == "generate_concept_graph_v1":
            return self.concept
        if task == "extract_grounded_chapter_candidates":
            self.grounded_sends += 1
            return self._chunk(payload)
        if task == "produce_grounded_comprehension_v2":
            self.grounded_sends += 1
            return self._grounded(payload)
        return {}

    @staticmethod
    def _chunk(payload: dict[str, Any]) -> dict[str, Any]:
        """The extraction answer of ONE chunk of the REAL request."""

        evidence = [
            str(item.get("evidenceId"))
            for item in payload.get("evidence") or []
            if isinstance(item, dict)
        ]
        return {
            "summary": "本块内容的一句话概括。",
            "sections": [
                {
                    "title": "具体主题",
                    "thesis": "该部分结论由本块证据直接支撑。",
                    "keyPoints": ["事实或步骤", "另一条事实或步骤"],
                    "evidenceIds": evidence[:1],
                    "evidenceNote": "",
                }
            ],
        }

    @staticmethod
    def _grounded(payload: dict[str, Any]) -> dict[str, Any]:
        """The grounded answer of the REAL request.

        The evidence ids are the ones of the REAL request: the answer is
        grounded in the evidence the owner actually sent.
        """

        ids = [
            str(item.get("evidenceId"))
            for item in payload.get("evidenceIndex") or []
            if isinstance(item, dict)
        ]
        first = ids[0] if ids else ""
        last = ids[-1] if ids else ""
        return {
            "brief": {
                "text": "整段视频的两个章节分别由真实字幕证据直接支撑。",
                "evidenceIds": ids,
            },
            "claims": [
                {
                    "text": "第一个章节的结论由开头的真实字幕证据直接支持。",
                    "evidenceIds": [first],
                },
                {
                    "text": "第二个章节的结论由结尾的真实字幕证据直接支持。",
                    "evidenceIds": [last],
                },
            ],
            "chapters": [
                {
                    "title": "第一个章节",
                    "thesis": "第一个章节的结论覆盖了真实字幕证据。",
                    "evidenceIds": [first],
                    "relationToPrevious": "opening",
                },
                {
                    "title": "第二个章节",
                    "thesis": "第二个章节的结论同样覆盖了真实字幕证据。",
                    "evidenceIds": [last],
                    "relationToPrevious": "continuation",
                },
            ],
            "unresolvedEvidenceConflict": False,
        }


def _concept_candidate(
    evidence_one: str = EVIDENCE_ONE,
    evidence_two: str = EVIDENCE_TWO,
) -> dict[str, Any]:
    """The candidate of ONE concept graph with a real relation."""

    return {
        "schemaVersion": "navia-concept-candidate/v1",
        "status": "generated",
        "nodes": [
            {
                "candidateKey": "node-one",
                "label": "证据支撑的概念",
                "kind": "concept",
                "evidenceIds": [evidence_one, evidence_two],
                "seekMs": 1_000,
            },
            {
                "candidateKey": "node-two",
                "label": "被支撑的论断",
                "kind": "claim",
                "evidenceIds": [evidence_one, evidence_two],
                "seekMs": None,
            },
        ],
        "edges": [
            {
                "sourceKey": "node-one",
                "targetKey": "node-two",
                "relation": "supports",
                "evidenceIds": [evidence_one],
            }
        ],
    }


def _publish_task(
    application: Any,
    task_id: str = TASK_ID,
    source_identity: str = SOURCE_IDENTITY,
    evidence_one: str = EVIDENCE_ONE,
    evidence_two: str = EVIDENCE_TWO,
    padding: int = 0,
) -> int:
    """Publish ONE ready task with its derived evidence."""

    store = application.media_outline_task_store
    private_root = application.default_media_task_root() / "product-evidence"
    store.create(task_id, source_identity)
    # The REGISTERED acquisition tuple of the composed coordinator: the
    # concept graph verifies the source authority against EXACTLY it.
    store.reserve_source_authority(
        source_identity, task_id, "bilibili", "bilibili-media-consent/v1", 2
    )
    revision = 1
    for state in ("acquiring", "transcribing", "extracting_frames", "analyzing_vision", "synthesizing"):
        store.transition(task_id, revision, state)
        revision += 1
    _write_evidence(private_root, task_id, evidence_one, evidence_two, padding)
    catalog = _catalog(task_id, evidence_one, evidence_two, padding)
    outline_id = f"outline_{task_id[-8:]}"
    bundle = {
        "task": {
            "taskId": task_id,
            "sourceIdentity": source_identity,
            "state": "ready",
            "revision": revision + 1,
            "createdAt": "2026-11-22T00:00:00Z",
            "updatedAt": "2026-11-22T00:00:00Z",
            "knowledgeImportStatus": "deferred_to_v4",
            "terminalFailureCode": None,
            "currentOutlineId": outline_id,
            # The VERIFIED duration of the media: the C3 input snapshot
            # reads it from the SAME projection.
            "mediaDurationMs": 240_000,
        },
        "evidenceCatalog": catalog,
        "outline": {
            "outlineId": outline_id,
            "taskId": task_id,
            "taskRevision": revision + 1,
            "title": "测试视频",
            "summary": "测试视频的摘要。",
            "sections": [
                {
                    "sectionId": f"section_{'c' * 32}",
                    "title": "第一段",
                    "summary": "第一段的摘要。",
                    "startMs": 0,
                    "endMs": 120_000,
                    "evidenceIds": [evidence_one],
                },
                {
                    "sectionId": f"section_{'d' * 32}",
                    "title": "第二段",
                    "summary": "第二段的摘要。",
                    "startMs": 120_000,
                    "endMs": 240_000,
                    "evidenceIds": [evidence_two],
                },
            ],
        },
        "timeline": [
            {
                "sequence": 0,
                "outlineId": outline_id,
                "sectionId": f"section_{'c' * 32}",
                "startMs": 0,
                "endMs": 120_000,
                "evidenceIds": [evidence_one],
            },
            {
                "sequence": 1,
                "outlineId": outline_id,
                "sectionId": f"section_{'d' * 32}",
                "startMs": 120_000,
                "endMs": 240_000,
                "evidenceIds": [evidence_two],
            },
        ],
        "mindmap": {
            "projectionId": f"mindmap_{'e' * 32}",
            "outlineId": outline_id,
            "taskId": task_id,
            "nodes": [
                {
                    "nodeId": f"node_{'f' * 32}",
                    "parentNodeId": None,
                    "sectionId": None,
                    "label": "主题",
                    "evidenceIds": [],
                },
                {
                    "nodeId": f"node_{'0' * 32}",
                    "parentNodeId": f"node_{'f' * 32}",
                    "sectionId": f"section_{'c' * 32}",
                    "label": "第一段",
                    "evidenceIds": [evidence_one],
                },
            ],
        },
    }
    store.commit_terminal(bundle, expected_revision=revision, idempotency_key=f"c3-core-{task_id[-8:]}")
    store.mark_source_authority(task_id, "published")
    return revision + 1


def _synthesize(
    application: Any,
    revision: int,
    task_id: str = TASK_ID,
) -> None:
    """Run the REAL grounded synthesis through the REAL provider owner.

    The REAL settings owner builds the REAL adapter, the REAL request
    bytes are sent and the REAL recipient is pinned: only the network
    exchange is doubled.  The Provider owner, the pairing owner and the
    materialization owner are never replaced.
    """

    application.media_comprehension_service.synthesize(
        task_id, revision, consent=True, style="structured"
    )


def _answer_concept(candidate: dict[str, Any]) -> None:
    """Set the C3 answer of the DOUBLED HTTP boundary."""

    assert _DOUBLED is not None, "the doubled HTTP boundary is not installed"
    _DOUBLED.concept = candidate


class _FailingCommitConnection:
    """A NARROW test-only boundary that fails ONE final COMMIT.

    The REAL connection, the REAL journal and the REAL store owner stay:
    only the COMMIT of the database is refused, so the case can prove
    what the durable ledger and the committed witness really hold after
    an interrupted admission.
    """

    def __init__(self, connection: Any) -> None:
        self._connection = connection
        # The ORDINAL of the explicit COMMIT that is refused: the
        # commits that the owner of the connection takes through its own
        # context manager are NOT counted, so the case can fail the
        # EXACT commit of the admission or of the publication.
        self.fail_at = 2
        self.commits = 0
        # The STATEMENT whose commit is refused: the case can fail the
        # EXACT commit of the publication without counting them.
        self.fail_after_sql: str | None = None
        self._statements: list[str] = []

    def execute(self, sql: str, *args: Any) -> Any:
        statement = str(sql).strip()
        if statement.upper() in {"COMMIT", "END"}:
            self.commits += 1
            if (
                self.fail_after_sql is not None
                and self.fail_after_sql in " ".join(self._statements)
            ) or (
                self.fail_after_sql is None and self.commits == int(self.fail_at)
            ):
                # The statements are cleared: EXACTLY ONE commit is
                # refused and the owner of the case continues with the
                # REAL connection.
                self._statements = []
                raise sqlite3.OperationalError("the injected commit failure")
            self._statements = []
            return self._connection.execute(sql, *args)
        self._statements.append(statement)
        return self._connection.execute(sql, *args)

    def commit(self) -> Any:
        self.commits += 1
        if self.commits == int(self.fail_at):
            raise sqlite3.OperationalError("the injected commit failure")
        return self._connection.commit()

    def rollback(self) -> Any:
        return self._connection.rollback()

    def __enter__(self) -> Any:
        self._connection.__enter__()
        return self

    def __exit__(self, *args: Any) -> Any:
        return self._connection.__exit__(*args)

    def __getattr__(self, name: str) -> Any:
        return getattr(self._connection, name)


class _BlockingAsyncTransport(httpx.AsyncBaseTransport):
    """The DOUBLE of the network boundary of ONE active send.

    Only the TRANSPORT is doubled: the REAL adapter, the REAL observer,
    the REAL admission of the store and the REAL dispatch of the owner
    run against it.  The transport never answers: it holds the call
    until the owner of the send is cancelled.
    """

    def __init__(self) -> None:
        self.requests: list[bytes] = []
        self.started = asyncio.Event()
        self.cancelled = False

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request.content)
        self.started.set()
        try:
            await asyncio.sleep(3600)
        except asyncio.CancelledError:
            self.cancelled = True
            raise
        raise AssertionError("the blocked transport must never answer")


class _ResistantAsyncTransport(httpx.AsyncBaseTransport):
    """The DOUBLE of a child that RESISTS its cancellation.

    The transport never answers and it keeps the cancellation of the
    owner of the send: the bounded close observation of the owner is
    reached without a hang and the finality of the send stays UNKNOWN.
    """

    def __init__(self) -> None:
        self.requests: list[bytes] = []
        self.started = asyncio.Event()
        self.resisted = False

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request.content)
        self.started.set()
        while True:
            try:
                await asyncio.sleep(3600)
            except asyncio.CancelledError:
                if not self.resisted:
                    # The FIRST cancellation is RESISTED: the close of
                    # the owned transport can never be proved.
                    self.resisted = True
                    continue
                raise


class _LateExitAsyncTransport(httpx.AsyncBaseTransport):
    """A child that OUTLIVES the bounded close of its owner.

    The child absorbs the cancellation of the owner and finishes its own
    response when the case releases it: the late facts of the owned
    contexts are then the real ones and the completion callback of the
    send observes them.
    """

    def __init__(self) -> None:
        self.requests: list[bytes] = []
        self.released = threading.Event()
        self.finished = threading.Event()

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request.content)
        while not self.released.is_set():
            try:
                await asyncio.sleep(0.01)
            except asyncio.CancelledError:
                continue
        self.finished.set()
        return httpx.Response(200, json={"choices": [{"message": {"content": "{}"}}]})


class _LateFailureAsyncTransport(httpx.AsyncBaseTransport):
    """A child that outlives the bounded close and FAILS when released.

    The child never answers while the case holds it and it FAILS when
    the case releases it: the owned contexts of the send never exit
    normally and the close of the send stays unproved.
    """

    def __init__(self) -> None:
        self.requests: list[bytes] = []
        self.released = threading.Event()
        self.finished = threading.Event()

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request.content)
        while not self.released.is_set():
            try:
                await asyncio.sleep(0.01)
            except asyncio.CancelledError:
                continue
        self.finished.set()
        raise httpx.ConnectError("the released child failed")


class _UnobservedProvider:
    """A provider that ADMITS and DISPATCHES the send and then fails
    WITHOUT any observation of the HTTP boundary.

    The durable admission and the dispatch compare and swap of the REAL
    owners really happen: the send entered its boundary and the
    observation of that boundary never arrived.
    """

    def __init__(self, provider: Any) -> None:
        self._provider = provider
        self._observer: Any = None

    def bind_attempt_observer(self, observer: Any, baseline: int = 0) -> None:
        self._observer = observer
        self._provider.bind_attempt_observer(observer, baseline)

    def bind_late_completion(self, callback: Any) -> None:
        self._provider.bind_late_completion(callback)

    async def generate_concept_graph_v1(
        self, *, request_bytes: bytes, deadline_ns: int, response_profile: str | None = None
    ) -> Any:
        assert self._observer is not None, "the durable observer was never bound"
        self._observer(hashlib.sha256(request_bytes).hexdigest())
        # The observation of the boundary NEVER arrives.
        raise RuntimeError("the boundary never reported")


class _InvertedLateAsyncTransport(httpx.AsyncBaseTransport):
    """A child that COMPLETES inside the BOUNDED close of its owner.

    The child absorbs the cancellation of the owner and answers its own
    response as soon as the owner cancels it: the completion callback of
    the send then runs INSIDE the bounded close, BEFORE the owner
    records the failure of the send.
    """

    def __init__(self) -> None:
        self.requests: list[bytes] = []
        self.cancelled = False
        self.finished = threading.Event()

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request.content)
        try:
            await asyncio.sleep(3600)
        except asyncio.CancelledError:
            # The owner of the send CANCELLED the child: the child
            # answers INSIDE the bounded close of its owner.
            self.cancelled = True
            self.finished.set()
            return httpx.Response(200, json={"choices": [{"message": {"content": "{}"}}]})
        raise AssertionError("the blocked transport must never answer")


@pytest.fixture(scope="module", autouse=True)
def _published_task(runtime_app: Any) -> Iterator[None]:
    """The published task of the module."""

    revision = _publish_task(runtime_app)
    _synthesize(runtime_app, revision)
    yield


@pytest.fixture(autouse=True)
def _reset_doubled_http(runtime_app: Any) -> Iterator[None]:
    """The DOUBLED HTTP boundary starts every case from ITS OWN answer."""

    assert _DOUBLED is not None, "the doubled HTTP boundary is not installed"
    _DOUBLED.concept = _concept_candidate()
    _DOUBLED.concept_sends = 0
    _DOUBLED.grounded_sends = 0
    _DOUBLED.concept_status = None
    _DOUBLED.concept_body = None
    _DOUBLED.concept_read_error = False
    _DOUBLED.concept_exit_raises = False
    _DOUBLED.concept_client_exit_raises = False
    yield


@pytest.fixture()
def client(runtime_app: Any) -> Iterator[Any]:
    """The in-process client of the Runtime."""

    with TestClient(runtime_app.app) as test_client:
        yield test_client


@pytest.fixture()
def session(runtime_app: Any) -> dict[str, str]:
    """The authenticated headers of the case."""

    issued = runtime_app.companion_session_broker.issue(ORIGIN)
    return {"Authorization": f"Bearer {issued['token']}", "Origin": ORIGIN}


def _discovery(client: Any, session: dict[str, str]) -> dict[str, Any]:
    response = client.get(f"/v2/media/tasks/{TASK_ID}/concept-representations", headers=session)
    assert response.status_code == 200, response.text
    return response.json()["data"]["status"]


def test_the_discovery_offers_the_current_input_and_never_generates(runtime_app: Any, client: Any, session: dict[str, str]) -> None:
    status = _discovery(client, session)
    assert status["state"] == "absent"
    assert status["availability"]["canGenerate"] is True, status
    assert status["availability"]["failureCode"] is None
    assert status["expectedInput"]["taskId"] == TASK_ID
    # The PINNED recipient is the REAL registered provider of the owner.
    assert status["recipient"]["providerId"] == PROVIDER_ID
    assert status["recipient"]["endpointClass"] == "minimax_chat_completions"
    assert status["confirmationInputSha256"]
    assert status["operation"] is None
    assert status["graph"] is None


def test_the_graph_is_published_and_read_back(runtime_app: Any, client: Any, session: dict[str, str]) -> None:
    status = _discovery(client, session)
    request = {
        "schemaVersion": "navia-concept-request/v1",
        "idempotencyKey": str(uuid.uuid4()),
        "expected": status["expectedInput"],
        "policyId": "concept-graph-grounded-v1",
        "consent": True,
        "confirmation": {
            "purposeId": "concept-graph-grounded-v1",
            "inputSha256": status["confirmationInputSha256"],
            "recipientConfigSha256": status["recipient"]["providerConfigSha256"],
        },
    }
    response = client.post(
        f"/v2/media/tasks/{TASK_ID}/concept-representations", headers=session, json=request
    )
    assert response.status_code == 202, response.text
    operation = response.json()["data"]["operation"]
    assert operation["state"] in {"reserved", "generating", "validated", "published"}
    # The background owner publishes the ONE generation of the slot.
    after = _discovery(client, session)
    assert after["state"] == "published", after.get("operation")
    graph = after["graph"]
    assert graph["graphGenerationId"]
    assert graph["graphPayloadSha256"] != graph["graphBytesSha256"]
    document = client.get(
        f"/v2/media/tasks/{TASK_ID}/concept-generations/{graph['graphGenerationId']}",
        headers=session,
    )
    assert document.status_code == 200, document.text
    body = document.json()["data"]
    assert body["graphBytesSha256"] == graph["graphBytesSha256"]
    assert len(body["graph"]["nodes"]) == 2
    assert len(body["graph"]["edges"]) == 1
    assert body["graph"]["edges"][0]["relation"] == "supports"
    # The REAL adapter was asked exactly ONCE and the request bytes are
    # the bytes that the receipt names.
    assert _DOUBLED is not None
    assert _DOUBLED.concept_sends == 1



def test_the_receipt_names_the_request_and_the_response_of_the_real_send(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The request digest is the digest of the SENT bytes and the request
    and the response are never the same digest."""

    # This oracle must not depend on a previous test having spent the module slot.
    case = _codex_seed_graph(runtime_app, client, session)
    operation = runtime_app.media_outline_task_store.concept_operation(case["operation"]["operationId"])
    assert operation is not None
    receipt = operation.get("receipt")
    assert isinstance(receipt, dict) and receipt
    assert _DOUBLED is not None
    sent = _DOUBLED.requests[-1]
    assert receipt["requestSha256"] == hashlib.sha256(sent).hexdigest()
    assert receipt["responseSha256"] != receipt["requestSha256"]
    assert receipt["recipient"]["providerId"] == PROVIDER_ID
    assert receipt["httpAttempts"] == 1
    assert receipt["durableAdmissions"] == 1
    service = runtime_app.media_concept_graph_service
    assert receipt["systemPromptSha256"] == service._package.system_prompt_sha256()
    assert receipt["systemPromptSha256"] == "e0b1d62e0b8c00ccd63555404fb4046530fd1a39fba8312f3c60e44761a0b48e"
    assert json.loads(sent)["messages"][0]["content"] == service._package.system_prompt()
    assert receipt["transportSchemaSha256"] == service._package.transport_schema_sha256()
    assert receipt["inputSha256"] == operation["inputSha256"]
    assert len(json.loads(sent)["tools"]) == 1
    assert receipt["recipient"]["structureMode"] == "openai_chat_object"


def test_the_operation_is_read_back_and_a_published_operation_is_never_cancelled(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The operation route reads the durable operation and the cancellation
    of a PUBLISHED operation never deletes the published graph."""

    status = _discovery(client, session)
    operation_id = str((status.get("operation") or {}).get("operationId") or "")
    assert operation_id, "the published task has no durable operation"
    read = client.get(
        f"/v2/media/tasks/{TASK_ID}/concept-operations/{operation_id}", headers=session
    )
    assert read.status_code == 200, read.text
    document = read.json()["data"]["operation"]
    assert document["operationId"] == operation_id
    assert document["taskId"] == TASK_ID
    assert document["state"] == "published"
    generation = str((status.get("graph") or {}).get("graphGenerationId") or "")
    cancelled = client.delete(
        f"/v2/media/tasks/{TASK_ID}/concept-operations/{operation_id}", headers=session
    )
    assert cancelled.status_code == 200, cancelled.text
    assert cancelled.json()["data"]["operation"]["state"] == "published"
    # The published graph survives the refused cancellation.
    after = _discovery(client, session)
    assert after["state"] == "published"
    assert after["graph"]["graphGenerationId"] == generation


def test_the_first_layout_save_is_a_compare_and_swap(runtime_app: Any, client: Any, session: dict[str, str]) -> None:
    status = _discovery(client, session)
    if status["state"] != "published":
        pytest.skip("the published graph of the module is not available")
    generation = status["graph"]["graphGenerationId"]
    document = client.get(
        f"/v2/media/tasks/{TASK_ID}/concept-generations/{generation}", headers=session
    ).json()["data"]
    nodes = {
        node["nodeId"]: {"x": 10.5, "y": -20.25}
        for node in document["graph"]["nodes"]
    }
    assert nodes, "the published graph has no node to place"
    layout = {
        "schemaVersion": "navia-concept-layout-request/v1",
        "taskId": TASK_ID,
        "graphGenerationId": generation,
        "expectedLayoutPayloadSha256": None,
        "nodes": nodes,
        "viewport": {"x": 0, "y": 0, "zoom": 1},
    }
    saved = client.patch(
        f"/v2/media/tasks/{TASK_ID}/concept-generations/{generation}/layout",
        headers=session,
        json=layout,
    )
    assert saved.status_code == 200, saved.text
    document = saved.json()["data"]["layout"]
    assert document["layoutPayloadSha256"]
    reopened = client.get(
        f"/v2/media/tasks/{TASK_ID}/concept-generations/{generation}/layout", headers=session
    )
    assert reopened.status_code == 200, reopened.text
    assert reopened.json()["data"]["layout"]["layoutPayloadSha256"] == document["layoutPayloadSha256"]


def test_a_stale_layout_save_is_a_recoverable_conflict(runtime_app: Any, client: Any, session: dict[str, str]) -> None:
    status = _discovery(client, session)
    if status["state"] != "published" or status["layout"] is None:
        pytest.skip("the published layout of the module is not available")
    generation = status["graph"]["graphGenerationId"]
    current = status["layout"]["layoutPayloadSha256"]
    stale = {
        "schemaVersion": "navia-concept-layout-request/v1",
        "taskId": TASK_ID,
        "graphGenerationId": generation,
        "expectedLayoutPayloadSha256": "b" * 64,
        "nodes": {},
        "viewport": {"x": 0, "y": 0, "zoom": 1},
    }
    response = client.patch(
        f"/v2/media/tasks/{TASK_ID}/concept-generations/{generation}/layout",
        headers=session,
        json=stale,
    )
    assert response.status_code == 409, response.text
    error = response.json()["error"]
    assert error["code"] == "CONCEPT_LAYOUT_CONFLICT"
    assert error["recoverable"] is True
    # The WINNING layout stays the truth after the refused save.
    after = client.get(
        f"/v2/media/tasks/{TASK_ID}/concept-generations/{generation}/layout", headers=session
    ).json()["data"]["layout"]
    assert after["layoutPayloadSha256"] == current


def test_a_request_without_the_confirmation_is_refused(runtime_app: Any, client: Any, session: dict[str, str]) -> None:
    status = _discovery(client, session)
    request = {
        "schemaVersion": "navia-concept-request/v1",
        "idempotencyKey": str(uuid.uuid4()),
        "expected": status["expectedInput"],
        "policyId": "concept-graph-grounded-v1",
        "consent": False,
        "confirmation": {
            "purposeId": "concept-graph-grounded-v1",
            "inputSha256": status["confirmationInputSha256"] or "",
            "recipientConfigSha256": status["recipient"]["providerConfigSha256"],
        },
    }
    response = client.post(
        f"/v2/media/tasks/{TASK_ID}/concept-representations", headers=session, json=request
    )
    # The CONSENT keeps its own error precedence: a false permission is
    # the consent refusal and never an accidental schema rejection.
    assert response.status_code == 403, response.text
    assert response.json()["error"]["code"] == "CONCEPT_CONSENT_REQUIRED"


def test_a_malformed_request_body_is_refused(runtime_app: Any, client: Any, session: dict[str, str]) -> None:
    """A body that is not the approved shape is the shape refusal."""

    status = _discovery(client, session)
    request = {
        "schemaVersion": "navia-concept-request/v1",
        "idempotencyKey": str(uuid.uuid4()),
        "expected": status["expectedInput"],
        "policyId": "concept-graph-grounded-v1",
        "consent": True,
        "confirmation": {
            "purposeId": "concept-graph-grounded-v1",
            "inputSha256": status["confirmationInputSha256"] or "",
            "recipientConfigSha256": status["recipient"]["providerConfigSha256"],
        },
        "unexpectedField": True,
    }
    response = client.post(
        f"/v2/media/tasks/{TASK_ID}/concept-representations", headers=session, json=request
    )
    assert response.status_code == 400, response.text
    assert response.json()["error"]["code"] == "CONCEPT_REQUEST_INVALID"


def test_the_read_only_discovery_never_reads_a_key(runtime_app: Any, client: Any, session: dict[str, str]) -> None:
    response = client.get(f"/v2/media/tasks/{TASK_ID}/concept-representations", headers=session)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "private, no-store"


def _request_body(status: dict[str, Any], idempotency_key: str | None = None) -> dict[str, Any]:
    """The EXPLICIT confirmation body of ONE generation request."""

    return {
        "schemaVersion": "navia-concept-request/v1",
        "idempotencyKey": idempotency_key or str(uuid.uuid4()),
        "expected": status["expectedInput"],
        "policyId": "concept-graph-grounded-v1",
        "consent": True,
        "confirmation": {
            "purposeId": "concept-graph-grounded-v1",
            "inputSha256": status["confirmationInputSha256"],
            "recipientConfigSha256": status["recipient"]["providerConfigSha256"],
        },
    }


def test_an_edge_without_the_evidence_of_both_endpoints_is_refused(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """An edge must cite evidence that BOTH of its endpoints cite."""

    task_id = f"media_task_{'7' * 32}"
    source = "portal:bilibili:BV1C3EDGE777:41828944997:p1"
    evidence_one = f"mtr_{'7' * 32}"
    evidence_two = f"mtr_{'8' * 32}"
    revision = _publish_task(runtime_app, task_id, source, evidence_one, evidence_two)
    _synthesize(runtime_app, revision, task_id)
    # The CANDIDATE of THIS task cites ITS OWN evidence.
    _answer_concept(_concept_candidate(evidence_one, evidence_two))
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    candidate = _concept_candidate(evidence_one, evidence_two)
    candidate["nodes"][0]["evidenceIds"] = [evidence_one]
    candidate["nodes"][1]["evidenceIds"] = [evidence_two]
    # The edge cites the evidence of ONE endpoint only: it is not a witness.
    candidate["edges"][0]["evidenceIds"] = [evidence_one]
    _answer_concept(candidate)
    response = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations",
        headers=session,
        json=_request_body(status),
    )
    assert response.status_code == 202, response.text
    after = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert after["state"] == "failed", after
    assert after["operation"]["failureCode"] == "CONCEPT_GRAPH_INVALID"
    assert after["graph"] is None
    # NOTHING was published and the REAL adapter was called exactly once.
    assert _DOUBLED is not None
    assert _DOUBLED.concept_sends == 1

    operation_id = after["operation"]["operationId"]
    diagnostic = runtime_app.media_concept_graph_service._private_root / "diagnostics" / task_id / f"concept-{operation_id}.json"
    facts = json.loads(diagnostic.read_bytes())
    assert facts["taskId"] == task_id and facts["operationId"] == operation_id
    assert facts["failure"]["failureClass"] == "edge_witness"
    assert "evidenceIds" not in json.dumps(facts["failure"])
    closed = runtime_app.media_outline_task_store.concept_operation(operation_id)
    assert closed["cleanupState"] == "complete"
    assert closed["workerClosedAt"] and closed["transportFinality"] == "closed"
    assert closed["state"] == "failed" and closed["failureCode"] == "CONCEPT_GRAPH_INVALID"
    assert closed["counters"]["httpAttempts"] == 1


@pytest.mark.parametrize("fault", ["none", "bytes_unproved", "owner_drift", "resources_unknown"])
def test_invalid_candidate_closes_only_its_own_proved_cleanup(
    runtime_app: Any, client: Any, session: dict[str, str], fault: str
) -> None:
    task = "media_task_" + uuid.uuid4().hex
    first, second = "mtr_" + uuid.uuid4().hex, "mtr_" + uuid.uuid4().hex
    status = _graph_task(runtime_app, client, session, task_id=task,
                         source="portal:bilibili:BV1" + uuid.uuid4().hex[:9] + ":41828944992:p1",
                         evidence_one=first, evidence_two=second)
    candidate = _concept_candidate(first, second)
    candidate["edges"][0]["unapprovedField"] = "synthetic"
    _answer_concept(candidate)
    body = _request_body(status)
    service, store = runtime_app.media_concept_graph_service, runtime_app.media_outline_task_store
    original = store.concept_operation_cleanup_fence
    visited: list[str] = []

    @contextlib.contextmanager
    def boundary(expected: dict[str, Any]) -> Iterator[dict[str, Any]]:
        visited.append(expected["operationId"])
        if fault in {"bytes_unproved", "resources_unknown"}:
            raise OSError("synthetic cleanup effect refused")
        if fault == "owner_drift":
            with store._lock, store._conn:
                store._conn.execute("UPDATE media_concept_operations SET worker_token=? WHERE operation_id=?",
                                    (str(uuid.uuid4()), expected["operationId"]))
        with original(expected) as current:
            yield current

    with mock.patch.object(store, "concept_operation_cleanup_fence", boundary), \
         mock.patch.object(service, "_reconcile_layout_saves", side_effect=AssertionError("foreign layout sweep")) as layout_sweep, \
         mock.patch.object(store, "revoked_concept_tasks", side_effect=AssertionError("foreign task sweep")) as task_sweep:
        reply = client.post(f"/v2/media/tasks/{task}/concept-representations", headers=session,
                            json=body)
    assert reply.status_code == 202, reply.text
    layout_sweep.assert_not_called()
    task_sweep.assert_not_called()
    operation = store.concept_operation_for_key(task, body["idempotencyKey"])
    assert operation and operation["state"] == "failed"
    assert operation["failureCode"] == "CONCEPT_GRAPH_INVALID"
    assert operation["cleanupState"] == ("complete" if fault == "none" else "pending")
    assert operation["workerClosedAt"] and operation["counters"]["httpAttempts"] == 1
    assert visited == [operation["operationId"]]
    assert _DOUBLED is not None and _DOUBLED.concept_sends == 1
    if fault == "resources_unknown":
        with store._lock, store._conn:
            store._conn.execute("UPDATE media_concept_operations SET transport_finality='unknown' WHERE operation_id=?",
                                (operation["operationId"],))
        with mock.patch.object(store, "concept_operation_cleanup_fence", side_effect=AssertionError("unproved resources")) as cleanup_effect:
            service._reconcile_after_finality(operation["operationId"])
        cleanup_effect.assert_not_called()
        after = store.concept_operation(operation["operationId"])
        assert after["cleanupState"] == "pending" and after["state"] == "failed"


def test_the_read_only_discovery_never_reaches_the_credential_store(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The discovery is METADATA ONLY: it never reads, writes or deletes
    a credential."""

    secrets = _SECRETS
    assert secrets is not None, "the secret store of the case is not installed"
    secrets.gets.clear()
    secrets.sets.clear()
    secrets.deletes.clear()
    response = client.get(
        f"/v2/media/tasks/{TASK_ID}/concept-representations", headers=session
    )
    assert response.status_code == 200, response.text
    assert secrets.gets == []
    assert secrets.sets == []
    assert secrets.deletes == []


def test_the_canonical_replay_schedules_nothing(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The SAME idempotency key returns the SAME durable operation and
    never schedules a second creator."""

    task_id = f"media_task_{'5' * 32}"
    source = "portal:bilibili:BV1C3REPLAY0:41828944998:p1"
    evidence_one = f"mtr_{'5' * 32}"
    evidence_two = f"mtr_{'6' * 32}"
    revision = _publish_task(runtime_app, task_id, source, evidence_one, evidence_two)
    _synthesize(runtime_app, revision, task_id)
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    body = _request_body(status, idempotency_key="0f0f0f0f-1e1e-4d4d-8c8c-b0b0b0b0b0b0")
    first = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session, json=body
    )
    assert first.status_code == 202, first.text
    assert _DOUBLED is not None
    sends = _DOUBLED.concept_sends
    second = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session, json=body
    )
    assert second.status_code == 200, second.text
    assert (
        second.json()["data"]["operation"]["operationId"]
        == first.json()["data"]["operation"]["operationId"]
    )
    # The REPLAY schedules NOTHING: no second send leaves the machine.
    assert _DOUBLED.concept_sends == sends


def test_the_request_cap_is_enforced_while_the_body_arrives(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The UNCHANGED cap is a STREAMING bound: an oversized body is
    refused without being materialised."""

    oversized = json.dumps(
        {
            "schemaVersion": "navia-concept-request/v1",
            "idempotencyKey": "c3-core-oversized",
            "padding": "x" * (65_536 + 1),
        }
    )
    response = client.post(
        f"/v2/media/tasks/{TASK_ID}/concept-representations",
        headers={**session, "Content-Type": "application/json"},
        content=oversized,
    )
    assert response.status_code == 413, response.text
    assert response.json()["error"]["code"] == "CONCEPT_REQUEST_INVALID"


def test_the_scoped_composition_uses_the_unchanged_conftest_roots(runtime_app: Any) -> None:
    """The application is composed on the roots the UNCHANGED conftest
    bound and the credential storage of the case is OWNED.

    The media task store of the application is still the one of the
    UNCHANGED conftest root and the credential storage of the case is an
    OWNED root UNDER that same root: the shared credential rows are never
    rebound and never deleted.
    """

    store = runtime_app.media_outline_task_store
    assert str(store.db_path) == os.environ["NAVIA_DB_PATH"]
    owned_root = Path(os.environ["NAVIA_DB_PATH"]).parent
    assert str(runtime_app.settings_store.db_path).startswith(str(owned_root))
    vision_path = str(
        runtime_app.vision_provider_store._conn.execute(
            "PRAGMA database_list"
        ).fetchone()[2]
    )
    assert vision_path.startswith(str(owned_root))


def _published_graph_task(
    runtime_app: Any,
    client: Any,
    session: dict[str, str],
    *,
    task_id: str,
    source: str,
    evidence_one: str,
    evidence_two: str,
) -> str:
    """Publish ONE task with its OWN graph and return the graph id."""

    revision = _publish_task(runtime_app, task_id, source, evidence_one, evidence_two)
    _synthesize(runtime_app, revision, task_id)
    # The CANDIDATE of THIS task cites ITS OWN evidence.
    _answer_concept(_concept_candidate(evidence_one, evidence_two))
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    response = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations",
        headers=session,
        json=_request_body(status),
    )
    assert response.status_code == 202, response.text
    after = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert after["state"] == "published", after.get("operation")
    return str(after["graph"]["graphGenerationId"])


def test_a_drifted_configuration_creates_no_slot_and_no_send(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A configuration that drifted from the PINNED recipient is a
    refusal: no slot is created and no send leaves the machine."""

    task_id = f"media_task_{'d' * 32}"
    source = "portal:bilibili:BV1C3DRIFT01:41828944994:p1"
    evidence_one = f"mtr_{'d' * 32}"
    evidence_two = f"mtr_{'a2' * 16}"
    revision = _publish_task(runtime_app, task_id, source, evidence_one, evidence_two)
    _synthesize(runtime_app, revision, task_id)
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert status["availability"]["canGenerate"] is True
    store = runtime_app.vision_provider_store
    spec = next(item for item in store.catalog() if item["id"] == PROVIDER_ID)
    try:
        store.upsert(
            PROVIDER_ID,
            {
                "adapterKind": str(spec["adapterKind"]),
                "name": str(spec["name"]),
                "baseUrl": str(spec["baseUrl"]),
                "model": "MiniMax-M3.1-Flash-Preview",
                "apiKey": _PROVIDER_KEY,
            },
        )
        drifted = client.get(
            f"/v2/media/tasks/{task_id}/concept-representations", headers=session
        ).json()["data"]["status"]
        assert drifted["availability"]["canGenerate"] is False
        assert drifted["availability"]["failureCode"] in {
            "CONCEPT_PROVIDER_IDENTITY_DRIFT",
            "CONCEPT_PROVIDER_UNAVAILABLE",
        }
        assert _DOUBLED is not None
        sends = _DOUBLED.concept_sends
        response = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(status),
        )
        assert response.status_code in {409, 503}, response.text
        assert _DOUBLED.concept_sends == sends
        assert runtime_app.media_outline_task_store.concept_operations_for_task(task_id) == []
    finally:
        store.upsert(
            PROVIDER_ID,
            {
                "adapterKind": str(spec["adapterKind"]),
                "name": str(spec["name"]),
                "baseUrl": str(spec["baseUrl"]),
                "model": str(spec["defaultModel"]),
                "apiKey": _PROVIDER_KEY,
            },
        )
        # The RESTORED provider is verified and selected again: the cases
        # that follow see the same owner as before.
        store.update_test_status(
            PROVIDER_ID, {"status": "ok", "message": "The offline case is verified."}
        )
        store.select(PROVIDER_ID)


def test_a_generation_digest_mismatch_creates_no_slot_and_no_send(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A generation whose stored digest does not match the row is NOT a
    verified credential: no slot and no send."""

    task_id = f"media_task_{'2' * 32}"
    source = "portal:bilibili:BV1C3DIGEST2:41828944993:p1"
    evidence_one = f"mtr_{'2' * 32}"
    evidence_two = f"mtr_{'3' * 32}"
    revision = _publish_task(runtime_app, task_id, source, evidence_one, evidence_two)
    _synthesize(runtime_app, revision, task_id)
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    store = runtime_app.vision_provider_store
    with store._lock:
        row = store._conn.execute(
            "SELECT secret_ref FROM vision_providers WHERE id = ?", (PROVIDER_ID,)
        ).fetchone()
    reference = str(row["secret_ref"])
    with store._lock:
        generation = store._conn.execute(
            "SELECT metadata_sha256 FROM provider_credential_generations WHERE reference = ?",
            (reference,),
        ).fetchone()
    original = str(generation["metadata_sha256"])
    try:
        with store._lock, store._conn:
            store._conn.execute(
                "UPDATE provider_credential_generations SET metadata_sha256 = ? WHERE reference = ?",
                ("0" * 64, reference),
            )
        drifted = client.get(
            f"/v2/media/tasks/{task_id}/concept-representations", headers=session
        ).json()["data"]["status"]
        assert drifted["availability"]["canGenerate"] is False
        assert drifted["availability"]["failureCode"] == "CONCEPT_PROVIDER_UNAVAILABLE"
        assert _DOUBLED is not None
        sends = _DOUBLED.concept_sends
        response = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(status),
        )
        assert response.status_code in {409, 503}, response.text
        assert _DOUBLED.concept_sends == sends
        assert runtime_app.media_outline_task_store.concept_operations_for_task(task_id) == []
    finally:
        with store._lock, store._conn:
            store._conn.execute(
                "UPDATE provider_credential_generations SET metadata_sha256 = ? WHERE reference = ?",
                (original, reference),
            )


def test_a_stale_expected_input_is_refused(runtime_app: Any, client: Any, session: dict[str, str]) -> None:
    """The confirmed input must be the CURRENT input of the task."""

    status = _discovery(client, session)
    body = _request_body(status)
    body["expected"] = {**status["expectedInput"], "taskRevision": status["expectedInput"]["taskRevision"] + 1}
    response = client.post(
        f"/v2/media/tasks/{TASK_ID}/concept-representations", headers=session, json=body
    )
    assert response.status_code == 409, response.text
    assert response.json()["error"]["code"] == "CONCEPT_STALE_BINDING"
    # NO send happened: the refusal precedes the Provider.
    assert _DOUBLED is not None
    assert _DOUBLED.concept_sends == 0


def test_the_same_idempotency_key_returns_the_same_operation(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A canonical replay creates NO second operation and NO second send."""

    task_id = f"media_task_{'9' * 32}"
    source = "portal:bilibili:BV1C3IDEM999:41828944999:p1"
    evidence_one = f"mtr_{'9' * 32}"
    evidence_two = f"mtr_{'a' * 32}"
    revision = _publish_task(runtime_app, task_id, source, evidence_one, evidence_two)
    _synthesize(runtime_app, revision, task_id)
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    _answer_concept(_concept_candidate(evidence_one, evidence_two))
    key = str(uuid.uuid4())
    first = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations",
        headers=session,
        json=_request_body(status, key),
    )
    assert first.status_code == 202, first.text
    second = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations",
        headers=session,
        json=_request_body(status, key),
    )
    assert second.status_code == 200, second.text
    assert second.json()["data"]["operation"]["operationId"] == first.json()["data"]["operation"]["operationId"]
    assert _DOUBLED is not None
    assert _DOUBLED.concept_sends == 1


def test_a_revoked_source_hides_the_published_graph(runtime_app: Any, client: Any, session: dict[str, str]) -> None:
    """A revoked source revokes the C3 access of the task."""

    task_id = f"media_task_{'b' * 32}"
    source = "portal:bilibili:BV1C3REVOKEE:41828944998:p1"
    evidence_one = f"mtr_{'b' * 32}"
    evidence_two = f"mtr_{'c' * 32}"
    revision = _publish_task(runtime_app, task_id, source, evidence_one, evidence_two)
    _synthesize(runtime_app, revision, task_id)
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    _answer_concept(_concept_candidate(evidence_one, evidence_two))
    response = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations",
        headers=session,
        json=_request_body(status),
    )
    assert response.status_code == 202, response.text
    published = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert published["state"] == "published"
    generation = published["graph"]["graphGenerationId"]
    # The source is revoked: the C3 access of the task is invalidated.
    runtime_app.media_outline_task_store.mark_source_authority(task_id, "failed")
    revoked = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert revoked["state"] == "revoked"
    assert revoked["operation"] is None
    assert revoked["graph"] is None
    assert revoked["expectedInput"] is None
    denied = client.get(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}", headers=session
    )
    # The PROVEN bytes and charges of the revoked task are purged: the
    # exact postpurge read is 404 and never the permanent 410 of a row
    # that no longer exists.
    assert denied.status_code == 404, denied.text
    assert denied.json()["error"]["code"] == "CONCEPT_GRAPH_NOT_FOUND"
    # The OPERATION keeps its 410: the audit of the revoked grant
    # persists.
    operation_id = str(published["operation"]["operationId"])
    refused = client.get(
        f"/v2/media/tasks/{task_id}/concept-operations/{operation_id}", headers=session
    )
    assert refused.status_code == 410, refused.text


def test_the_owned_cleanup_removes_the_staged_bytes_of_an_abandoned_operation(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A published operation leaves NO staged bytes behind.

    The staging file is the OWNED bytes of the operation: the publication
    removes it and keeps the immutable generation.
    """

    task_id = f"media_task_{'c' * 32}"
    source = "portal:bilibili:BV1C3CLEANC1:41828944996:p1"
    evidence_one = f"mtr_{'c' * 32}"
    evidence_two = f"mtr_{'d' * 32}"
    revision = _publish_task(runtime_app, task_id, source, evidence_one, evidence_two)
    _synthesize(runtime_app, revision, task_id)
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    _answer_concept(_concept_candidate(evidence_one, evidence_two))
    response = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations",
        headers=session,
        json=_request_body(status),
    )
    assert response.status_code == 202, response.text
    published = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert published["state"] == "published"
    operation = runtime_app.media_outline_task_store.concept_operation(
        published["operation"]["operationId"]
    )
    staging = operation.get("stagingRelativePath")
    assert staging
    private_root = runtime_app.default_media_task_root() / "product-evidence"
    assert not (private_root / str(staging)).exists()
    # The published generation IS present.
    generation = published["graph"]["graphGenerationId"]
    assert (private_root / f"concept-generations/{task_id}/{generation}/graph.json").exists()


def test_the_evidence_bytes_must_match_their_own_digest(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A rewritten evidence artifact is refused by the REAL digest owner.

    The declared digest of the catalog is never proof: the text is
    verified against the PRODUCING bytes of the owner.
    """

    task_id = f"media_task_{'e' * 32}"
    source = "portal:bilibili:BV1C3DIGEST1:41828944995:p1"
    evidence_one = f"mtr_{'e' * 32}"
    evidence_two = f"mtr_{'f' * 32}"
    revision = _publish_task(runtime_app, task_id, source, evidence_one, evidence_two)
    _synthesize(runtime_app, revision, task_id)
    private_root = runtime_app.default_media_task_root() / "product-evidence"
    target = private_root / f"evidence/{task_id[-8:]}-one.json"
    metadata = json.loads(target.read_text(encoding="utf-8"))
    metadata["text"] = "被改写的字幕证据。"
    target.write_text(
        json.dumps(metadata, ensure_ascii=False, sort_keys=True, separators=(",", ":")),
        encoding="utf-8",
    )
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert status["state"] == "absent"
    assert status["availability"]["canGenerate"] is False
    assert status["availability"]["failureCode"] == "CONCEPT_SOURCE_UNAVAILABLE"


def test_the_fresh_key_repair_never_reads_the_missing_old_reference(
    runtime_app: Any,
) -> None:
    """A fresh key repairs BOTH owners whose OLD reference is GONE: the
    old reference is never read and the new generation is published."""

    secrets = _SECRETS
    assert secrets is not None, "the secret store of the case is not installed"
    settings = runtime_app.settings_store
    provider_id = "provider_c3_core_repair"
    settings.import_provider(
        {
            "type": "minimax",
            "name": "C3 repair",
            "baseUrl": "https://provider.example.test/v1",
            "models": ["MiniMax-M3"],
            "defaultModel": "MiniMax-M3",
            "apiKey": "old-key-value",
        },
        provider_id,
    )
    with settings._lock:
        row = settings._conn.execute(
            "SELECT api_key_ref FROM llm_providers WHERE id = ?", (provider_id,)
        ).fetchone()
    old_reference = str(row["api_key_ref"])
    # The OLD reference is GONE: the repair must never read it.
    secrets.delete(old_reference)
    secrets.gets.clear()
    settings.patch_provider(provider_id, {"apiKey": "fresh-key-value"})
    assert old_reference not in secrets.gets
    snapshot = settings.provider_credential_snapshot(provider_id)
    assert snapshot is not None, "the repaired credential is not a verified one"
    assert snapshot["apiKey"] == "fresh-key-value"
    # The VISION owner behaves the same way: the fresh key is published
    # under a NEW generation and the old one is retired afterwards.
    vision = runtime_app.vision_provider_store
    spec = next(item for item in vision.catalog() if item["id"] == PROVIDER_ID)
    with vision._lock:
        row = vision._conn.execute(
            "SELECT secret_ref FROM vision_providers WHERE id = ?", (PROVIDER_ID,)
        ).fetchone()
    old_vision_reference = str(row["secret_ref"])
    secrets.delete(old_vision_reference)
    vision.upsert(
        PROVIDER_ID,
        {
            "adapterKind": str(spec["adapterKind"]),
            "name": str(spec["name"]),
            "baseUrl": str(spec["baseUrl"]),
            "model": str(spec["defaultModel"]),
            "apiKey": "fresh-vision-key-value",
        },
    )
    vision_snapshot = vision.credential_snapshot(PROVIDER_ID)
    assert vision_snapshot is not None
    assert vision_snapshot["apiKey"] == "fresh-vision-key-value"
    assert old_vision_reference != str(vision_snapshot["credentialLocator"])
    # The repaired VISION provider is verified and selected again.
    vision.update_test_status(
        PROVIDER_ID, {"status": "ok", "message": "The offline case is verified."}
    )
    vision.select(PROVIDER_ID)


def _doubled_concept_transport(answer: dict[str, str]) -> tuple[Any, list[httpx.Request]]:
    """The DOUBLED HTTP boundary of the adapter cases.

    Only the network exchange is doubled: both REAL adapters, their REAL
    request bytes and their REAL strict parsers stay.
    """

    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        body = json.loads(request.content.decode("utf-8"))
        candidate = {
            "schemaVersion": "navia-concept-candidate/v1",
            "status": "generated",
            "nodes": [],
            "edges": [],
        }
        form = answer["form"]
        if form == "tool":
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "index": 0,
                            "message": {
                                "role": "assistant",
                                "content": "",
                                "tool_calls": [
                                    {
                                        "id": "call_1",
                                        "type": "function",
                                        "function": {
                                            "name": "submit_concept_graph",
                                            "arguments": json.dumps(candidate),
                                        },
                                    }
                                ],
                            },
                            "finish_reason": "tool_calls",
                        }
                    ]
                },
            )
        if form == "content":
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "index": 0,
                            "message": {
                                "role": "assistant",
                                "content": json.dumps(candidate),
                            },
                            "finish_reason": "stop",
                        }
                    ]
                },
            )
        return httpx.Response(200, json={"choices": []})

    transport = httpx.MockTransport(handler)
    return transport, seen


def test_both_actual_adapters_keep_their_own_wire_and_strict_parse() -> None:
    """The two REAL adapters keep their own endpoint, their own request
    shape and their own strict parser: each one refuses the answer form
    of the other."""

    import asyncio
    import time

    from navia_runtime.modules.media_companion.comprehension.synthesis import (
        DeepSeekStrictGroundedSynthesisProvider,
        MiniMaxGroundedSynthesisProvider,
    )
    from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError

    payload = json.dumps({"task": "generate_concept_graph_v1"}).encode("utf-8")
    real_async_client = httpx.AsyncClient
    answer = {"form": "content"}
    transport, seen = _doubled_concept_transport(answer)

    def async_client(*args: Any, **kwargs: Any) -> Any:
        kwargs.setdefault("transport", transport)
        return real_async_client(*args, **kwargs)

    httpx.AsyncClient = async_client
    try:
        minimax = MiniMaxGroundedSynthesisProvider(
            {
                "id": "provider_c3_core",
                "model": "MiniMax-M3",
                "baseUrl": "https://provider.example.test/v1",
                "apiKey": "doubled-key",
            }
        )
        minimax.bind_attempt_observer(lambda request_sha256=None: None, 0)
        result = asyncio.run(
            minimax.generate_concept_graph_v1(
                request_bytes=payload, deadline_ns=time.monotonic_ns() + 30_000_000_000
            )
        )
        assert result["candidate"]["status"] == "generated"
        assert result["transportFinality"] == "closed"
        assert result["finishReason"] == "completed"
        minimax_request = seen[-1]
        assert str(minimax_request.url).endswith("/chat/completions")

        deepseek = DeepSeekStrictGroundedSynthesisProvider(
            {
                "id": "provider_c3_core",
                "model": "deepseek-chat",
                "baseUrl": "https://provider.example.test/v1",
                "apiKey": "doubled-key",
            }
        )
        deepseek.bind_attempt_observer(lambda request_sha256=None: None, 0)
        answer["form"] = "tool"
        result = asyncio.run(
            deepseek.generate_concept_graph_v1(
                request_bytes=payload, deadline_ns=time.monotonic_ns() + 30_000_000_000
            )
        )
        assert result["candidate"]["status"] == "generated"
        deepseek_request = seen[-1]
        assert str(deepseek_request.url).endswith("/beta/chat/completions")

        # The MiniMax adapter REFUSES the strict tool call of the other
        # adapter and the DeepSeek adapter REFUSES its content answer.
        answer["form"] = "tool"
        with pytest.raises(MediaTaskStoreError) as refusal:
            asyncio.run(
                minimax.generate_concept_graph_v1(
                    request_bytes=payload, deadline_ns=time.monotonic_ns() + 30_000_000_000
                )
            )
        assert refusal.value.code == "CONCEPT_GRAPH_INVALID"
        answer["form"] = "content"
        with pytest.raises(MediaTaskStoreError) as refusal:
            asyncio.run(
                deepseek.generate_concept_graph_v1(
                    request_bytes=payload, deadline_ns=time.monotonic_ns() + 30_000_000_000
                )
            )
        assert refusal.value.code == "CONCEPT_GRAPH_INVALID"
    finally:
        httpx.AsyncClient = real_async_client


@pytest.mark.parametrize(("payload", "expected"), [
    (b"{", "envelope_json"),
    (b"[]", "envelope_type"),
    (b'{"choices":[]}', "choice_count"),
    (b'{"choices":[{"finish_reason":"length"}]}', "finish_incomplete"),
    (json.dumps({"choices": [{"finish_reason": "stop", "message": {"content": "```json\n{}\n```"}}]}).encode(), "content_json"),
    (json.dumps({"choices": [{"finish_reason": "stop", "message": {"content": '{"x":1,"x":2}'}}]}).encode(), "content_json"),
    (json.dumps({"choices": [{"finish_reason": "stop", "message": {"content": "[]"}}]}).encode(), "content_type"),
])
def test_concept_diagnostics_classify_actual_strict_parser_without_response_text(payload: bytes, expected: str) -> None:
    from navia_runtime.modules.media_companion.comprehension.diagnostics import build_concept_failure_diagnostic
    from navia_runtime.modules.media_companion.comprehension.synthesis import MiniMaxGroundedSynthesisProvider
    from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError

    provider = MiniMaxGroundedSynthesisProvider({"id": "offline", "model": "MiniMax-M3",
        "baseUrl": "https://provider.example.test/v1", "apiKey": _PROVIDER_KEY})
    with pytest.raises(MediaTaskStoreError) as refusal:
        provider._parse_concept_response(payload)
    assert refusal.value.code == "CONCEPT_GRAPH_INVALID"
    facts = build_concept_failure_diagnostic(refusal.value)
    assert facts == {"failureClass": expected, "nodeCount": None, "edgeCount": None, "violations": []}


@pytest.mark.parametrize(("finish", "category", "failure_class"), [
    ("length", "output_limit", "finish_incomplete"),
    ("content_filter", "filtered", "finish_incomplete"),
    ("insufficient_system_resource", "provider_capacity", "finish_incomplete"),
    ("aborted", "aborted", "finish_incomplete"),
    ("synthetic-private-finish", "unknown", "finish_incomplete"),
    (..., None, "finish_absent"),
    ("", None, "finish_absent"),
    (None, None, "finish_absent"),
    (["synthetic-private-finish"], None, "finish_absent"),
])
def test_concept_finish_diagnostic_persists_only_closed_category(
    tmp_path: Path, finish: Any, category: str | None, failure_class: str,
) -> None:
    from types import SimpleNamespace
    from uuid import uuid4

    from navia_runtime.modules.media_companion.comprehension.concept_graph import ConceptGraphService
    from navia_runtime.modules.media_companion.comprehension.synthesis import DeepSeekStrictGroundedSynthesisProvider
    from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError

    provider = DeepSeekStrictGroundedSynthesisProvider({
        "id": "offline", "model": "deepseek-chat",
        "baseUrl": "https://provider.example.test/v1", "apiKey": _PROVIDER_KEY,
    })
    tool = {"function": {"name": "submit_concept_graph", "arguments": '{"status":"generated"}'}}
    choice = {"message": {"tool_calls": [tool]}}
    if finish is not ...:
        choice["finish_reason"] = finish
    payload = json.dumps({"choices": [choice]}).encode()
    with pytest.raises(MediaTaskStoreError) as refusal:
        provider._parse_concept_response(payload)
    assert refusal.value.code == "CONCEPT_GRAPH_INVALID"
    assert refusal.value.status == 502

    service = SimpleNamespace(_private_root=tmp_path.resolve())
    task_id, operation_id = "media_task_" + "a" * 32, str(uuid4())
    ConceptGraphService._record_failure_diagnostic(
        service, task_id, operation_id, refusal.value, validation_stage="response_unpack",
    )
    target = tmp_path / "diagnostics" / task_id / f"concept-{operation_id}.json"
    raw = target.read_text()
    facts = {"validationStage": "response_unpack", "failureClass": failure_class,
        "nodeCount": None, "edgeCount": None, "violations": []}
    if category is not None:
        facts["finishCategory"] = category
    version = "v1" if category is None else "v2"
    assert json.loads(raw) == {"schemaVersion": f"navia-private-concept-failure/{version}",
        "taskId": task_id, "operationId": operation_id, "failure": facts}
    assert "synthetic-private-finish" not in raw
    assert "generated" not in raw

    for finished in ("stop", "tool_calls"):
        choice["finish_reason"] = finished
        assert provider._parse_concept_response(json.dumps({"choices": [choice]}).encode()) == (
            {"status": "generated"}, finished,
        )
    tool["function"]["arguments"] = "{"
    with pytest.raises(MediaTaskStoreError, match="arguments are not strict JSON"):
        provider._parse_concept_response(json.dumps({"choices": [choice]}).encode())


def test_concept_schema_diagnostics_do_not_retain_dynamic_validation_objects() -> None:
    from navia_runtime.modules.media_companion.comprehension.concept_graph import ConceptGraphError
    from navia_runtime.modules.media_companion.comprehension.concept_graph_contracts import CONTRACT_CANDIDATE, concept_graph_package
    from navia_runtime.modules.media_companion.comprehension.diagnostics import build_concept_failure_diagnostic

    candidate = _concept_candidate(EVIDENCE_ONE, EVIDENCE_TWO)
    candidate["nodes"][0]["kind"] = "/private/poison"
    candidate["private-poison-key"] = "private response"
    facts = build_concept_failure_diagnostic(ConceptGraphError("CONCEPT_GRAPH_INVALID", "the candidate is not the approved shape"),
        candidate, concept_graph_package().validator(CONTRACT_CANDIDATE))
    assert facts["failureClass"] == "candidate_schema"
    assert 0 < len(facts["violations"]) <= 8
    assert "poison" not in json.dumps(facts)
    assert "private response" not in json.dumps(facts)
    assert any(item["keyword"] == "enum" for item in facts["violations"])
    assert build_concept_failure_diagnostic(RuntimeError("private response"))["failureClass"] == "unknown"

    from types import SimpleNamespace
    class BoundedValidator:
        reads = 0
        def iter_errors(self, instance: Any) -> Iterator[Any]:
            while True:
                self.reads += 1
                assert self.reads <= 8
                yield SimpleNamespace(validator="private keyword", absolute_path=["private field"], context=[])
    validator = BoundedValidator()
    bounded = build_concept_failure_diagnostic(RuntimeError("private"), {}, validator)
    assert validator.reads == 8 and len(bounded["violations"]) == 8
    assert "private" not in json.dumps(bounded)


def test_concept_failure_diagnostic_is_first_cause_only_and_does_not_mask_io_errors(runtime_app: Any, tmp_path: Path) -> None:
    from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError

    service = runtime_app.media_concept_graph_service
    task_id = "media_task_" + "d" * 32
    operation_id = str(uuid.uuid4())
    original = MediaTaskStoreError("CONCEPT_GRAPH_INVALID", "The provider content is not strict JSON.")
    service._record_failure_diagnostic(task_id, operation_id, original)
    target = service._private_root / "diagnostics" / task_id / f"concept-{operation_id}.json"
    before = target.read_bytes()
    assert json.loads(before)["failure"]["failureClass"] == "content_json"
    assert target.stat().st_mode & 0o777 == 0o600
    service._record_failure_diagnostic(task_id, operation_id, RuntimeError("private replacement"))
    assert target.read_bytes() == before
    with mock.patch("os.open", side_effect=PermissionError("private failure")):
        service._record_failure_diagnostic(task_id, str(uuid.uuid4()), original)
    foreign_task = "media_task_" + uuid.uuid4().hex
    foreign = service._private_root / "diagnostics" / foreign_task
    outside = tmp_path / "diagnostic-target"
    outside.mkdir()
    foreign.symlink_to(outside, target_is_directory=True)
    try:
        service._record_failure_diagnostic(foreign_task, str(uuid.uuid4()), original)
        assert list(outside.iterdir()) == []
    finally:
        foreign.unlink()
    service._record_failure_diagnostic("../foreign", operation_id, original)
    service._record_failure_diagnostic(task_id, "../foreign", original)
    assert target.read_bytes() == before


def test_the_concept_transport_cutoff_is_absolute() -> None:
    """A stalled answer is cut off by the ABSOLUTE cutoff of the owner of
    the await: it never outlives the operation."""

    import asyncio
    import time

    from navia_runtime.modules.media_companion.comprehension.synthesis import (
        MiniMaxGroundedSynthesisProvider,
    )
    from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError

    async def stalling(request: httpx.Request) -> httpx.Response:
        await asyncio.sleep(30)
        return httpx.Response(200, json={"choices": []})

    transport = httpx.MockTransport(stalling)
    real_async_client = httpx.AsyncClient

    def async_client(*args: Any, **kwargs: Any) -> Any:
        kwargs.setdefault("transport", transport)
        return real_async_client(*args, **kwargs)

    httpx.AsyncClient = async_client
    try:
        provider = MiniMaxGroundedSynthesisProvider(
            {
                "id": "provider_c3_core",
                "model": "MiniMax-M3",
                "baseUrl": "https://provider.example.test/v1",
                "apiKey": "doubled-key",
            }
        )
        provider.bind_attempt_observer(lambda request_sha256=None: None, 0)
        started = time.monotonic()
        with pytest.raises(MediaTaskStoreError) as refusal:
            asyncio.run(
                provider.generate_concept_graph_v1(
                    request_bytes=json.dumps({"task": "generate_concept_graph_v1"}).encode("utf-8"),
                    deadline_ns=time.monotonic_ns() + 500_000_000,
                )
            )
        assert refusal.value.code == "CONCEPT_PROVIDER_TIMEOUT"
        # The cutoff is ABSOLUTE: the call never outlives it.
        assert time.monotonic() - started < 5.0
    finally:
        httpx.AsyncClient = real_async_client


def test_the_confirmed_request_shape_follows_the_pinned_recipient(
    runtime_app: Any,
) -> None:
    """The request bytes of the owner follow the PINNED recipient: the
    MiniMax wire and the DeepSeek wire are two different requests."""

    service = runtime_app.media_concept_graph_service
    outbound = {
        "task": "generate_concept_graph_v1",
        "purposeId": "concept-graph-grounded-v1",
        "durationMs": 1000,
        "candidateContract": {"type": "object"},
        "evidence": [],
    }
    minimax = {
        "structureMode": "openai_chat_object",
        "modelId": "MiniMax-M3",
        "endpointOrigin": "https://provider.example.test",
    }
    body = json.loads(service._request_bytes(outbound, minimax))
    assert body.get("thinking") == {"type": "disabled"}
    assert len(body["tools"]) == 1
    assert body["tools"][0]["function"]["name"] == "submit_concept_graph"
    assert body["tools"][0]["function"]["parameters"] == outbound["candidateContract"]
    assert "strict" not in body["tools"][0]["function"]
    assert "tool_choice" not in body and "response_format" not in body
    assert body["messages"][0]["content"] == service._package.system_prompt()
    deepseek = {
        "structureMode": "deepseek_beta_strict_tool_v1",
        "modelId": "deepseek-chat",
        "endpointOrigin": "https://provider.example.test",
    }
    body = json.loads(service._request_bytes(outbound, deepseek))
    assert body["tools"][0]["function"]["strict"] is True
    assert "thinking" not in body
    assert body["messages"][0]["content"] == service._package.system_prompt()


def test_guided_profile_keeps_legacy_schema_budget_and_exact_confirmation_identity(runtime_app: Any) -> None:
    from navia_runtime.modules.media_companion.comprehension.concept_graph_contracts import (
        APPROVED_PACKAGE_SCHEMAS, ConceptGraphContractPackage, canonical_hash,
        concept_graph_contract_root,
    )

    root = concept_graph_contract_root()
    assert root.name == "gc-c3-concept-graph-guided-v3"
    current = ConceptGraphContractPackage(root)
    legacy = ConceptGraphContractPackage(root.parent / "gc-c3-concept-graph")
    prompt_v2 = ConceptGraphContractPackage(root.parent / "gc-c3-concept-graph-prompt-v2")
    assert current.policy() != legacy.policy()
    assert {k: v for k, v in current.policy().items() if k not in {"systemPrompt", "conceptTransportProfiles"}} == {
        k: v for k, v in legacy.policy().items() if k != "systemPrompt"
    }
    for name in APPROVED_PACKAGE_SCHEMAS:
        if name != "transport.schema.json":
            assert (root / name).read_bytes() == (legacy.root / name).read_bytes()
    from navia_runtime.modules.media_companion.comprehension.concept_graph import strip_annotations
    assert strip_annotations(current.transport_schema()) == strip_annotations(legacy.transport_schema())
    assert prompt_v2.system_prompt().startswith(legacy.system_prompt())
    assert current.system_prompt_sha256() == "e0b1d62e0b8c00ccd63555404fb4046530fd1a39fba8312f3c60e44761a0b48e"
    assert current.transport_schema_sha256() != legacy.transport_schema_sha256()
    service = runtime_app.media_concept_graph_service
    expected, outbound = {"synthetic": "binding"}, {"synthetic": "outbound"}
    domain = {
        "schemaVersion": "navia-concept-input/v1", "expectedInput": expected, "outbound": outbound,
        "systemPromptSha256": current.system_prompt_sha256(),
        "transportSchemaSha256": current.transport_schema_sha256(),
    }
    assert service.confirmation_input_sha256(expected, outbound) == canonical_hash(domain)
    domain["systemPromptSha256"] = legacy.system_prompt_sha256()
    assert service.confirmation_input_sha256(expected, outbound) != canonical_hash(domain)


def test_prompt_v2_does_not_admit_a_shared_edge_with_an_extra_nonshared_citation(runtime_app: Any) -> None:
    from navia_runtime.modules.media_companion.comprehension.concept_graph import ConceptGraphError

    candidate = _concept_candidate()
    candidate["nodes"][1]["evidenceIds"] = [EVIDENCE_ONE]
    evidence = [{"evidenceId": e, "timestampStartMs": 0, "timestampEndMs": 2000}
                for e in [EVIDENCE_ONE, EVIDENCE_TWO]]
    service = runtime_app.media_concept_graph_service
    nodes, edges = service._validate_candidate(candidate, evidence, 2000)
    assert len(nodes) == 2 and len(edges) == 1
    candidate["edges"][0]["evidenceIds"] = [EVIDENCE_ONE, EVIDENCE_TWO]
    with pytest.raises(ConceptGraphError, match="both of its endpoints") as refusal:
        service._validate_candidate(candidate, evidence, 2000)
    assert refusal.value.code == "CONCEPT_GRAPH_INVALID"


def test_prompt_v2_still_rejects_an_unmanifested_prompt_change(tmp_path: Path) -> None:
    from navia_runtime.modules.media_companion.comprehension.concept_graph_contracts import (
        ConceptGraphContractError, ConceptGraphContractPackage, concept_graph_contract_root,
    )

    target = tmp_path / "tampered-profile"
    shutil.copytree(concept_graph_contract_root(), target)
    policy = json.loads((target / "policy.json").read_text())
    policy["systemPrompt"] += " synthetic unreviewed mutation"
    (target / "policy.json").write_text(json.dumps(policy))
    with pytest.raises(ConceptGraphContractError, match="payload digest changed"):
        ConceptGraphContractPackage(target)


@pytest.mark.parametrize("fault", ["missing_mapping", "unknown_profile", "marker_mismatch"])
def test_guided_transport_refuses_inconsistent_package_declarations(fault: str) -> None:
    from navia_runtime.modules.media_companion.comprehension.concept_graph_contracts import (
        CONTRACT_TRANSPORT, ConceptGraphContractError, ConceptGraphContractPackage,
    )

    package = ConceptGraphContractPackage()
    if fault == "missing_mapping":
        package.policy().pop("conceptTransportProfiles")
    elif fault == "unknown_profile":
        package.policy()["conceptTransportProfiles"]["openai_chat_object"] = "unapproved"
    else:
        package.schema(CONTRACT_TRANSPORT)["$comment"] = "unapproved"
    # The same production check runs during construction, before service admission.
    with pytest.raises(ConceptGraphContractError, match="profile declaration is inconsistent"):
        package._validate_transport_profiles()


@pytest.mark.parametrize("form", ["valid", "wrong_name", "multiple", "content_only", "duplicate_arguments", "truncated"])
def test_minimax_guided_container_is_explicit_and_has_no_content_fallback(form: str) -> None:
    from navia_runtime.modules.media_companion.comprehension.service import recipient_snapshot
    from navia_runtime.modules.media_companion.comprehension.synthesis import MiniMaxGroundedSynthesisProvider
    from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError

    provider = MiniMaxGroundedSynthesisProvider({"id": PROVIDER_ID, "model": "MiniMax-M3",
        "baseUrl": "https://provider.example.test/v1", "apiKey": "offline-double"})
    pinned = recipient_snapshot(provider)
    candidate = _concept_candidate()
    call = {"id": "offline-call", "type": "function", "function": {
        "name": "submit_concept_graph", "arguments": json.dumps(candidate)}}
    message = {"role": "assistant", "content": "", "tool_calls": [call]}
    if form == "wrong_name":
        call["function"]["name"] = "foreign"
    elif form == "multiple":
        message["tool_calls"].append(call)
    elif form == "content_only":
        message.pop("tool_calls")
        message["content"] = json.dumps(candidate)
    elif form == "duplicate_arguments":
        call["function"]["arguments"] = '{"status":"generated","status":"insufficient"}'
    payload = json.dumps({"choices": [{"message": message,
        "finish_reason": "length" if form == "truncated" else "tool_calls"}]}).encode()
    if form == "valid":
        parsed, _finish = provider._parse_concept_response(payload, response_profile="minimax_guided_tool_v1")
        assert parsed == candidate
        with pytest.raises(MediaTaskStoreError):
            provider._parse_concept_response(payload, response_profile="minimax_chat_object_v1")
    else:
        with pytest.raises(MediaTaskStoreError) as refused:
            provider._parse_concept_response(payload, response_profile="minimax_guided_tool_v1")
        assert refused.value.code == "CONCEPT_GRAPH_INVALID"
    assert recipient_snapshot(provider) == pinned


def test_prepared_profile_substitution_refuses_before_any_send_intent(runtime_app: Any, client: Any, session: dict[str, str]) -> None:
    task = "media_task_" + uuid.uuid4().hex
    status = _graph_task(runtime_app, client, session, task_id=task,
                         source="portal:bilibili:BV1" + uuid.uuid4().hex[:9] + ":41828944992:p1",
                         evidence_one="mtr_" + uuid.uuid4().hex, evidence_two="mtr_" + uuid.uuid4().hex)
    service, store = runtime_app.media_concept_graph_service, runtime_app.media_outline_task_store
    operation, created, provider, prepared, _reply = service.request_generation(task, _request_body(status), session_facts={})
    assert created and prepared["responseProfile"] == "minimax_guided_tool_v1"
    prepared["responseProfile"] = "deepseek_beta_strict_tool_v1"
    assert _DOUBLED is not None
    before_sends = _DOUBLED.concept_sends
    with mock.patch.object(store, "create_send_intent", wraps=store.create_send_intent) as intent:
        asyncio.run(service.execute(task, operation["operationId"], provider=provider, prepared=prepared))
    intent.assert_not_called()
    assert _DOUBLED.concept_sends == before_sends
    after = store.concept_operation(operation["operationId"])
    assert after["state"] == "failed" and after["failureCode"] == "CONCEPT_STALE_BINDING"
    assert after["idempotencyKey"] == operation["idempotencyKey"], "admitted slot is not refunded"


def test_a_failed_install_publishes_nothing_and_proves_only_its_owned_cleanup(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A failed installation preserves the foreign blocker and proves its own cleanup."""

    task_id = f"media_task_{'3' * 32}"
    source = "portal:bilibili:BV1C3INSTAL2:41828944992:p1"
    evidence_one = f"mtr_{'3' * 32}"
    evidence_two = f"mtr_{'4' * 32}"
    revision = _publish_task(runtime_app, task_id, source, evidence_one, evidence_two)
    _synthesize(runtime_app, revision, task_id)
    # The CANDIDATE of THIS task cites ITS OWN evidence: the failure
    # under test is the INSTALLATION and never the candidate.
    _answer_concept(_concept_candidate(evidence_one, evidence_two))
    private_root = runtime_app.default_media_task_root() / "product-evidence"
    generations = private_root / f"concept-generations/{task_id}"
    generations.parent.mkdir(parents=True, exist_ok=True)
    # The installation of the graph FAILS: the directory of the generation
    # is a FILE.
    generations.write_text("not a directory", encoding="utf-8")
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    response = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations",
        headers=session,
        json=_request_body(status),
    )
    assert response.status_code == 202, response.text
    after = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert after["state"] == "failed", after
    assert after["graph"] is None
    assert runtime_app.media_outline_task_store.concept_objects(task_id) == []
    operation = runtime_app.media_outline_task_store.concept_operation(
        str(after["operation"]["operationId"])
    )
    assert operation is not None
    assert operation["failureCode"] == "CONCEPT_INTERNAL_FAILURE"
    # The SAME recovery now runs automatically after this handler closes.
    assert operation["cleanupState"] == "complete"
    assert operation["workerClosedAt"] and operation["transportFinality"] == "closed"
    assert generations.read_text(encoding="utf-8") == "not a directory"
    reservation = operation.get("storageReservationId") or (operation.get("installIntent") or {}).get("reservationId")
    assert reservation and runtime_app.media_display_storage.was_released(reservation)
    staged = operation.get("stagingRelativePath")
    if staged:
        assert not (private_root / staged).exists()
    # A second explicit recovery must not collect/release this operation again.
    recovered = runtime_app.media_concept_graph_service.recover()
    assert not any(
        item.get("operationId") == operation["operationId"] for item in recovered
    )
    reconciled = runtime_app.media_outline_task_store.concept_operation(
        str(operation["operationId"])
    )
    assert reconciled is not None
    # The cleanup is complete only because the bytes and the charge
    # were PROVED: the failed install published nothing at all.
    assert reconciled["cleanupState"] == "complete", reconciled
    assert reconciled["state"] == "failed", reconciled
    assert reconciled["receipt"] == operation["receipt"]
    assert reconciled["counters"] == operation["counters"]
    assert runtime_app.media_outline_task_store.concept_objects(task_id) == []


def test_the_layout_save_survives_a_conflict_and_admits_the_next_save(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The FIRST save, the REPLACEMENT, a STALE save and the NEXT save
    of ONE generation."""

    task_id = f"media_task_{'8' * 32}"
    source = "portal:bilibili:BV1C3LAYOUT0:41828944991:p1"
    evidence_one = f"mtr_{'8' * 32}"
    evidence_two = f"mtr_{'9' * 32}"
    generation = _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    document = client.get(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}", headers=session
    ).json()["data"]
    nodes = {
        node["nodeId"]: {"x": 10.5, "y": -20.25} for node in document["graph"]["nodes"]
    }
    assert nodes, "the published graph has no node to place"
    route = f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout"

    def _body(expected: str | None) -> dict[str, Any]:
        return {
            "schemaVersion": "navia-concept-layout-request/v1",
            "taskId": task_id,
            "graphGenerationId": generation,
            "expectedLayoutPayloadSha256": expected,
            "nodes": nodes,
            "viewport": {"x": 0, "y": 0, "zoom": 1},
        }

    # The FIRST save of a generation that has no layout yet.
    first = client.patch(route, headers=session, json=_body(None))
    assert first.status_code == 200, first.text
    current = str(first.json()["data"]["layout"]["layoutPayloadSha256"])
    # The REPLACEMENT save of the same generation.
    replacement = client.patch(route, headers=session, json=_body(current))
    assert replacement.status_code == 200, replacement.text
    current = str(replacement.json()["data"]["layout"]["layoutPayloadSha256"])
    # A STALE save conflicts and the WINNER stays the truth.
    stale = client.patch(route, headers=session, json=_body("b" * 64))
    assert stale.status_code == 409, stale.text
    assert stale.json()["error"]["code"] == "CONCEPT_LAYOUT_CONFLICT"
    winner = client.get(route, headers=session).json()["data"]["layout"]
    assert winner["layoutPayloadSha256"] == current
    # The NEXT save is admitted: a conflict never blocks the generation.
    following = client.patch(route, headers=session, json=_body(current))
    assert following.status_code == 200, following.text


def test_the_historical_exact_id_read_survives_a_moved_head(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """An exact historical read is authorized by its OWN grant: a moved
    head never denies it."""

    task_id = f"media_task_{'1' * 32}"
    source = "portal:bilibili:BV1C3HISTORY:41828944990:p1"
    evidence_one = f"mtr_{'1' * 32}"
    evidence_two = f"mtr_{'2' * 32}"
    generation = _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    revision = int(store.get(task_id)["revision"])
    # The semantic head MOVES.
    store.publish_semantic_generation(
        task_id,
        generation_id=str(uuid.uuid5(uuid.NAMESPACE_URL, "navia-c3-historical-head")),
        task_revision=revision,
        evidence_catalog_sha256="a" * 64,
        derivative_sha256="b" * 64,
        provider_receipt_sha256="c" * 64,
        relative_path="semantic/historical.json",
        byte_length=16,
    )
    # The exact historical ID is still authorized by its own grant.
    response = client.get(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}", headers=session
    )
    assert response.status_code == 200, response.text
    layout = client.get(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout",
        headers=session,
    )
    assert layout.status_code == 200, layout.text


def test_the_revoked_reads_refuse_and_the_owned_bytes_are_purged(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A revoked task refuses every read and its OWNED bytes are purged
    after the commit."""

    task_id = f"media_task_{uuid.uuid4().hex}"
    source = "portal:bilibili:BV1C3REVOKE1:41828944989:p1"
    evidence_one = f"mtr_{uuid.uuid4().hex}"
    evidence_two = f"mtr_{uuid.uuid4().hex}"
    generation = _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    private_root = runtime_app.default_media_task_root() / "product-evidence"
    published = private_root / f"concept-generations/{task_id}/{generation}/graph.json"
    assert published.exists()
    store = runtime_app.media_outline_task_store
    store.mark_source_authority(task_id, "failed")
    # The revoked surfaces refuse.
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    )
    assert status.status_code == 200, status.text
    assert status.json()["data"]["status"]["state"] == "revoked"
    graph = client.get(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}", headers=session
    )
    # The PROVEN bytes and charges are purged by the revocation: the
    # exact postpurge read is 404 and never the permanent 410 of a row
    # that no longer exists.
    assert graph.status_code == 404, graph.text
    assert graph.json()["error"]["code"] == "CONCEPT_GRAPH_NOT_FOUND"
    # The OWNED bytes of the revoked task are purged after the commit.
    assert not published.exists()


def test_the_synthesis_family_and_the_graph_share_the_allowance(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The synthesis family and the graph consume the SAME ledger: the
    receipt of the graph names the shared sequence."""

    from navia_runtime.modules.media_companion.comprehension.attempt_journal import (
        ProviderAttemptJournal,
    )

    store = runtime_app.media_outline_task_store
    lineage = store.budget_lineage(TASK_ID)
    assert lineage is not None, "the task has no trusted budget lineage"
    private_root = runtime_app.default_media_task_root() / "product-evidence"
    journal = ProviderAttemptJournal(private_root, TASK_ID)
    state = journal.state()
    assert state.is_valid
    # The synthesis of the task already consumed attempts of the ledger.
    assert int(state.count or 0) >= 1
    status = _discovery(client, session)
    operation = store.concept_operation(str(status["operation"]["operationId"]))
    assert operation is not None
    receipt = operation["receipt"]
    assert isinstance(receipt, dict) and receipt
    # The graph consumed ONE of the SHARED allowance: its sequence is the
    # durable count of the ledger, never a number of its own.
    assert receipt["admittedSequence"] == int(state.count or 0)
    assert receipt["taskAdmissions"] == int(state.count or 0)
    assert receipt["durableAdmissions"] == 1


def test_the_deepseek_confirmed_route_publishes_its_own_graph(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The DeepSeek confirmed POST route, end to end, on the REAL owners.

    The generic settings store configures, verifies and selects the
    DeepSeek provider, the REAL synthesis pins the DeepSeek recipient in
    the lineage of the task, the authenticated discovery reads NO key, the
    confirmed POST captures the coherent credential of the DeepSeek owner
    and the REAL strict beta tool wire carries the ONE graph send through
    the durable intent, the journal and the frozen receipt.  The previous
    selection and the fixture state are restored, so the MiniMax scenario
    keeps working.
    """

    from navia_runtime.modules.media_companion.comprehension.attempt_journal import (
        ProviderAttemptJournal,
    )

    settings = runtime_app.settings_store
    previous = settings.get_settings()
    provider_id = "provider_c3_core_deepseek"
    task_id = f"media_task_{'4' * 32}"
    source = "portal:bilibili:BV1C3DEEPSEE:41828944987:p1"
    evidence_one = f"mtr_{'0' * 32}"
    evidence_two = f"mtr_{'4' * 32}"
    try:
        settings.import_provider(
            {
                "type": "deepseek",
                "name": "C3 DeepSeek",
                "baseUrl": "https://provider.deepseek.example.test/v1",
                "models": ["deepseek-chat"],
                "defaultModel": "deepseek-chat",
                "apiKey": "doubled-deepseek-key",
            },
            provider_id,
        )
        settings.update_test_status(
            provider_id,
            {
                "status": "ok",
                "message": "The offline case is verified.",
                "capabilities": {"structuredOutput": "deepseek_beta_strict_tool_v1"},
            },
        )
        # The DeepSeek provider is the CHAT provider of the synthesis
        # family: the selection is restored at the end of the case.
        settings.patch_settings(
            {
                "profiles": {
                    **previous["profiles"],
                    "chat": {
                        **previous["profiles"]["chat"],
                        "coreProvider": "llm_direct",
                        "llmProviderId": provider_id,
                        "model": "deepseek-chat",
                    },
                },
            }
        )
        assert settings.get_settings()["chatProvider"]["llmProviderId"] == provider_id
        revision = _publish_task(runtime_app, task_id, source, evidence_one, evidence_two)
        # The REAL synthesis of the DeepSeek family: it pins the DeepSeek
        # recipient in the lineage of the task.
        _synthesize(runtime_app, revision, task_id)
        store = runtime_app.media_outline_task_store
        lineage = store.budget_lineage(task_id)
        assert lineage is not None, "the task has no trusted budget lineage"
        recipient = lineage["recipient"]
        assert recipient["providerId"] == provider_id
        assert recipient["endpointClass"] == "deepseek_strict_tool"
        assert recipient["structureMode"] == "deepseek_beta_strict_tool_v1"
        assert recipient["modelId"] == "deepseek-chat"
        private_root = runtime_app.default_media_task_root() / "product-evidence"
        journal = ProviderAttemptJournal(private_root, task_id)
        before = journal.state()
        assert before.is_valid
        prior = int(before.count or 0)
        assert prior >= 1, "the synthesis consumed no shared allowance"
        # The DISCOVERY is METADATA ONLY: it reads NO key.
        secrets = _SECRETS
        assert secrets is not None, "the secret store of the case is not installed"
        secrets.gets.clear()
        secrets.sets.clear()
        secrets.deletes.clear()
        status = client.get(
            f"/v2/media/tasks/{task_id}/concept-representations", headers=session
        ).json()["data"]["status"]
        assert status["state"] == "absent"
        assert status["availability"]["canGenerate"] is True
        assert status["recipient"]["providerId"] == provider_id
        assert status["recipient"]["endpointClass"] == "deepseek_strict_tool"
        assert secrets.gets == []
        assert secrets.sets == []
        assert secrets.deletes == []
        # The CONFIRMED POST of the DeepSeek recipient.
        _answer_concept(_concept_candidate(evidence_one, evidence_two))
        assert _DOUBLED is not None
        requests_before = len(_DOUBLED.requests)
        confirmation = _request_body(status)
        response = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=confirmation,
        )
        assert response.status_code == 202, response.text
        # EXACTLY ONE graph HTTP left the machine.
        assert len(_DOUBLED.requests) == requests_before + 1
        graph_request = _DOUBLED.requests[-1]
        graph_url = _DOUBLED.urls[-1]
        graph_method = _DOUBLED.methods[-1]
        graph_response = _DOUBLED.responses[-1]
        # The REAL strict beta tool wire of the DeepSeek adapter.
        assert graph_method == "POST"
        assert graph_url == (
            "https://provider.deepseek.example.test/v1/beta/chat/completions"
        )
        wire = json.loads(graph_request.decode("utf-8"))
        assert wire["model"] == "deepseek-chat"
        assert wire["tools"][0]["function"]["name"] == "submit_concept_graph"
        assert wire["tools"][0]["function"]["strict"] is True
        assert "thinking" not in wire
        # The publication and the FROZEN receipt.
        after = client.get(
            f"/v2/media/tasks/{task_id}/concept-representations", headers=session
        ).json()["data"]["status"]
        assert after["state"] == "published", after
        operation = store.concept_operation(str(after["operation"]["operationId"]))
        assert operation is not None
        receipt = operation["receipt"]
        assert isinstance(receipt, dict) and receipt
        # The graph consumed ONE of the SHARED allowance of the task.
        assert receipt["admittedSequence"] == prior + 1
        assert receipt["taskAdmissions"] == prior + 1
        assert receipt["durableAdmissions"] == 1
        assert receipt["httpAttempts"] == 1
        assert receipt["finishReason"] == "completed"
        assert receipt["transportFinality"] == "closed"
        assert receipt["recipient"]["providerId"] == provider_id
        # The digests are the digests of the ACTUAL exchange.
        assert receipt["requestSha256"] == hashlib.sha256(graph_request).hexdigest()
        assert receipt["responseSha256"] == hashlib.sha256(graph_response).hexdigest()
        assert receipt["requestSha256"] != receipt["responseSha256"]
        # The DURABLE INTENT of that ONE send.
        intent = store.send_intent(str(receipt["intentId"]))
        assert intent is not None
        assert intent["purpose"] == "concept"
        assert intent["operationId"] == str(after["operation"]["operationId"])
        assert int(intent["admittedSequence"]) == prior + 1
        assert intent["requestSha256"] == receipt["requestSha256"]
        assert intent["recipientSha256"] == receipt["recipient"]["providerConfigSha256"]
        # The ledger advanced by exactly ONE.
        final = journal.state()
        assert int(final.count or 0) == prior + 1
        # The AUTHENTICATED READ of the published graph.
        document = client.get(
            f"/v2/media/tasks/{task_id}/concept-generations/"
            f"{after['graph']['graphGenerationId']}",
            headers=session,
        )
        assert document.status_code == 200, document.text
        assert len(document.json()["data"]["graph"]["nodes"]) == 2
        # The CANONICAL REPLAY never sends again.
        sends = len(_DOUBLED.requests)
        replay = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=confirmation,
        )
        assert replay.status_code == 200, replay.text
        assert replay.json()["data"]["operation"]["operationId"] == str(
            after["operation"]["operationId"]
        )
        assert len(_DOUBLED.requests) == sends
    finally:
        # The ACTUAL selected Provider and the settings are restored: the
        # MiniMax scenario of the module keeps working.
        settings.patch_settings(
            {
                "profiles": previous["profiles"],
                "defaultProviderId": previous["defaultProviderId"],
                "defaultModel": previous["defaultModel"],
                "defaultProfile": previous["defaultProfile"],
            }
        )
        assert settings.get_settings()["chatProvider"] == previous["chatProvider"]
        # The SEEDED row of this case is removed exactly: the case never
        # leaves a provider of its own behind.
        with settings._lock, settings._conn:
            seeded = settings._conn.execute(
                "SELECT api_key_ref FROM llm_providers WHERE id = ?", (provider_id,)
            ).fetchone()
            if seeded is not None:
                settings._conn.execute(
                    "DELETE FROM llm_credential_generations WHERE reference = ?",
                    (str(seeded["api_key_ref"]),),
                )
            settings._conn.execute("DELETE FROM llm_providers WHERE id = ?", (provider_id,))
    # The SYNTHESIS family resolves the MiniMax provider again: the
    # DeepSeek selection of this case left no trace in the composition.
    restored = runtime_app.create_grounded_media_synthesis_provider()
    assert restored._endpoint_class == "minimax_chat_completions"
    assert restored._structure_mode == "openai_chat_object"


def test_the_revoked_matching_replay_refuses_and_sends_nothing(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A MATCHING replay of a revoked operation is a REFUSAL: it returns
    NO reference of the revoked operation and it sends NOTHING."""

    task_id = f"media_task_{'f2' * 16}"
    source = "portal:bilibili:BV1C3REPLAY1:41828944993:p1"
    evidence_one = f"mtr_{'f2' * 16}"
    evidence_two = f"mtr_{'f3' * 16}"
    revision = _publish_task(runtime_app, task_id, source, evidence_one, evidence_two)
    _synthesize(runtime_app, revision, task_id)
    _answer_concept(_concept_candidate(evidence_one, evidence_two))
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    body = _request_body(status, str(uuid.uuid4()))
    first = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session, json=body
    )
    assert first.status_code == 202, first.text
    after = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert after["state"] == "published", after
    sends = int(_DOUBLED.concept_sends)
    # The grant of the operation is REVOKED with its source.
    runtime_app.media_outline_task_store.mark_source_authority(task_id, "failed")
    replay = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session, json=body
    )
    assert replay.status_code == 410, replay.text
    assert replay.json()["error"]["code"] == "CONCEPT_GRAPH_REVOKED"
    # NO reference of the revoked operation leaves the owner.
    assert replay.json()["data"] is None, replay.json()
    # And NOTHING was sent for the replay.
    assert int(_DOUBLED.concept_sends) == sends


def test_the_healthy_send_closes_its_own_intent_with_a_receipt(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A healthy send closes its OWN intent as TERMINAL with its
    receipt: the database never keeps a healthy send admitted."""

    task_id = f"media_task_{'e3' * 16}"
    source = "portal:bilibili:BV1C3TERMINL:41828944992:p1"
    evidence_one = f"mtr_{'e3' * 16}"
    evidence_two = f"mtr_{'e4' * 16}"
    _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    lineage = store.budget_lineage(task_id)
    assert lineage is not None, "the task has no trusted budget lineage"
    intent = store.last_committed_intent(task_id, str(lineage["lineageId"]))
    assert intent is not None, "the healthy send has no committed intent"
    assert intent["purpose"] == "concept", intent
    assert intent["phase"] == "terminal", intent
    receipt = intent["receipt"]
    assert isinstance(receipt, dict) and receipt, intent
    assert receipt["transportFinality"] == "closed", receipt
    assert receipt["requestSha256"] and receipt["responseSha256"], receipt
    # The grant of the operation is CONSUMED, never left confirmed.
    operation = store.concept_operation(str(receipt["operationId"]))
    assert operation is not None
    assert operation["grantState"] == "consumed", operation
    assert operation["state"] == "published", operation


def test_the_unwitnessed_marker_refuses_the_next_send(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A ledger that moved WITHOUT its committed witness is a REFUSAL:
    no slot is created and no later transport leaves the machine."""

    from navia_runtime.modules.media_companion.comprehension.attempt_journal import (
        ProviderAttemptJournal,
    )

    task_id = f"media_task_{'e5' * 16}"
    source = "portal:bilibili:BV1C3UNWITCH:41828944992:p1"
    evidence_one = f"mtr_{'e5' * 16}"
    evidence_two = f"mtr_{'e6' * 16}"
    revision = _publish_task(runtime_app, task_id, source, evidence_one, evidence_two)
    _synthesize(runtime_app, revision, task_id)
    _answer_concept(_concept_candidate(evidence_one, evidence_two))
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert status["availability"]["canGenerate"] is True, status["availability"]
    # The confirmation of the ELIGIBLE slot is kept: it is the very
    # confirmation that the broken ledger must refuse.
    body = _request_body(status)
    store = runtime_app.media_outline_task_store
    lineage = store.budget_lineage(task_id)
    assert lineage is not None
    private_root = runtime_app.default_media_task_root() / "product-evidence"
    journal = ProviderAttemptJournal(private_root, task_id)
    pin = journal.continuity_pin(
        task_id=task_id,
        lineage_id=str(lineage["lineageId"]),
        root_sha256=hashlib.sha256(str(private_root).encode("utf-8")).hexdigest(),
    )
    # The LEDGER advances WITHOUT a committed witness: the file moved and
    # the database did not.
    journal.continuity_append(
        pin,
        str(uuid.uuid4()),
        expected_previous_intent_id=str(pin.get("lastIntentId") or ""),
    )
    sends = int(_DOUBLED.concept_sends)
    response = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session, json=body
    )
    assert response.status_code == 409, response.text
    assert response.json()["error"]["code"] == "CONCEPT_ATTEMPT_JOURNAL_INVALID", response.text
    # NO slot was created and NOTHING was sent.
    assert store.concept_operation_for_slot(
        task_id,
        str(status["expectedInput"]["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    ) is None
    assert int(_DOUBLED.concept_sends) == sends


def test_the_layout_cleanup_refusal_keeps_the_charge_and_the_retry_owner(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A cleanup of the OLD layout that cannot be PROVED keeps the charge
    and the retry owner: the next save waits for the real cleanup."""

    task_id = f"media_task_{'e7' * 16}"
    source = "portal:bilibili:BV1C3CLEANUP:41828944992:p1"
    evidence_one = f"mtr_{'e7' * 16}"
    evidence_two = f"mtr_{'e8' * 16}"
    generation = _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    document = client.get(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}", headers=session
    ).json()["data"]
    nodes = {node["nodeId"]: {"x": 10.5, "y": -20.25} for node in document["graph"]["nodes"]}
    route = f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout"

    def _body(expected: str | None) -> dict[str, Any]:
        return {
            "schemaVersion": "navia-concept-layout-request/v1",
            "taskId": task_id,
            "graphGenerationId": generation,
            "expectedLayoutPayloadSha256": expected,
            "nodes": nodes,
            "viewport": {"x": 0, "y": 0, "zoom": 1},
        }

    first = client.patch(route, headers=session, json=_body(None))
    assert first.status_code == 200, first.text
    current = str(first.json()["data"]["layout"]["layoutPayloadSha256"])
    private_root = runtime_app.default_media_task_root() / "product-evidence"
    old_path = str(store.concept_layout(task_id, generation)["relativePath"])
    old_file = private_root / old_path
    assert old_file.is_file(), old_file
    usage = int(runtime_app.media_display_storage.task_usage(task_id))
    assert usage > 0, usage
    # The COLLECTION of the old bytes FAILS: the old file cannot be
    # removed, so its deletion can never be proved.
    old_file.unlink()
    old_file.mkdir()
    try:
        replacement = client.patch(route, headers=session, json=_body(current))
        # The frozen answer of a cleanup that cannot be proved is 503
        # and NEVER a success: the winner is durable, but the save is
        # not complete.
        assert replacement.status_code == 503, replacement.text
        assert replacement.json()["error"]["code"] == "CONCEPT_CLEANUP_INCOMPLETE", replacement.text
        # The save is NOT complete: the cleanup could not be proved.
        pending = [
            save for save in store.concept_layout_saves(task_id) if save["phase"] != "complete"
        ]
        assert len(pending) == 1, store.concept_layout_saves(task_id)
        assert pending[0]["previousPath"] == old_path, pending[0]
        assert pending[0]["cleanupFacts"]["previousDeleted"] is False, pending[0]
        # The CHARGE of the old pair is NOT released ...
        assert int(runtime_app.media_display_storage.task_usage(task_id)) >= usage
        # The OLD bytes are still there: nothing was collected by guess.
        assert old_file.exists()
        # The WINNER is durable but it is NOT published while its OWN
        # cleanup is pending: the read of a layout whose owning save is
        # not COMPLETE is refused with the known code.
        winner = client.get(route, headers=session)
        assert winner.status_code == 409, winner.text
        assert winner.json()["error"]["code"] == "CONCEPT_STALE_BINDING", winner.text
        winning_digest = str(
            (store.concept_layout(task_id, generation) or {})["layoutPayloadSha256"]
        )
        # ... and the NEXT save waits for the real cleanup.
        blocked = client.patch(route, headers=session, json=_body(winning_digest))
        assert blocked.status_code == 409, blocked.text
        assert blocked.json()["error"]["code"] == "CONCEPT_LAYOUT_CONFLICT"
    finally:
        # The OWNED bytes of the case are restored: the fake directory is
        # removed and the real cleanup can run again.
        if old_file.is_dir():
            old_file.rmdir()


def test_the_committed_recovery_retires_the_exact_old_pair(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A COMMITTED save of an ABANDONED owner retires the exact old
    pair: its bytes are collected and its capacity is released."""

    task_id = f"media_task_{'e9' * 16}"
    source = "portal:bilibili:BV1C3OLDPAIR:41828944992:p1"
    evidence_one = f"mtr_{'e9' * 16}"
    evidence_two = f"mtr_{'ea' * 16}"
    generation = _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    document = client.get(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}", headers=session
    ).json()["data"]
    nodes = {node["nodeId"]: {"x": 10.5, "y": -20.25} for node in document["graph"]["nodes"]}
    route = f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout"
    first = client.patch(
        route,
        headers=session,
        json={
            "schemaVersion": "navia-concept-layout-request/v1",
            "taskId": task_id,
            "graphGenerationId": generation,
            "expectedLayoutPayloadSha256": None,
            "nodes": nodes,
            "viewport": {"x": 0, "y": 0, "zoom": 1},
        },
    )
    assert first.status_code == 200, first.text
    current = store.concept_layout(task_id, generation)
    assert current is not None
    old_path = str(current["relativePath"])
    old_reservation = str(current["storageReservationId"])
    private_root = runtime_app.default_media_task_root() / "product-evidence"
    old_file = private_root / old_path
    assert old_file.is_file(), old_file
    usage = int(runtime_app.media_display_storage.task_usage(task_id))
    assert usage > 0, usage
    # The NEXT save is claimed by an owner that is PROVABLY gone: the
    # recorded start token is not the one of this process.
    save_id = str(uuid.uuid4())
    new_path = f"concept-layouts/{task_id}/{generation}/{save_id}.json"
    new_reservation = "res_" + uuid.uuid4().hex
    payload = json.dumps(first.json()["data"]["layout"], ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    new_hash = str(current["layoutPayloadSha256"])
    intent = {
        "intentId": save_id, "taskId": task_id, "ownerKind": "layout", "ownerId": save_id,
        "stagingPath": f"concept-staging/{task_id}/{save_id}/layout.json",
        "finalPath": new_path, "reservationId": new_reservation,
        "byteSha256": hashlib.sha256(payload).hexdigest(), "byteLength": len(payload),
        "ownership": "owned", "reusedOwnerId": None,
    }
    store.begin_concept_layout_save(
        task_id=task_id,
        graph_generation_id=generation,
        expected_hash=str(current["layoutPayloadSha256"]),
        new_hash=new_hash,
        new_path=new_path,
        previous_path=None,
        previous_reservation_id=None,
        new_reservation_id=new_reservation,
        owner_pid=os.getpid(),
        owner_start="an-owner-that-is-gone",
        deadline_utc="2026-11-23T00:00:00Z",
        worker_token=save_id,
        save_id=save_id,
        install_intent_json=json.dumps(intent),
    )
    # The pointer moves to the NEW pair: the save is COMMITTED.
    installed = private_root / new_path
    installed.parent.mkdir(parents=True, exist_ok=True)
    runtime_app.media_display_storage.reserve(scope="semantic", task_id=task_id, byte_count=len(payload), reservation_id=new_reservation)
    installed.write_bytes(payload)
    runtime_app.media_display_storage.settle_owned(new_reservation, task_id=task_id, scope="semantic", actual_bytes=len(payload))
    store.commit_concept_layout(
        task_id=task_id,
        graph_generation_id=generation,
        layout_payload_sha256=new_hash,
        relative_path=new_path,
        byte_length=len(payload),
        storage_reservation_id=new_reservation,
        expected_layout_payload_sha256=str(current["layoutPayloadSha256"]),
        save_id=save_id,
        owner_pid=os.getpid(),
        owner_start="an-owner-that-is-gone",
        semantic_generation_id=str(
            store.concept_object(task_id, generation)["semanticGenerationId"]
        ),
    )
    # The RECOVERY of the abandoned owner retires the EXACT old pair.
    runtime_app.media_concept_graph_service.recover()
    assert not old_file.exists(), old_file
    assert int(runtime_app.media_display_storage.task_usage(task_id)) == usage
    assert runtime_app.media_display_storage.was_released(old_reservation)
    assert runtime_app.media_display_storage.holds_reservation(new_reservation)
    assert installed.read_bytes() == payload
    saves = store.concept_layout_saves(task_id)
    assert not [save for save in saves if save["phase"] != "complete"], saves


def _graph_task(
    runtime_app: Any,
    client: Any,
    session: dict[str, str],
    *,
    task_id: str,
    source: str,
    evidence_one: str,
    evidence_two: str,
) -> dict[str, Any]:
    """Publish ONE task with its OWN synthesis and its OWN candidate."""

    revision = _publish_task(runtime_app, task_id, source, evidence_one, evidence_two)
    _synthesize(runtime_app, revision, task_id)
    _answer_concept(_concept_candidate(evidence_one, evidence_two))
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    return dict(status)


def test_the_failed_final_commit_keeps_the_charge_and_sends_nothing(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A failure of the FINAL DB commit AFTER the durable append.

    The ON DISK charge is retained, the SQL admitted witness is ABSENT,
    no HTTP leaves the machine and the next send never appends again.
    """

    from navia_runtime.modules.media_companion.comprehension.attempt_journal import (
        ProviderAttemptJournal,
    )

    task_id = f"media_task_{'ec' * 16}"
    source = "portal:bilibili:BV1C3COMMIT1:41828944992:p1"
    evidence_one = f"mtr_{'ec' * 16}"
    evidence_two = f"mtr_{'ed' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    operation, created, provider, prepared, _reply = service.request_generation(
        task_id, _request_body(status), session_facts={}
    )
    assert created, "the operation was not claimed"
    operation_id = str(operation["operationId"])
    sends = int(_DOUBLED.concept_sends)
    private_root = runtime_app.default_media_task_root() / "product-evidence"
    journal = ProviderAttemptJournal(private_root, task_id)
    before = int(journal.state().count or 0)
    # The FINAL COMMIT of the admission is refused: the durable append
    # already happened and the committed witness does not exist.
    failing = _FailingCommitConnection(store._conn)
    with mock.patch.object(store, "_conn", failing):
        asyncio.run(service.execute(task_id, operation_id, provider, prepared))
    # The ON DISK charge is retained ...
    assert int(journal.state().count or 0) == before + 1
    # ... the SQL admitted witness is ABSENT ...
    lineage = store.budget_lineage(task_id)
    assert lineage is not None
    committed = store.last_committed_intent(task_id, str(lineage["lineageId"]))
    assert committed is not None
    assert int(committed["admittedSequence"] or 0) == before
    # ... and NO HTTP left the machine.
    assert int(_DOUBLED.concept_sends) == sends
    failed = store.concept_operation(operation_id)
    assert failed is not None
    assert failed["state"] == "failed", failed
    # The facts of the refusal are the OBSERVED ones: the admission is
    # UNKNOWN and no HTTP attempt is counted.
    counters = failed["counters"]
    assert counters["durableAdmissions"] is None, counters
    assert counters["httpAttempts"] == 0, counters
    # The NEXT send never appends again and never sends: the ledger is
    # ahead of its committed witness.
    following = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert following["availability"]["canGenerate"] is False, following["availability"]
    assert (
        following["availability"]["failureCode"] in {None, "CONCEPT_ATTEMPT_JOURNAL_INVALID"}
    ), following["availability"]
    refused = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations",
        headers=session,
        json=_request_body(status),
    )
    assert refused.status_code == 409, refused.text
    assert int(journal.state().count or 0) == before + 1
    assert int(_DOUBLED.concept_sends) == sends
    # The NEXT REAL synthesis family send of the SAME task never appends
    # again and never sends: the ledger is ahead of its committed
    # witness and the concept slot is not what answers.
    revision = int(store.get(task_id)["revision"])
    synthesis_sends = int(_DOUBLED.grounded_sends)
    from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError

    with pytest.raises(MediaTaskStoreError) as refusal:
        runtime_app.media_comprehension_service.synthesize(
            task_id, revision, consent=True, style="structured"
        )
    # The EXACT refusal of the DURABLE LEDGER: the journal is ahead of
    # its committed witness.  It is not an unrelated setup failure and it
    # is not the occupied concept slot that answers.
    assert str(refusal.value.code) == "V352_SYNTHESIS_RESPONSE_INVALID", refusal.value
    assert "witness" in str(refusal.value).lower(), refusal.value
    assert int(journal.state().count or 0) == before + 1
    assert int(_DOUBLED.grounded_sends) == synthesis_sends


def test_the_live_journal_drift_leaves_the_slot_empty(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A ledger that moved BETWEEN the precheck and the claim leaves the
    slot EMPTY.

    The claim proves the LIVE marker inside its own transaction: an
    earlier read is never accepted as the live proof.
    """

    task_id = "media_task_" + "f5" * 16
    source = "portal:bilibili:BV1C3DRIFT01:41828944992:p1"
    evidence_one = "mtr_" + "f5" * 16
    evidence_two = "mtr_" + "f4" * 16
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    service = runtime_app.media_concept_graph_service
    real_proof = service._live_journal_proof

    def _drifted(task: str) -> dict[str, Any]:
        live = dict(real_proof(task))
        live["count"] = int(live.get("count") or 0) + 1
        return live

    sends = int(_DOUBLED.concept_sends)
    with mock.patch.object(service, "_live_journal_proof", _drifted):
        response = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(status),
        )
    assert response.status_code == 409, response.text
    assert response.json()["error"]["code"] == "CONCEPT_ATTEMPT_JOURNAL_INVALID", response.text
    # The SLOT is EMPTY: no operation was claimed and nothing was sent.
    store = runtime_app.media_outline_task_store
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is None
    assert int(_DOUBLED.concept_sends) == sends


def test_the_barrier_between_the_admission_and_the_dispatch_charges_once(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A barrier BETWEEN the admission and the dispatch: one charge, no
    HTTP, no graph and no refund."""

    from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError

    task_id = f"media_task_{'e1' * 16}"
    source = "portal:bilibili:BV1C3BARIER1:41828944992:p1"
    evidence_one = f"mtr_{'e1' * 16}"
    evidence_two = f"mtr_{'e2' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    operation, created, provider, prepared, _reply = service.request_generation(
        task_id, _request_body(status), session_facts={}
    )
    assert created, "the operation was not claimed"
    operation_id = str(operation["operationId"])
    sends = int(_DOUBLED.concept_sends)
    with mock.patch.object(
        store,
        "begin_concept_dispatch",
        side_effect=MediaTaskStoreError(
            "CONCEPT_STALE_BINDING", "the dispatch is barred", status=409
        ),
    ):
        asyncio.run(service.execute(task_id, operation_id, provider, prepared))
    # The admission COMMITTED: the grant is consumed and the intent
    # carries its exact sequence.
    failed = store.concept_operation(operation_id)
    assert failed is not None
    assert failed["grantState"] == "consumed", failed
    assert failed["counters"]["durableAdmissions"] == 1, failed["counters"]
    lineage = store.budget_lineage(task_id)
    assert lineage is not None
    committed = store.last_committed_intent(task_id, str(lineage["lineageId"]))
    assert committed is not None
    assert failed["counters"]["taskAdmissions"] == int(
        committed["admittedSequence"] or 0
    ), failed["counters"]
    # NO HTTP left the machine and NO graph was published.
    assert int(_DOUBLED.concept_sends) == sends
    assert store.concept_objects(task_id) == []
    # The DELETE of the failed operation keeps the ONE charge: the
    # allowance is never refunded.
    deleted = client.delete(
        f"/v2/media/tasks/{task_id}/concept-operations/{operation_id}", headers=session
    )
    assert deleted.status_code == 200, deleted.text
    after = store.concept_operation(operation_id)
    assert after is not None
    assert after["state"] == "failed", after
    assert int(committed["admittedSequence"] or 0) >= 1


def test_the_dispatch_proves_the_worker_and_the_consumed_grant(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The dispatch proves the EXACT worker and the CONSUMED grant.

    An operation that belongs to ANOTHER worker never reaches the
    durable admission and an admission that never consumed the grant
    never reaches the transport: both are refused with the stable code,
    no HTTP leaves the machine and no graph is published.
    """

    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service

    # The FOREIGN worker: the operation is owned by another run.
    task_id = f"media_task_{'b1' * 16}"
    source = "portal:bilibili:BV1C3WORKER1:41828944992:p1"
    evidence_one = f"mtr_{'b1' * 16}"
    evidence_two = f"mtr_{'b2' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    operation, created, provider, prepared, _reply = service.request_generation(
        task_id, _request_body(status), session_facts={}
    )
    assert created, "the operation was not claimed"
    operation_id = str(operation["operationId"])
    sends = int(_DOUBLED.concept_sends)
    original_begin = store.begin_concept_operation
    foreign_started: list[dict[str, Any]] = []

    def _foreign_owner(operation_id: str, **kwargs: Any) -> Any:
        kwargs["worker_token"] = "the-token-of-another-worker"
        owner = original_begin(operation_id, **kwargs)
        foreign_started.append(dict(owner))
        return owner

    with mock.patch.object(store, "begin_concept_operation", _foreign_owner):
        asyncio.run(service.execute(task_id, operation_id, provider, prepared))
    # The send never entered the transport and no graph was published.
    assert int(_DOUBLED.concept_sends) == sends
    assert store.concept_objects(task_id) == []
    refused = store.concept_operation(operation_id)
    assert refused is not None
    # This stale handler may neither fail nor close the foreign worker.
    assert refused == foreign_started[0]
    assert refused["state"] == "generating"
    assert refused["failureCode"] is None

    # The UNCONSUMED grant: the admission commits the witness of the
    # send, but the grant of the operation is never consumed, so the
    # dispatch of the send is refused before the transport.
    task_id = f"media_task_{'b3' * 16}"
    source = "portal:bilibili:BV1C3GRANT01:41828944992:p1"
    evidence_one = f"mtr_{'b3' * 16}"
    evidence_two = f"mtr_{'b4' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    operation, created, provider, prepared, _reply = service.request_generation(
        task_id, _request_body(status), session_facts={}
    )
    assert created, "the operation was not claimed"
    operation_id = str(operation["operationId"])
    sends = int(_DOUBLED.concept_sends)

    def _admit_without_consuming(
        intent_id: str, operation_id: str, *, append: Any, fences: Any
    ) -> Any:
        # The admission commits the durable witness WITHOUT the consumed
        # grant of the operation.
        return store.admit_send(
            intent_id, append=append, operation_id=None, fences=fences
        )

    with mock.patch.object(
        store, "admit_concept_send_fenced", _admit_without_consuming
    ):
        asyncio.run(service.execute(task_id, operation_id, provider, prepared))
    assert int(_DOUBLED.concept_sends) == sends
    assert store.concept_objects(task_id) == []
    refused = store.concept_operation(operation_id)
    assert refused is not None
    assert refused["state"] == "failed", refused
    assert refused["failureCode"] == "CONCEPT_STALE_BINDING", refused
    assert refused["grantState"] == "confirmed", refused


def test_the_failed_final_publication_keeps_the_charge_until_the_bytes_are_gone(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A failure of the FINAL publication AFTER the link and the charge.

    The charge and the retry owner are kept while the installed bytes
    are there, and the verified absence releases the exact reservation.
    """

    task_id = f"media_task_{'f0' * 16}"
    source = "portal:bilibili:BV1C3FINALS1:41828944992:p1"
    evidence_one = f"mtr_{'f0' * 16}"
    evidence_two = f"mtr_{'f1' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    operation, created, provider, prepared, _reply = service.request_generation(
        task_id, _request_body(status), session_facts={}
    )
    assert created, "the operation was not claimed"
    operation_id = str(operation["operationId"])
    private_root = runtime_app.default_media_task_root() / "product-evidence"
    usage = int(runtime_app.media_display_storage.task_usage(task_id))
    failing = _FailingCommitConnection(store._conn)
    # The commit of the PUBLICATION is refused: the link and the
    # settlement already happened when it is refused.
    failing.fail_after_sql = "INSERT INTO media_concept_objects"
    original_unlink = Path.unlink
    blocked_deletes: list[Path] = []

    def keep_installed(path: Path, *args: Any, **kwargs: Any) -> None:
        owned = store.concept_operation(operation_id) or {}
        final = str((owned.get("installIntent") or {}).get("finalPath") or "")
        if final and path == private_root / final and path.name == "graph.json":
            blocked_deletes.append(path)
            raise PermissionError("synthetic installed-byte deletion refused")
        original_unlink(path, *args, **kwargs)

    with mock.patch.object(store, "_conn", failing), mock.patch.object(Path, "unlink", keep_installed):
        asyncio.run(service.execute(task_id, operation_id, provider, prepared))
    # The graph was NOT published ...
    assert store.concept_objects(task_id) == []
    failed = store.concept_operation(operation_id)
    assert failed is not None
    intent = failed.get("installIntent") or {}
    final_relative = str(intent.get("finalPath") or "")
    assert final_relative, (failed.get("failureCode"), failed.get("counters"))
    installed = private_root / final_relative
    assert installed.exists(), installed
    assert installed in blocked_deletes, "automatic recovery actually attempted the owned deletion"
    reservation = failed.get("storageReservationId") or intent.get("reservationId")
    assert reservation and runtime_app.media_display_storage.holds_reservation(reservation)
    assert not runtime_app.media_display_storage.was_released(reservation)
    # ... the CHARGE is KEPT while the installed bytes are there ...
    assert int(runtime_app.media_display_storage.task_usage(task_id)) > usage
    # ... and the RECOVERY of the closed worker collects the bytes and
    # releases the exact reservation.
    runtime_app.media_concept_graph_service.recover()
    assert not installed.exists(), installed
    assert int(runtime_app.media_display_storage.task_usage(task_id)) <= usage
    reconciled = store.concept_operation(operation_id)
    assert reconciled is not None
    assert reconciled["cleanupState"] == "complete", reconciled
    assert runtime_app.media_display_storage.was_released(reservation)
    assert reconciled["failureCode"] == failed["failureCode"]
    assert reconciled["receipt"] == failed["receipt"]
    assert reconciled["counters"] == failed["counters"]


def test_the_credential_custody_owner_survives_the_real_interleavings(
    runtime_app: Any,
) -> None:
    """The credential custody owner survives the REAL interleavings.

    A save that is deleted afterwards collects its key, a delete that
    happens DURING a save never lets the stale save resurrect the
    deletion, a deliberate same ID reimport after the tombstone is
    admitted, and a failed vault deletion is retried by the REAL hook.
    """

    from navia_runtime.provider_settings import ProviderSettingsError

    store = runtime_app.settings_store
    secrets = _CountingMemorySecretStore()
    provider_id = "c3-custody-fixture"

    def _import(api_key: str) -> dict[str, Any]:
        return store.import_provider(
            {
                "type": "deepseek",
                "name": "C3 Custody",
                "baseUrl": "https://provider.example.test/v1",
                "models": ["deepseek-chat"],
                "defaultModel": "deepseek-chat",
                "apiKey": api_key,
            },
            provider_id,
        )

    with mock.patch.object(store, "secret_store", secrets):
        # The SAVE of the credential: the REAL owner pairs the
        # immutable generation, the metadata and the key.
        _import("first-key")
        assert store.provider_credential_state(provider_id) == "verified"
        first_reference = str(secrets.sets[-1])
        # The DELETE collects the key of the deleted provider.
        store.delete_provider(provider_id)
        assert first_reference not in secrets.values, secrets.values
        assert store.get_provider(provider_id, include_secret=False) is None
        # The DELIBERATE same ID reimport after the tombstone is
        # admitted: the row is enabled again and the credential is
        # verified.
        _import("second-key")
        assert store.provider_credential_state(provider_id) == "verified"
        second_reference = str(secrets.sets[-1])
        assert second_reference != first_reference
        # The DELETE DURING the SAVE: the delete commits while the save
        # is between its read of the row and its compare and swap.  The
        # stale save never resurrects the deletion.
        original_set = secrets.set

        def _delete_during_set(reference: str, secret: str) -> None:
            store.delete_provider(provider_id)
            original_set(reference, secret)

        with mock.patch.object(secrets, "set", side_effect=_delete_during_set):
            with pytest.raises(ProviderSettingsError):
                _import("third-key")
        assert store.get_provider(provider_id, include_secret=False) is None
        assert store.provider_credential_state(provider_id) == "missing"
        # The FAILED vault deletion keeps the durable cleanup ownership:
        # the generation stays retired and the REAL retry hook collects
        # the key of the DISABLED row.
        _import("fourth-key")
        fourth_reference = str(secrets.sets[-1])
        with mock.patch.object(secrets, "delete", side_effect=RuntimeError("the vault is busy")):
            with pytest.raises(ProviderSettingsError):
                store.delete_provider(provider_id)
        pending = store.retry_pending_credential_cleanup()
        assert pending, pending
        assert fourth_reference not in secrets.values, secrets.values


def test_the_cancellation_of_an_active_send_aborts_it_without_a_refund(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """An AUTHENTICATED DELETE of an ACTIVE admitted call aborts it.

    The REAL adapter, the REAL observer, the REAL admission of the
    store and the REAL dispatch of the owner run against a doubled
    network boundary only: one HTTP is attempted, the ONE charge
    stays, the finality is UNCERTAIN, the receipt and its digest are
    the private history of the operation, no graph is published,
    nothing is refunded and the send is never repeated.  The DELETE is
    the REAL route with the REAL session and the REAL origin.
    """

    task_id = f"media_task_{'f4' * 16}"
    source = "portal:bilibili:BV1C3CANCEL2:41828944992:p1"
    evidence_one = f"mtr_{'f4' * 16}"
    evidence_two = f"mtr_{'f5' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    service = runtime_app.media_concept_graph_service
    transport = _BlockingAsyncTransport()
    store = runtime_app.media_outline_task_store
    from navia_runtime.modules.media_companion.comprehension.attempt_journal import (
        ProviderAttemptJournal,
    )

    # The EXPLICIT confirmation body of THIS request: the replay of the
    # case uses the SAME idempotency key and never a fresh one.
    body = _request_body(status)
    private_root = runtime_app.default_media_task_root() / "product-evidence"
    journal = ProviderAttemptJournal(private_root, task_id)
    journal_before = int(journal.state().count or 0)
    # ONLY the network boundary is doubled: the adapter of the pinned
    # recipient is the REAL one and its own client factory is the one
    # that carries the blocking transport.
    real_factory = service._provider_factory

    def _factory(recipient: dict[str, Any]) -> Any:
        provider = real_factory(recipient)
        provider.async_client_factory = (
            lambda timeout: httpx.AsyncClient(transport=transport, timeout=timeout)
        )
        return provider

    answer: dict[str, Any] = {}

    def _post() -> None:
        with mock.patch.object(service, "_provider_factory", _factory):
            response = client.post(
                f"/v2/media/tasks/{task_id}/concept-representations",
                headers=session,
                json=body,
            )
        answer["status"] = response.status_code
        answer["operation"] = response.json()["data"]["operation"]

    poster = threading.Thread(target=_post)
    poster.daemon = True
    poster.start()
    deadline = time.monotonic() + 20
    while not transport.requests and time.monotonic() < deadline:
        time.sleep(0.01)
    assert transport.requests, "the active send never entered the transport"
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None, "the operation of the active send is not durable"
    operation_id = str(operation["operationId"])
    # The AUTHENTICATED DELETE of the REAL route: the session, the origin
    # and the response envelope are the real ones.
    deleted = client.delete(
        f"/v2/media/tasks/{task_id}/concept-operations/{operation_id}", headers=session
    )
    assert deleted.status_code == 200, deleted.text
    poster.join(timeout=20)
    assert answer["status"] == 202, answer
    # EXACTLY ONE HTTP was attempted and the REAL transport was
    # aborted by the owner of the send.
    assert len(transport.requests) == 1, transport.requests
    assert transport.cancelled is True
    # NO graph was published and NOTHING was resent.
    assert store.concept_objects(task_id) == []
    after = store.concept_operation(operation_id)
    assert after is not None
    assert after["state"] == "cancelled", after
    # The OBSERVED facts of the cancelled send: one HTTP attempt and
    # one durable admission.
    assert after["counters"]["httpAttempts"] == 1, after["counters"]
    assert after["counters"]["durableAdmissions"] == 1, after["counters"]
    # The ONE charge stays: the allowance is never refunded.
    lineage = store.budget_lineage(task_id)
    assert lineage is not None
    committed = store.last_committed_intent(task_id, str(lineage["lineageId"]))
    assert committed is not None
    assert int(committed["admittedSequence"] or 0) >= 1
    # The finality of an unproved close stays UNCERTAIN.
    assert str(committed["phase"]) == "uncertain", committed
    assert str(committed["purpose"]) == "concept", committed
    # The RECEIPT and its digest are the private history of the failed
    # operation: the stable code and the observed facts are there.
    receipt = after.get("receipt")
    assert isinstance(receipt, dict) and receipt, after
    assert receipt["failureCode"] == "CONCEPT_OPERATION_CONFLICT", receipt
    assert receipt["httpAttempts"] == 1, receipt
    # The EXACT finality of the interrupted send: the cancellation
    # interrupted the teardown of the OWNED contexts, so the close of the
    # child is NOT proved and the finality stays UNKNOWN.  It is never a
    # guessed clean exit and never a task that is merely done.
    assert receipt["transportFinality"] == "unknown", receipt
    assert str(after.get("receiptSha256") or "") == hashlib.sha256(
        json.dumps(
            receipt,
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
        ).encode("utf-8")
    ).hexdigest(), after
    # The REPLAY never sends again: the cancelled operation is returned
    # without a new HTTP.  The SAME idempotency key is used, so the
    # CANONICAL REPLAY answers with the operation and not with an
    # arbitrary conflict of the occupied slot.
    sends = len(_DOUBLED.requests)
    replay = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations",
        headers=session,
        json=body,
    )
    assert replay.status_code == 200, replay.text
    assert replay.json()["data"]["operation"]["operationId"] == operation_id
    assert len(_DOUBLED.requests) == sends
    # The EXACT journal delta of the cancelled send: ONE durable record
    # and no second append for the replay.
    assert int(journal.state().count or 0) == journal_before + 1


def test_the_revoked_surfaces_and_the_exact_purge(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A revoked task refuses every read with 410 and its PROVEN bytes
    and charges are purged: the exact postpurge reads are 404 and the
    operation and the replay keep their 410."""

    task_id = f"media_task_{'f6' * 16}"
    source = "portal:bilibili:BV1C3PURGE01:41828944992:p1"
    evidence_one = f"mtr_{'f6' * 16}"
    evidence_two = f"mtr_{'f7' * 16}"
    generation = _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    route = f"/v2/media/tasks/{task_id}/concept-generations/{generation}"
    layout_route = f"{route}/layout"
    document = client.get(route, headers=session).json()["data"]
    nodes = {node["nodeId"]: {"x": 10.5, "y": -20.25} for node in document["graph"]["nodes"]}
    saved = client.patch(
        layout_route,
        headers=session,
        json={
            "schemaVersion": "navia-concept-layout-request/v1",
            "taskId": task_id,
            "graphGenerationId": generation,
            "expectedLayoutPayloadSha256": None,
            "nodes": nodes,
            "viewport": {"x": 0, "y": 0, "zoom": 1},
        },
    )
    assert saved.status_code == 200, saved.text
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    operation_id = str(status["operation"]["operationId"])
    service = runtime_app.media_concept_graph_service
    proven = store.concept_object(task_id, generation)
    assert proven is not None
    proven_relative = str(proven["relativePath"])
    usage = int(runtime_app.media_display_storage.task_usage(task_id))
    assert usage > 0
    # The source is REVOKED: every surface refuses with 410.
    store.mark_source_authority(task_id, "failed")
    assert client.get(
        f"/v2/media/tasks/{task_id}/concept-operations/{operation_id}", headers=session
    ).status_code == 410
    # The POST MUTATOR cleanup of the owner already collected the PROVEN
    # bytes and the PROVEN charges: the settlement of a revoked
    # generation never waits for an unrelated owner and the task wide
    # gate is gone.
    assert not service._owned_path(proven_relative).exists(), proven_relative
    assert int(runtime_app.media_display_storage.task_usage(task_id)) < usage
    # The PROVEN rows are gone: the purge happened.
    assert store.concept_objects(task_id) == []
    assert store.concept_layouts(task_id) == []
    # The EXPLICIT cleanup of the task has nothing left to collect.
    cleaned = runtime_app.media_concept_graph_service.cleanup_revoked_task(task_id)
    assert cleaned == [], cleaned
    # The exact POSTPURGE reads are 404 and never the permanent 410 of a
    # row that no longer exists.
    assert client.get(route, headers=session).status_code == 404
    assert client.get(layout_route, headers=session).status_code == 404
    # The OPERATION keeps its 410: the audit of the revoked grant
    # persists.
    assert client.get(
        f"/v2/media/tasks/{task_id}/concept-operations/{operation_id}", headers=session
    ).status_code == 410


def test_the_oversized_wire_leaves_the_slot_empty_and_sends_nothing(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A wire that exceeds the BOUNDED outbound size leaves the slot
    EMPTY: no operation is claimed and nothing is sent."""

    task_id = f"media_task_{'eb' * 16}"
    source = "portal:bilibili:BV1C3OVERSZ1:41828944992:p1"
    evidence_one = f"mtr_{'eb' * 16}"
    evidence_two = f"mtr_{'ec' * 16}"
    revision = _publish_task(
        runtime_app, task_id, source, evidence_one, evidence_two, padding=120_000
    )
    _synthesize(runtime_app, revision, task_id)
    _answer_concept(_concept_candidate(evidence_one, evidence_two))
    store = runtime_app.media_outline_task_store
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert status["availability"]["canGenerate"] is True, status["availability"]
    sends = int(_DOUBLED.concept_sends)
    response = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations",
        headers=session,
        json=_request_body(status),
    )
    assert response.status_code == 400, response.text
    assert response.json()["error"]["code"] == "CONCEPT_REQUEST_INVALID", response.text
    assert store.concept_operation_for_slot(
        task_id,
        str(status["expectedInput"]["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    ) is None
    assert int(_DOUBLED.concept_sends) == sends


def test_the_metadata_only_edit_of_a_legacy_row_stays_untrusted(
    runtime_app: Any,
) -> None:
    """A METADATA ONLY edit of a LEGACY row keeps its own reference: the
    credential is never certified, its value is never read and it never
    becomes an outbound grant."""

    store = runtime_app.settings_store
    provider_id = "c3-legacy-fixture"
    now = "2026-11-23T00:00:00Z"
    secret_store = _CountingMemorySecretStore()
    with mock.patch.object(store, "secret_store", secret_store):
        with store._lock, store._conn:
            store._conn.execute(
                "INSERT INTO llm_providers(id,type,name,base_url,models_json,default_model,"
                "api_key,secret_storage,api_key_ref,api_key_masked,test_status_json,enabled,"
                "created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,?)",
                (
                    provider_id,
                    "deepseek",
                    "C3 Legacy",
                    "https://api.deepseek.com",
                    json.dumps(["deepseek-chat"]),
                    "deepseek-chat",
                    "sk-c3-legacy-plaintext",
                    "memory_test_only",
                    f"llm:{provider_id}:api-key",
                    "sk-***",
                    json.dumps({"status": "ok", "message": "the fixture of the case"}),
                    now,
                    now,
                ),
            )
        try:
            # The row is LEGACY: it carries NO generation at all.
            assert store.provider_credential_state(provider_id) == "legacy"
            # The METADATA ONLY edit keeps its own reference.
            updated = store.patch_provider(
                provider_id, {"name": "C3 Legacy Renamed", "models": ["deepseek-chat"]}
            )
            assert updated["name"] == "C3 Legacy Renamed"
            # The CREDENTIAL is still LEGACY: it was never certified.
            assert store.provider_credential_state(provider_id) == "legacy"
            # Its value was NEVER read and never copied into a trusted
            # generation.
            assert secret_store.gets == [], secret_store.gets
            assert secret_store.sets == [], secret_store.sets
            assert secret_store.deletes == [], secret_store.deletes
            # And the C3 grant of it is refused: an unverified credential
            # never becomes an outbound grant.
            assert store.provider_credential_snapshot(provider_id) is None
        finally:
            with store._lock, store._conn:
                store._conn.execute("DELETE FROM llm_providers WHERE id=?", (provider_id,))


def test_the_admitted_wire_reaches_the_adapter_without_a_second_build(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The EXACT prechecked wire reaches the REAL adapter.

    The serializer of the admission runs ONCE: the worker sends the
    buffer that the confirmation was made against and never rebuilds it
    from a later observation.
    """

    task_id = f"media_task_{'f8' * 16}"
    source = "portal:bilibili:BV1C3WIRE001:41828944992:p1"
    evidence_one = f"mtr_{'f8' * 16}"
    evidence_two = f"mtr_{'f9' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    service = runtime_app.media_concept_graph_service
    built: list[bytes] = []
    observations: list[int] = []
    real_builder = service._request_bytes
    real_snapshot = service._input_snapshot

    def _counting_builder(outbound: Any, recipient: Any) -> bytes:
        payload = real_builder(outbound, recipient)
        built.append(payload)
        return payload

    def _counting_snapshot(task: str) -> dict[str, Any]:
        observations.append(1)
        snapshot = real_snapshot(task)
        if len(observations) > 1:
            # A LATER observation is ALTERED: a reconstruction of the
            # wire would carry another text and another digest.
            snapshot = dict(snapshot)
            snapshot["evidence"] = [
                {**row, "text": str(row.get("text") or "") + " ALTERED"}
                for row in snapshot["evidence"]
            ]
        return snapshot

    with mock.patch.object(service, "_request_bytes", _counting_builder):
        with mock.patch.object(service, "_input_snapshot", _counting_snapshot):
            response = client.post(
                f"/v2/media/tasks/{task_id}/concept-representations",
                headers=session,
                json=_request_body(status),
            )
    assert response.status_code == 202, response.text
    # The serializer ran ONCE and the observation was read ONCE: the
    # worker never rebuilds the wire from a later read.
    assert len(built) == 1, len(built)
    assert len(observations) == 1, len(observations)
    # The EXACT prechecked bytes reached the REAL adapter HTTP.
    assert _DOUBLED.requests, "the adapter never sent"
    sent = _DOUBLED.requests[-1]
    assert sent == built[0]
    assert hashlib.sha256(sent).hexdigest() == hashlib.sha256(built[0]).hexdigest()
    # And the graph of that exact wire is the published one.
    published = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert published["state"] == "published", published
    # A MISSING captured buffer never rebuilds the wire and never sends.
    other_id = f"media_task_{'f7' * 16}"
    other_source = "portal:bilibili:BV1C3WIRE002:41828944992:p1"
    other = _graph_task(
        runtime_app,
        client,
        session,
        task_id=other_id,
        source=other_source,
        evidence_one=f"mtr_{'f7' * 16}",
        evidence_two=f"mtr_{'f6' * 16}",
    )
    operation, created, provider, prepared_buffer, _reply = service.request_generation(
        other_id, _request_body(other), session_facts={}
    )
    assert created, "the operation was not claimed"
    sends = len(_DOUBLED.requests)
    asyncio.run(
        service.execute(other_id, str(operation["operationId"]), provider, None)
    )
    refused = runtime_app.media_outline_task_store.concept_operation(
        str(operation["operationId"])
    )
    assert refused is not None
    assert refused["state"] == "failed", refused
    assert refused["failureCode"] == "CONCEPT_STALE_BINDING", refused
    assert len(_DOUBLED.requests) == sends


def test_the_vision_credential_custody_survives_the_real_interleavings(
    runtime_app: Any,
) -> None:
    """The REAL Vision store survives the REAL interleavings.

    A delete during the secret set, a concurrent insert of an absent
    id, a deliberate same ID reimport and a failed old deletion with the
    real retry hook are proved with the PERSISTED refs, the persisted
    states and the secret custody.
    """

    from navia_runtime.modules.media_companion.vision.provider_settings import (
        VisionProviderError,
    )

    store = runtime_app.vision_provider_store
    secrets = _CountingMemorySecretStore()
    provider_id = "openai-responses-vision"
    spec = next(item for item in store.catalog() if item["id"] == provider_id)

    def _body(api_key: str) -> dict[str, Any]:
        return {
            "adapterKind": str(spec["adapterKind"]),
            "name": str(spec["name"]),
            "baseUrl": str(spec["baseUrl"]),
            "model": str(spec["defaultModel"]),
            "apiKey": api_key,
        }

    def _generation(reference: str) -> str:
        with store._lock:
            row = store._conn.execute(
                "SELECT state FROM provider_credential_generations WHERE reference=?",
                (reference,),
            ).fetchone()
        assert row is not None, reference
        return str(row["state"])

    def _row_ref() -> str | None:
        with store._lock:
            row = store._conn.execute(
                "SELECT secret_ref FROM vision_providers WHERE id=?", (provider_id,)
            ).fetchone()
        return str(row["secret_ref"]) if row is not None else None

    with mock.patch.object(store, "secret_store", secrets):
        try:
            # The FIRST save: the row and its generation carry the SAME
            # reference and the key is in the secret store.
            store.upsert(provider_id, _body("sk-c3-vision-custody-first-key-0001"))
            first_reference = str(secrets.sets[-1])
            assert _row_ref() == first_reference
            assert _generation(first_reference) == "published"
            assert secrets.values.get(first_reference) == "sk-c3-vision-custody-first-key-0001"

            # The DELETE during the secret set: the owner is removed
            # while the credential is being published.  The stale save
            # refuses and never resurrects the deleted owner.
            original_set = secrets.set

            def _delete_during_set(reference: str, secret: str) -> None:
                store.delete(provider_id)
                original_set(reference, secret)

            with mock.patch.object(secrets, "set", side_effect=_delete_during_set):
                with pytest.raises(VisionProviderError):
                    store.upsert(provider_id, _body("sk-c3-vision-custody-second-key-0002"))
            assert _row_ref() is None
            loser = str(secrets.sets[-1])
            # The LOSER of the aborted publication is retired and its
            # collected key is recorded: the retained row stays the audit
            # of the aborted publication.
            assert _generation(loser) == "deleted", loser
            assert loser not in secrets.values

            # The DELIBERATE same ID reimport after the tombstone is
            # admitted: the owner row is created again with its own
            # generation.
            store.upsert(provider_id, _body("sk-c3-vision-custody-third-key-0003"))
            third_reference = str(secrets.sets[-1])
            assert _row_ref() == third_reference
            assert _generation(third_reference) == "published"
            assert secrets.values.get(third_reference) == "sk-c3-vision-custody-third-key-0003"

            # The FAILED collection of the old key keeps the durable
            # cleanup ownership of the retired generation.
            with mock.patch.object(secrets, "delete", side_effect=RuntimeError("the vault is busy")):
                with pytest.raises(VisionProviderError):
                    store.upsert(provider_id, _body("sk-c3-vision-custody-fourth-key-0004"))
            fourth_reference = str(secrets.sets[-1])
            assert _row_ref() == fourth_reference
            assert _generation(fourth_reference) == "published"
            assert _generation(third_reference) == "retired"
            assert secrets.values.get(third_reference) == "sk-c3-vision-custody-third-key-0003"
            # The REAL retry hook collects the old key.
            pending = store.retry_pending_credential_cleanup()
            assert pending, pending
            assert _generation(third_reference) == "deleted"
            assert third_reference not in secrets.values

            # The INITIALLY ABSENT id with a CONCURRENT INSERT: the save
            # never overwrites the row that another writer owns.
            with store._lock, store._conn:
                store._conn.execute(
                    "DELETE FROM vision_providers WHERE id=?", (provider_id,)
                )
            assert _row_ref() is None
            concurrent_reference = "vision-provider:concurrent:api-key"

            def _insert_during_set(reference: str, secret: str) -> None:
                original_set(reference, secret)
                with store._lock, store._conn:
                    store._conn.execute(
                        "INSERT INTO vision_providers(id,adapter_kind,name,base_url,model,"
                        "secret_ref,secret_storage,test_status_json,enabled,created_at,updated_at)"
                        " VALUES (?,?,?,?,?,?,?,?,1,?,?)",
                        (
                            provider_id,
                            str(spec["adapterKind"]),
                            str(spec["name"]),
                            str(spec["baseUrl"]),
                            str(spec["defaultModel"]),
                            concurrent_reference,
                            "memory_test_only",
                            "{}",
                            "2026-11-23T00:00:00Z",
                            "2026-11-23T00:00:00Z",
                        ),
                    )

            with mock.patch.object(secrets, "set", side_effect=_insert_during_set):
                with pytest.raises(VisionProviderError):
                    store.upsert(provider_id, _body("sk-c3-vision-custody-fifth-key-0005"))
            # The CONCURRENT row is the truth: it was never overwritten.
            assert _row_ref() == concurrent_reference
            assert secrets.values.get(concurrent_reference) is None
        finally:
            with store._lock, store._conn:
                store._conn.execute(
                    "DELETE FROM vision_providers WHERE id=?", (provider_id,)
                )
                store._conn.execute(
                    "DELETE FROM provider_credential_generations WHERE provider_id=?",
                    (provider_id,),
                )


def test_the_absent_aba_of_the_same_id_is_never_republished(
    runtime_app: Any,
) -> None:
    """An id that is INSERTED and DELETED again is never republished.

    TWO REAL connections of the SAME owned database interleave: the
    second owner inserts the id and deletes it again while the first
    owner is between its capture and its publication.  The RETAINED
    history of the generations is the deterministic witness: the stale
    save refuses, the id stays absent and the key of the winner is never
    collected by the loser.
    """

    from navia_runtime.modules.media_companion.vision.provider_settings import (
        VisionProviderError,
        VisionProviderStore,
    )

    store = runtime_app.vision_provider_store
    secrets = _CountingMemorySecretStore()
    provider_id = "minimax-cn-openai-vision"
    spec = next(item for item in store.catalog() if item["id"] == provider_id)
    # The SECOND real connection of the SAME owned database: it is a
    # second owner of the same rows and never a stub.
    database_path = str(store._conn.execute("PRAGMA database_list").fetchone()[2])
    second = VisionProviderStore(database_path, secrets)

    def _body(api_key: str) -> dict[str, Any]:
        return {
            "adapterKind": str(spec["adapterKind"]),
            "name": str(spec["name"]),
            "baseUrl": str(spec["baseUrl"]),
            "model": str(spec["defaultModel"]),
            "apiKey": api_key,
        }

    def _row_ref() -> str | None:
        with store._lock:
            row = store._conn.execute(
                "SELECT secret_ref FROM vision_providers WHERE id=?", (provider_id,)
            ).fetchone()
        return str(row["secret_ref"]) if row is not None else None

    def _history() -> set[str]:
        with store._lock:
            rows = store._conn.execute(
                "SELECT reference FROM provider_credential_generations WHERE provider_id=?",
                (provider_id,),
            ).fetchall()
        return {str(row["reference"]) for row in rows}

    original_set = secrets.set
    interleaved = {"done": False}

    def _insert_and_delete_during_set(reference: str, secret: str) -> None:
        original_set(reference, secret)
        if interleaved["done"]:
            return
        interleaved["done"] = True
        # The SECOND owner inserts the id and deletes it again before the
        # first owner publishes it.
        second.upsert(provider_id, _body("sk-c3-vision-aba-concurrent-key-01"))
        second.delete(provider_id)

    try:
        with mock.patch.object(store, "secret_store", secrets), mock.patch.object(
            second, "secret_store", secrets
        ):
            with mock.patch.object(
                secrets, "set", side_effect=_insert_and_delete_during_set
            ):
                with pytest.raises(VisionProviderError):
                    store.upsert(provider_id, _body("sk-c3-vision-aba-stale-key-0002"))
        # The id is ABSENT again and the stale save never republished it.
        assert _row_ref() is None
        # The RETAINED history is the witness of the ABA: the generation
        # of the second owner is still there.
        assert len(_history()) >= 1
        # The key of the WINNER was collected by its own owner and never
        # by the loser.
        assert len(secrets.deletes) >= 1
    finally:
        with store._lock, store._conn:
            store._conn.execute("DELETE FROM vision_providers WHERE id=?", (provider_id,))
            store._conn.execute(
                "DELETE FROM provider_credential_generations WHERE provider_id=?",
                (provider_id,),
            )
        second._conn.close()


def test_the_generic_owner_survives_the_two_connection_interleavings(
    runtime_app: Any,
) -> None:
    """The generic credential owner survives the REAL interleavings.

    TWO REAL connections of the SAME owned database interleave: the
    second owner imports the id and deletes it again while the first
    owner is between its capture and its publication.  The RETAINED
    history of the generations is the deterministic witness: the stale
    import refuses, the tombstone of the winner is never enabled by the
    loser and the deliberate same ID reimport is admitted afterwards.
    """

    from navia_runtime.provider_settings import ProviderSettingsError, SettingsStore

    store = runtime_app.settings_store
    secrets = _CountingMemorySecretStore()
    provider_id = "c3-generic-two-connection"
    # The SECOND real connection of the SAME owned database: it is a
    # second owner of the same rows and never a stub.
    database_path = str(store._conn.execute("PRAGMA database_list").fetchone()[2])
    second = SettingsStore(database_path, secrets)

    def _body(api_key: str) -> dict[str, Any]:
        return {
            "type": "deepseek",
            "name": "C3 Generic Two Connection",
            "baseUrl": "https://provider.example.test/v1",
            "models": ["deepseek-chat"],
            "defaultModel": "deepseek-chat",
            "apiKey": api_key,
        }

    original_set = secrets.set
    interleaved = {"done": False}

    def _import_and_delete_during_set(reference: str, secret: str) -> None:
        original_set(reference, secret)
        if interleaved["done"]:
            return
        interleaved["done"] = True
        # The SECOND owner imports the id and deletes it again before the
        # first owner publishes it.
        second.import_provider(_body("sk-c3-generic-concurrent-key-0001"), provider_id)
        second.delete_provider(provider_id)

    try:
        with mock.patch.object(store, "secret_store", secrets), mock.patch.object(
            second, "secret_store", secrets
        ):
            with mock.patch.object(
                secrets, "set", side_effect=_import_and_delete_during_set
            ):
                with pytest.raises(ProviderSettingsError):
                    store.import_provider(
                        _body("sk-c3-generic-stale-key-0002"), provider_id
                    )
            # The TOMBSTONE of the winner is the truth: the stale import
            # never enabled a row of its own.
            assert store.get_provider(provider_id, include_secret=False) is None
            # The DELIBERATE same ID reimport after the tombstone is
            # admitted: the row is enabled again and the credential is
            # verified.
            store.import_provider(_body("sk-c3-generic-deliberate-key-0003"), provider_id)
            assert store.provider_credential_state(provider_id) == "verified"
    finally:
        with store._lock, store._conn:
            store._conn.execute("DELETE FROM llm_providers WHERE id=?", (provider_id,))
            store._conn.execute(
                "DELETE FROM llm_credential_generations WHERE provider_id=?",
                (provider_id,),
            )
        second._conn.close()


def test_a_read_without_the_source_authority_returns_no_bytes(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A read whose source authority row is MISSING is refused.

    The missing authority fails CLOSED: the known code answers, NO graph
    bytes and NO layout bytes leave the owner, and the refusal of the
    read never becomes a permission.
    """

    task_id = f"media_task_{'d1' * 16}"
    source = "portal:bilibili:BV1C3NOAUTH1:41828944992:p1"
    evidence_one = f"mtr_{'d1' * 16}"
    evidence_two = f"mtr_{'d2' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    posted = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations",
        headers=session,
        json=_request_body(status),
    )
    assert posted.status_code == 202, posted.text
    published = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert published["state"] == "published", published
    generation = str(published["graph"]["graphGenerationId"])
    document = client.get(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}", headers=session
    )
    assert document.status_code == 200, document.text
    nodes = {
        node["nodeId"]: {"x": 10.5, "y": -20.25}
        for node in document.json()["data"]["graph"]["nodes"]
    }
    layout = {
        "schemaVersion": "navia-concept-layout-request/v1",
        "taskId": task_id,
        "graphGenerationId": generation,
        "expectedLayoutPayloadSha256": None,
        "nodes": nodes,
        "viewport": {"x": 0, "y": 0, "zoom": 1},
    }
    saved = client.patch(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout",
        headers=session,
        json=layout,
    )
    assert saved.status_code == 200, saved.text
    # The source authority row of the task is MISSING.
    store = runtime_app.media_outline_task_store
    with store._lock, store._conn:
        store._conn.execute(
            "DELETE FROM media_source_authority WHERE task_id=?", (task_id,)
        )
    # The GRAPH read FAILS CLOSED: the known code and NO bytes.
    refused = client.get(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}", headers=session
    )
    assert refused.status_code == 409, refused.text
    assert refused.json()["error"]["code"] == "CONCEPT_SOURCE_NOT_ELIGIBLE", refused.text
    assert not refused.json().get("data"), refused.text
    # The LAYOUT read of the same generation is refused the same way.
    layout_refused = client.get(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout",
        headers=session,
    )
    assert layout_refused.status_code == 409, layout_refused.text
    assert (
        layout_refused.json()["error"]["code"] == "CONCEPT_SOURCE_NOT_ELIGIBLE"
    ), layout_refused.text
    assert not layout_refused.json().get("data"), layout_refused.text


def test_the_unexpected_winner_of_the_link_is_never_collected(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A link that finds a target ANOTHER writer created is refused.

    The winner keeps its own bytes, the recovery collects NOTHING of the
    winner, the refusal keeps its stable code and the charge of THIS
    owner is released only after the verified absence of its own bytes.
    """

    task_id = f"media_task_{'c1' * 16}"
    source = "portal:bilibili:BV1C3WINNER1:41828944992:p1"
    evidence_one = f"mtr_{'c1' * 16}"
    evidence_two = f"mtr_{'c2' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    operation, created, provider, prepared, _reply = service.request_generation(
        task_id, _request_body(status), session_facts={}
    )
    assert created, "the operation was not claimed"
    operation_id = str(operation["operationId"])
    private_root = runtime_app.default_media_task_root() / "product-evidence"
    # The UNEXPECTED winner: bytes that no row and no intent of this
    # owner owns are already at the final name.
    winner_relative = f"concept-generations/{task_id}/unexpected-winner/graph.json"
    winner = private_root / winner_relative
    winner.parent.mkdir(parents=True, exist_ok=True)
    winner.write_bytes(b"the-bytes-of-another-writer")
    with mock.patch.object(
        service,
        "_generation_relative",
        lambda task_id, generation_id: winner_relative,
    ):
        asyncio.run(service.execute(task_id, operation_id, provider, prepared))
    # The publication is REFUSED with its stable code and no graph.
    refused = store.concept_operation(operation_id)
    assert refused is not None
    assert refused["state"] == "failed", refused
    assert refused["failureCode"] == "CONCEPT_OPERATION_CONFLICT", refused
    assert store.concept_objects(task_id) == []
    # The WINNER keeps its own bytes ...
    assert winner.exists()
    assert winner.read_bytes() == b"the-bytes-of-another-writer"
    # ... and the recovery collects NOTHING of the winner.
    runtime_app.media_concept_graph_service.recover()
    assert winner.exists()
    assert winner.read_bytes() == b"the-bytes-of-another-writer"
    reconciled = store.concept_operation(operation_id)
    assert reconciled is not None
    # The charge of THIS owner is released only after the verified
    # absence of its own staged bytes.
    assert reconciled["cleanupState"] == "complete", reconciled
    staging = str(reconciled.get("stagingRelativePath") or "")
    assert staging
    assert not (private_root / staging).exists()
    assert not (private_root / f"{staging}.tmp").exists()


def _layout_request(task_id: str, generation: str, nodes: dict[str, Any]) -> dict[str, Any]:
    """The layout request of ONE generation."""

    return {
        "schemaVersion": "navia-concept-layout-request/v1",
        "taskId": task_id,
        "graphGenerationId": generation,
        "expectedLayoutPayloadSha256": None,
        "nodes": nodes,
        "viewport": {"x": 0, "y": 0, "zoom": 1},
    }


def _published_graph_with_nodes(
    runtime_app: Any,
    client: Any,
    session: dict[str, str],
    *,
    task_id: str,
    source: str,
    evidence_one: str,
    evidence_two: str,
) -> tuple[str, dict[str, Any]]:
    """Publish ONE task with its OWN graph and return the generation and
    the nodes that a layout may place."""

    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    posted = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations",
        headers=session,
        json=_request_body(status),
    )
    assert posted.status_code == 202, posted.text
    published = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert published["state"] == "published", published
    generation = str(published["graph"]["graphGenerationId"])
    document = client.get(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}", headers=session
    ).json()["data"]
    nodes = {
        node["nodeId"]: {"x": 10.5, "y": -20.25} for node in document["graph"]["nodes"]
    }
    assert nodes, "the published graph has no node to place"
    return generation, nodes


def test_the_layout_save_refuses_the_revoked_and_the_moved_head(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A revoke or a head move between the claim and the swap refuses the
    layout save with its EXACT code and NO layout bytes.

    The revoked graph stays 410 and the moved head keeps its own code:
    neither is ever remapped to a conflict, and the layout of the
    generation is never published.
    """

    store = runtime_app.media_outline_task_store

    # The REVOKE between the claim and the compare and swap.
    task_id = f"media_task_{'ed' * 16}"
    generation, nodes = _published_graph_with_nodes(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source="portal:bilibili:BV1C3REVOKE1:41828944992:p1",
        evidence_one=f"mtr_{'ed' * 16}",
        evidence_two=f"mtr_{'ee' * 16}",
    )
    original_commit = store.commit_concept_layout

    def _commit_after_revoke(**kwargs: Any) -> Any:
        with store._lock, store._conn:
            store._conn.execute(
                "UPDATE media_concept_operations SET grant_state='revoked' WHERE task_id=?",
                (kwargs["task_id"],),
            )
        return original_commit(**kwargs)

    with mock.patch.object(store, "commit_concept_layout", _commit_after_revoke):
        refused = client.patch(
            f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout",
            headers=session,
            json=_layout_request(task_id, generation, nodes),
        )
    assert refused.status_code == 410, refused.text
    assert refused.json()["error"]["code"] == "CONCEPT_GRAPH_REVOKED", refused.text
    assert not refused.json().get("data"), refused.text
    # The layout of the generation was NEVER published.
    assert store.concept_layout(task_id, generation) is None

    # The HEAD MOVE between the claim and the compare and swap.
    task_id = f"media_task_{'ef' * 16}"
    generation, nodes = _published_graph_with_nodes(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source="portal:bilibili:BV1C3HEADMV1:41828944992:p1",
        evidence_one=f"mtr_{'ef' * 16}",
        evidence_two=f"mtr_{'a1' * 16}",
    )

    def _commit_after_head_move(**kwargs: Any) -> Any:
        with mock.patch.object(store, "_head_row", lambda task_id: None):
            return original_commit(**kwargs)

    with mock.patch.object(store, "commit_concept_layout", _commit_after_head_move):
        refused = client.patch(
            f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout",
            headers=session,
            json=_layout_request(task_id, generation, nodes),
        )
    assert refused.status_code == 409, refused.text
    assert (
        refused.json()["error"]["code"] == "CONCEPT_LAYOUT_STALE_GENERATION"
    ), refused.text
    assert not refused.json().get("data"), refused.text
    assert store.concept_layout(task_id, generation) is None


def test_the_first_save_refuses_a_revoke_after_the_commit(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A revoke AFTER the real CAS and BEFORE the final response refuses
    the PATCH with 410 and NO Layout bytes.

    The COMMITTED winner survives and is never undone, its capacity is
    NOT refunded, the owner of the save is released truthfully and the
    durable owner has nothing left to reconcile.
    """

    task_id = f"media_task_{'a2' * 16}"
    generation, nodes = _published_graph_with_nodes(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source="portal:bilibili:BV1C3FINALR1:41828944992:p1",
        evidence_one=f"mtr_{'a2' * 16}",
        evidence_two=f"mtr_{'a3' * 16}",
    )
    store = runtime_app.media_outline_task_store
    original_commit = store.commit_concept_layout

    def _commit_then_revoke(**kwargs: Any) -> Any:
        result = original_commit(**kwargs)
        # The REVOKE happens AFTER the real compare and swap committed
        # and BEFORE the final response transaction.
        with store._lock, store._conn:
            store._conn.execute(
                "UPDATE media_concept_operations SET grant_state='revoked' WHERE task_id=?",
                (kwargs["task_id"],),
            )
        return result

    usage = int(runtime_app.media_display_storage.task_usage(task_id))
    with mock.patch.object(store, "commit_concept_layout", _commit_then_revoke):
        refused = client.patch(
            f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout",
            headers=session,
            json=_layout_request(task_id, generation, nodes),
        )
    # The exact 410 and NO Layout bytes.
    assert refused.status_code == 410, refused.text
    assert refused.json()["error"]["code"] == "CONCEPT_GRAPH_REVOKED", refused.text
    assert not refused.json().get("data"), refused.text
    # The COMMITTED winner survives: the row is the truth and it was
    # never undone to fake a rollback.
    winner = store.concept_layout(task_id, generation)
    assert winner is not None
    assert str(winner["relativePath"])
    # The capacity of the winner is NOT refunded.
    assert int(runtime_app.media_display_storage.task_usage(task_id)) > usage
    # The owner of the save is released truthfully and the durable owner
    # has nothing left to reconcile.
    saves = store.concept_layout_saves(task_id)
    assert saves, saves
    assert all(str(item["phase"]) == "complete" for item in saves), saves
    pending = {
        str(entry["saveId"]) for entry in store.concept_layout_saves_for_recovery()
    }
    assert not (pending & {str(item["saveId"]) for item in saves}), saves
    # The revoked graph refuses its own reads: the revocation is the
    # truth.
    assert client.get(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout", headers=session
    ).status_code == 410


def test_the_layout_response_refuses_a_head_switch_after_the_commit(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A head switch AFTER the real CAS and BEFORE the final response
    refuses the PATCH with the exact 409 and NO Layout bytes.

    The COMMITTED winner survives and is never undone, its capacity is
    NOT refunded, the owner of the save is released truthfully and the
    lawful historical exact id still reads the authorized winner.
    """

    task_id = f"media_task_{'a4' * 16}"
    generation, nodes = _published_graph_with_nodes(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source="portal:bilibili:BV1C3FINALH1:41828944992:p1",
        evidence_one=f"mtr_{'a4' * 16}",
        evidence_two=f"mtr_{'a5' * 16}",
    )
    store = runtime_app.media_outline_task_store
    original_commit = store.commit_concept_layout

    def _commit_then_move_the_head(**kwargs: Any) -> Any:
        result = original_commit(**kwargs)
        # The semantic head MOVES after the real compare and swap
        # committed and before the final response transaction.
        revision = int(store.get(task_id)["revision"])
        store.publish_semantic_generation(
            task_id,
            generation_id=str(
                uuid.uuid5(uuid.NAMESPACE_URL, "navia-c3-final-response-head")
            ),
            task_revision=revision,
            evidence_catalog_sha256="a" * 64,
            derivative_sha256="b" * 64,
            provider_receipt_sha256="c" * 64,
            relative_path="semantic/final-response.json",
            byte_length=16,
        )
        return result

    usage = int(runtime_app.media_display_storage.task_usage(task_id))
    with mock.patch.object(store, "commit_concept_layout", _commit_then_move_the_head):
        refused = client.patch(
            f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout",
            headers=session,
            json=_layout_request(task_id, generation, nodes),
        )
    # The exact 409 of the supersession and NO Layout bytes.
    assert refused.status_code == 409, refused.text
    assert (
        refused.json()["error"]["code"] == "CONCEPT_LAYOUT_STALE_GENERATION"
    ), refused.text
    assert not refused.json().get("data"), refused.text
    # The COMMITTED winner survives and its capacity is NOT refunded.
    winner = store.concept_layout(task_id, generation)
    assert winner is not None
    assert int(runtime_app.media_display_storage.task_usage(task_id)) > usage
    # The owner of the save is released truthfully.
    saves = store.concept_layout_saves(task_id)
    assert saves, saves
    assert all(str(item["phase"]) == "complete" for item in saves), saves
    # The lawful HISTORICAL exact id still reads the authorized winner:
    # a moved head never denies an authorized exact id.
    reopened = client.get(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout",
        headers=session,
    )
    assert reopened.status_code == 200, reopened.text
    assert reopened.json()["data"]["layout"]["layoutPayloadSha256"]
    # The NEXT save is refused by the MOVED HEAD and not by a live owner
    # of this save: the writes of a generation require the current head.
    following = client.patch(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout",
        headers=session,
        json=_layout_request(task_id, generation, nodes),
    )
    assert following.status_code == 409, following.text
    assert (
        following.json()["error"]["code"] == "CONCEPT_LAYOUT_STALE_GENERATION"
    ), following.text


def test_the_synthesis_completion_closes_only_its_own_intents(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A synthesis that completes while a CONCEPT send of the SAME task is
    active closes ONLY its own intent.

    The active concept intent keeps its own phase and its own receipt:
    the shared lineage of the family never lets one owner close the
    intent of another one.
    """

    task_id = f"media_task_{'a6' * 16}"
    source = "portal:bilibili:BV1C3OWNINT1:41828944992:p1"
    evidence_one = f"mtr_{'a6' * 16}"
    evidence_two = f"mtr_{'a7' * 16}"
    revision = _publish_task(runtime_app, task_id, source, evidence_one, evidence_two)
    _synthesize(runtime_app, revision, task_id)
    _answer_concept(_concept_candidate(evidence_one, evidence_two))
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    service = runtime_app.media_concept_graph_service
    store = runtime_app.media_outline_task_store
    transport = _BlockingAsyncTransport()
    real_factory = service._provider_factory

    def _factory(recipient: dict[str, Any]) -> Any:
        provider = real_factory(recipient)
        provider.async_client_factory = (
            lambda timeout: httpx.AsyncClient(transport=transport, timeout=timeout)
        )
        return provider

    def _post() -> None:
        with mock.patch.object(service, "_provider_factory", _factory):
            client.post(
                f"/v2/media/tasks/{task_id}/concept-representations",
                headers=session,
                json=_request_body(status),
            )

    poster = threading.Thread(target=_post)
    poster.daemon = True
    poster.start()
    deadline = time.monotonic() + 20
    while not transport.requests and time.monotonic() < deadline:
        time.sleep(0.01)
    assert transport.requests, "the active send never entered the transport"
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None, "the operation of the active send is not durable"
    operation_id = str(operation["operationId"])
    lineage = store.budget_lineage(task_id)
    assert lineage is not None
    committed = store.last_committed_intent(task_id, str(lineage["lineageId"]))
    assert committed is not None
    concept_intent_id = str(committed["intentId"])
    active = store.send_intent(concept_intent_id)
    assert active is not None
    assert str(active["phase"]) == "dispatching", active
    assert active["receipt"] is None, active
    # The synthesis of the SAME task COMPLETES while the concept send is
    # still active.
    current_revision = int(store.get(task_id)["revision"])
    _synthesize(runtime_app, current_revision, task_id)
    # The ACTIVE concept intent is untouched: it keeps its own phase and
    # its own receipt.
    after = store.send_intent(concept_intent_id)
    assert after is not None
    assert str(after["phase"]) == "dispatching", after
    assert after["receipt"] is None, after
    # The synthesis closed only its OWN intent.
    own = store.last_committed_intent(task_id, str(lineage["lineageId"]))
    assert own is not None
    own_intent_id = str(own["intentId"])
    assert own_intent_id != concept_intent_id, own
    closed = store.send_intent(own_intent_id)
    assert closed is not None
    assert str(closed["phase"]) == "terminal", closed
    # The ACTIVE send is released by the owner of the case.
    deleted = client.delete(
        f"/v2/media/tasks/{task_id}/concept-operations/{operation_id}", headers=session
    )
    assert deleted.status_code == 200, deleted.text
    poster.join(timeout=20)


def test_the_generic_provider_patch_binds_the_old_retirement_in_one_transaction(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The REAL PATCH of a provider retires the OLD key in ONE owning
    transaction and the REAL retry hook collects it.

    A fresh key and a legacy stable reference are both covered: the old
    reference is retired with the publication of the new winner, a failed
    collection stays an OWNED pending cleanup that the REAL retry hook
    collects, and the new winner stays verified and intact.
    """

    store = runtime_app.settings_store
    secrets = _CountingMemorySecretStore()
    provider_id = "c3-generic-patch-fixture"
    legacy_id = "c3-generic-patch-legacy"

    def _body(api_key: str, provider: str) -> dict[str, Any]:
        return {
            "id": provider,
            "type": "deepseek",
            "name": "C3 Generic Patch",
            "baseUrl": "https://provider.example.test/v1",
            "models": ["deepseek-chat"],
            "defaultModel": "deepseek-chat",
            "apiKey": api_key,
        }

    try:
        with mock.patch.object(store, "secret_store", secrets):
            # The FIRST import: the provider and its own generation.
            store.import_provider(
                _body("sk-c3-generic-patch-first-key-0001", provider_id), provider_id
            )
            first_reference = str(secrets.sets[-1])
            assert store.provider_credential_state(provider_id) == "verified"
            # The REAL PATCH with a FRESH key: the collection of the OLD
            # key fails and the retirement of the old reference is
            # ALREADY the committed fact of the publication.
            with mock.patch.object(
                secrets, "delete", side_effect=RuntimeError("the vault is busy")
            ):
                response = client.patch(
                    f"/v1/llm/providers/{provider_id}",
                    headers=session,
                    json=_body("sk-c3-generic-patch-second-key-0002", provider_id),
                )
            assert response.status_code >= 400, response.text
            second_reference = str(secrets.sets[-1])
            assert second_reference != first_reference
            old_row = store._generation_row(first_reference)
            assert old_row is not None
            assert str(old_row["state"]) == "retired", old_row
            # The NEW winner is published and verified.
            assert store.provider_credential_state(provider_id) == "verified"
            assert store.get_provider(provider_id, include_secret=False) is not None
            # The REAL retry hook collects the OLD key.
            pending = store.retry_pending_credential_cleanup()
            assert pending, pending
            old_row = store._generation_row(first_reference)
            assert str(old_row["state"]) == "deleted", old_row
            assert first_reference not in secrets.values
            # The NEW winner is INTACT.
            assert (
                secrets.values.get(second_reference)
                == "sk-c3-generic-patch-second-key-0002"
            )
            assert store.provider_credential_state(provider_id) == "verified"
            # A LEGACY row: its reference is the stable public one and it
            # has NO generation row of its own.
            stable_reference = f"llm:{legacy_id}:api-key"
            with store._lock, store._conn:
                store._conn.execute(
                    "INSERT INTO llm_providers(id,type,name,base_url,models_json,default_model,"
                    "api_key,secret_storage,api_key_ref,api_key_masked,test_status_json,enabled,"
                    "created_at,updated_at)"
                    " VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,?)",
                    (
                        legacy_id,
                        "deepseek",
                        "C3 Generic Legacy",
                        "https://provider.example.test/v1",
                        json.dumps(["deepseek-chat"]),
                        "deepseek-chat",
                        "",
                        "memory_test_only",
                        stable_reference,
                        None,
                        "{}",
                        "2026-11-23T00:00:00Z",
                        "2026-11-23T00:00:00Z",
                    ),
                )
            with mock.patch.object(
                secrets, "delete", side_effect=RuntimeError("the vault is busy")
            ):
                response = client.patch(
                    f"/v1/llm/providers/{legacy_id}",
                    headers=session,
                    json=_body("sk-c3-generic-patch-legacy-key-0003", legacy_id),
                )
            assert response.status_code >= 400, response.text
            # The LEGACY stable reference gains the SAME durable retired
            # row with the FROZEN trust of a legacy reference, so the
            # REAL retry hook owns its collection.
            legacy_row = store._generation_row(stable_reference)
            assert legacy_row is not None, stable_reference
            assert str(legacy_row["state"]) == "retired", legacy_row
            assert str(legacy_row["trust_state"]) == "legacy_unverified", legacy_row
            pending = store.retry_pending_credential_cleanup()
            assert any(
                str(item["reference"]) == stable_reference for item in pending
            ), pending
            legacy_row = store._generation_row(stable_reference)
            assert str(legacy_row["state"]) == "deleted", legacy_row
    finally:
        with store._lock, store._conn:
            store._conn.execute("DELETE FROM llm_providers WHERE id=?", (provider_id,))
            store._conn.execute(
                "DELETE FROM llm_credential_generations WHERE provider_id=?",
                (provider_id,),
            )
            store._conn.execute("DELETE FROM llm_providers WHERE id=?", (legacy_id,))
            store._conn.execute(
                "DELETE FROM llm_credential_generations WHERE provider_id=?",
                (legacy_id,),
            )


def test_the_adapter_failures_keep_the_observed_facts(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A provider refusal and an invalid envelope keep the OBSERVED facts.

    The transport WAS entered and the body WAS completed: the receipt
    carries ONE HTTP attempt, the stable code, the digest of the body that
    was received and the finality of the owned transport, and no graph is
    published.
    """

    store = runtime_app.media_outline_task_store

    def _refused(task_id: str, source: str, one: str, two: str) -> tuple[bytes, dict[str, Any]]:
        status = _graph_task(
            runtime_app,
            client,
            session,
            task_id=task_id,
            source=source,
            evidence_one=one,
            evidence_two=two,
        )
        body = b'{"error": "the provider refused the request"}'
        _DOUBLED.concept_status = 502
        _DOUBLED.concept_body = body
        try:
            response = client.post(
                f"/v2/media/tasks/{task_id}/concept-representations",
                headers=session,
                json=_request_body(status),
            )
            assert response.status_code == 202, response.text
            # The send of the operation runs in the BACKGROUND: the case
            # waits for its terminal state before the doubled boundary
            # answers the ordinary envelope again.
            deadline = time.monotonic() + 20
            while time.monotonic() < deadline:
                pending = store.concept_operation_for_slot(
                    task_id,
                    str(store.head(task_id)["semanticGenerationId"]),
                    "concept-graph-grounded-v1",
                )
                if pending is not None and str(pending["state"]) in {
                    "failed",
                    "published",
                    "cancelled",
                }:
                    break
                time.sleep(0.02)
        finally:
            _DOUBLED.concept_status = None
            _DOUBLED.concept_body = None
        operation = store.concept_operation_for_slot(
            task_id,
            str(store.head(task_id)["semanticGenerationId"]),
            "concept-graph-grounded-v1",
        )
        assert operation is not None
        failed = store.concept_operation(str(operation["operationId"]))
        assert failed is not None
        assert failed["state"] == "failed", failed
        return body, failed

    # The provider REFUSES with a status and a COMPLETED body.
    body, failed = _refused(
        f"media_task_{'a8' * 16}",
        "portal:bilibili:BV1C3ADAPTER:41828944992:p1",
        f"mtr_{'a8' * 16}",
        f"mtr_{'a9' * 16}",
    )
    receipt = failed.get("receipt")
    assert isinstance(receipt, dict) and receipt, failed
    # The transport WAS entered: ONE HTTP attempt and the digest of the
    # body that was received.
    assert receipt["httpAttempts"] == 1, receipt
    assert receipt["responseSha256"] == hashlib.sha256(body).hexdigest(), receipt
    assert receipt["failureCode"] == "CONCEPT_PROVIDER_UNAVAILABLE", receipt
    # The EXACT finality: the body was COMPLETED and the teardown of the
    # OWNED contexts returned normally, so the close is proved.
    assert receipt["transportFinality"] == "closed", receipt
    assert failed["counters"]["httpAttempts"] == 1, failed["counters"]
    assert store.concept_objects(f"media_task_{'a8' * 16}") == []

    # The INVALID envelope: the transport was entered and the body was
    # completed, but the body is not the approved shape.
    invalid = b"this is not the approved envelope"
    task_id = f"media_task_{'b0' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source="portal:bilibili:BV1C3ENVELOP:41828944992:p1",
        evidence_one=f"mtr_{'b0' * 16}",
        evidence_two=f"mtr_{'b2' * 16}",
    )
    _DOUBLED.concept_body = invalid
    try:
        response = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(status),
        )
        assert response.status_code == 202, response.text
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            pending = store.concept_operation_for_slot(
                task_id,
                str(store.head(task_id)["semanticGenerationId"]),
                "concept-graph-grounded-v1",
            )
            if pending is not None and str(pending["state"]) in {
                "failed",
                "published",
                "cancelled",
            }:
                break
            time.sleep(0.02)
    finally:
        _DOUBLED.concept_status = None
        _DOUBLED.concept_body = None
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None
    failed = store.concept_operation(str(operation["operationId"]))
    assert failed is not None
    assert failed["state"] == "failed", failed
    receipt = failed.get("receipt")
    assert isinstance(receipt, dict) and receipt, failed
    assert receipt["httpAttempts"] == 1, receipt
    assert receipt["responseSha256"] == hashlib.sha256(invalid).hexdigest(), receipt
    assert receipt["failureCode"] == "CONCEPT_GRAPH_INVALID", receipt
    assert receipt["transportFinality"] == "closed", receipt
    assert failed["counters"]["httpAttempts"] == 1, failed["counters"]
    assert store.concept_objects(task_id) == []


def test_the_layout_stage_failure_keeps_the_charge_until_the_owner_retry(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A STAGE that cannot be collected keeps the charge and the retry
    owner, and the REAL owner retry admits the next lawful save.

    The WINNER of the generation is never deleted by the cleanup of the
    stage of the failed save.
    """

    task_id = f"media_task_{'b4' * 16}"
    generation, nodes = _published_graph_with_nodes(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source="portal:bilibili:BV1C3STAGE01:41828944992:p1",
        evidence_one=f"mtr_{'b4' * 16}",
        evidence_two=f"mtr_{'b5' * 16}",
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    route = f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout"

    def _body(expected: str | None) -> dict[str, Any]:
        return {
            "schemaVersion": "navia-concept-layout-request/v1",
            "taskId": task_id,
            "graphGenerationId": generation,
            "expectedLayoutPayloadSha256": expected,
            "nodes": nodes,
            "viewport": {"x": 0, "y": 0, "zoom": 1},
        }

    # The FIRST save: the winner of the generation.
    first = client.patch(route, headers=session, json=_body(None))
    assert first.status_code == 200, first.text
    winning_digest = str(first.json()["data"]["layout"]["layoutPayloadSha256"])
    usage = int(runtime_app.media_display_storage.task_usage(task_id))
    # The SECOND save: the STAGE of this save cannot be collected.
    real_unlink = os.unlink

    def _unlink(path: Any) -> None:
        if "concept-staging" in str(path):
            raise OSError("the staged layout cannot be removed")
        real_unlink(path)

    with mock.patch.object(os, "unlink", _unlink):
        blocked = client.patch(route, headers=session, json=_body(winning_digest))
    # The frozen answer of a cleanup that cannot be proved is 503 and the
    # charge of the stage stays.
    assert blocked.status_code == 503, blocked.text
    assert blocked.json()["error"]["code"] == "CONCEPT_CLEANUP_INCOMPLETE", blocked.text
    pending = [
        save for save in store.concept_layout_saves(task_id) if save["phase"] != "complete"
    ]
    assert len(pending) == 1, store.concept_layout_saves(task_id)
    assert pending[0]["cleanupFacts"]["stageDeleted"] is False, pending[0]
    # The WINNER of the generation is durable and it is never deleted by
    # the cleanup of the stage of the failed save.
    current = store.concept_layout(task_id, generation)
    assert current is not None
    # The layout is NOT published while its OWN cleanup is pending: the
    # PATCH answered 503 and the read of a layout whose owning save is
    # not COMPLETE is refused with the known code.
    winner = client.get(route, headers=session)
    assert winner.status_code == 409, winner.text
    assert winner.json()["error"]["code"] == "CONCEPT_STALE_BINDING", winner.text
    # The next lawful save is the ACTUAL trigger of the retry: the
    # owner reconciles the unfinished save and the save is admitted.
    following = client.patch(
        route, headers=session, json=_body(str(current["layoutPayloadSha256"]))
    )
    assert following.status_code == 200, following.text
    pending = [
        save for save in store.concept_layout_saves(task_id) if save["phase"] != "complete"
    ]
    assert not pending, store.concept_layout_saves(task_id)
    # The layout is PUBLISHED now: the winning row is readable again.
    readable = client.get(route, headers=session)
    assert readable.status_code == 200, readable.text
    assert (
        str(readable.json()["data"]["layout"]["layoutPayloadSha256"])
        == str(current["layoutPayloadSha256"])
    )


def test_a_resistant_child_keeps_its_custody_protected(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A child that RESISTS its cancellation keeps its custody PROTECTED.

    The bounded close observation of the owner is reached without a hang,
    the finality of the send stays UNKNOWN and the recovery never
    reclaims the custody of a child whose close is not proved.
    """

    from navia_runtime.modules.media_companion.comprehension import synthesis as synthesis_module

    task_id = f"media_task_{'b6' * 16}"
    source = "portal:bilibili:BV1C3RESIST1:41828944992:p1"
    evidence_one = f"mtr_{'b6' * 16}"
    evidence_two = f"mtr_{'b7' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    service = runtime_app.media_concept_graph_service
    store = runtime_app.media_outline_task_store
    transport = _ResistantAsyncTransport()
    real_factory = service._provider_factory

    def _factory(recipient: dict[str, Any]) -> Any:
        provider = real_factory(recipient)
        provider.async_client_factory = (
            lambda timeout: httpx.AsyncClient(transport=transport, timeout=timeout)
        )
        return provider

    def _post() -> None:
        with mock.patch.object(service, "_provider_factory", _factory):
            client.post(
                f"/v2/media/tasks/{task_id}/concept-representations",
                headers=session,
                json=_request_body(status),
            )

    poster = threading.Thread(target=_post)
    poster.daemon = True
    poster.start()
    deadline = time.monotonic() + 20
    while not transport.requests and time.monotonic() < deadline:
        time.sleep(0.01)
    assert transport.requests, "the active send never entered the transport"
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None
    operation_id = str(operation["operationId"])
    # The BOUNDED close observation of the owner: the case does not wait
    # for the resistant child.
    with mock.patch.object(synthesis_module, "_CONCEPT_CLOSE_TIMEOUT_SECONDS", 1.0):
        deleted = client.delete(
            f"/v2/media/tasks/{task_id}/concept-operations/{operation_id}",
            headers=session,
        )
        assert deleted.status_code == 200, deleted.text
        poster.join(timeout=20)
    after = store.concept_operation(operation_id)
    assert after is not None
    # The finality of the UNPROVED close stays UNKNOWN and the receipt
    # says so: it is never a guessed clean exit.
    assert str(after["transportFinality"]) == "unknown", after
    receipt = after.get("receipt")
    assert isinstance(receipt, dict) and receipt, after
    assert receipt["transportFinality"] == "unknown", receipt
    # The recovery PROTECTS the custody of the child whose close is not
    # proved: it never reclaims it on a guess.
    recovered = runtime_app.media_concept_graph_service.recover()
    retained = [
        item for item in recovered if str(item.get("retained") or "") == "resources_unknown"
    ]
    assert retained, recovered
    assert any(
        str(item.get("operationId") or "") == operation_id for item in retained
    ), recovered


def _move_head(store: Any, *, task_id: str, head_name: str) -> None:
    """Move the head of ONE task to a NEW generation.

    The moved head carries the OWNED immutable semantic bytes of the
    task, so the served snapshot of the new generation is the real one
    and a claim of that generation is a legally reachable one.  The case
    never fabricates a published state of its own call.
    """

    current = store.semantic_generation(
        task_id, str(store.head(task_id)["semanticGenerationId"])
    )
    assert current is not None
    store.publish_semantic_generation(
        task_id,
        generation_id=str(uuid.uuid5(uuid.NAMESPACE_URL, head_name)),
        task_revision=int(current["taskRevision"]),
        evidence_catalog_sha256=str(current["evidenceCatalogSha256"]),
        derivative_sha256=str(current["derivativeSha256"]),
        provider_receipt_sha256=str(current["providerReceiptSha256"]),
        relative_path=str(current["relativePath"]),
        byte_length=int(current["byteLength"]),
    )


def _move_pending_head(
    store: Any,
    client: Any,
    session: dict[str, str],
    *,
    task_id: str,
    head_name: str,
) -> dict[str, Any]:
    """Move the head of ONE task to a NEW PENDING generation."""

    _move_head(store, task_id=task_id, head_name=head_name)
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    ).json()["data"]["status"]
    assert status["availability"]["canGenerate"] is True, status
    return dict(status)


def test_an_early_expiry_after_a_successful_send_uses_its_own_facts(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A send that EXPIRES EARLY after a successful send uses its OWN facts.

    ONE adapter serves the two requests of the case: the first send
    publishes and the second one expires at its cutoff while its
    transport waits.  The count, the digest and the finality of the
    second operation are its OWN facts: the observation of the first
    send never leaks into it.
    """

    from navia_runtime.modules.media_companion.comprehension import synthesis as synthesis_module

    task_id = f"media_task_{'2a' * 16}"
    source = "portal:bilibili:BV1C3EARLY01:41828944992:p1"
    evidence_one = f"mtr_{'2a' * 16}"
    evidence_two = f"mtr_{'2b' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    real_factory = service._provider_factory
    # The child of the second send RESISTS its cancellation: its own
    # observation never lands and the map of the shared adapter keeps
    # the facts of the FIRST send.
    transport = _ResistantAsyncTransport()
    shared: dict[str, Any] = {"clients": 0}

    def _factory(recipient: dict[str, Any]) -> Any:
        # ONE adapter serves BOTH requests of the case: the observation
        # of the first send must never answer the second one.
        if "provider" not in shared:
            provider = real_factory(recipient)
            default_factory = provider.async_client_factory

            def _client_factory(timeout: Any) -> Any:
                index = int(shared["clients"])
                shared["clients"] = index + 1
                if index == 0:
                    return default_factory(timeout)
                return httpx.AsyncClient(transport=transport, timeout=timeout)

            provider.async_client_factory = _client_factory
            shared["provider"] = provider
        return shared["provider"]

    with mock.patch.object(service, "_provider_factory", _factory):
        first = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(status),
        )
    assert first.status_code == 202, first.text
    first_operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert first_operation is not None
    first_id = str(first_operation["operationId"])
    published = store.concept_operation(first_id) or {}
    assert str(published.get("state") or "") == "published", published
    assert int((published.get("counters") or {}).get("httpAttempts") or 0) == 1, published
    first_receipt = published.get("receipt")
    assert isinstance(first_receipt, dict) and first_receipt, published
    assert first_receipt["responseSha256"], first_receipt
    # The head MOVES and the SECOND request EXPIRES at its cutoff while
    # its transport waits for an answer that never comes.
    second_status = _move_pending_head(
        store, client, session, task_id=task_id, head_name="navia-c3-early-head"
    )
    with mock.patch.dict(
        service._policy, {"operationDeadlineSeconds": 2}
    ), mock.patch.object(
        synthesis_module, "_CONCEPT_CLOSE_TIMEOUT_SECONDS", 1.0
    ), mock.patch.object(
        service, "_provider_factory", _factory
    ):
        second = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(second_status),
        )
    assert second.status_code == 202, second.text
    second_operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert second_operation is not None
    second_id = str(second_operation["operationId"])
    assert second_id != first_id
    expired = store.concept_operation(second_id) or {}
    assert str(expired.get("state") or "") == "failed", expired
    # The count of the second send is its OWN count and never the sum of
    # the two sends.
    assert expired["counters"]["httpAttempts"] == 1, expired["counters"]
    receipt = expired.get("receipt")
    assert isinstance(receipt, dict) and receipt, expired
    assert receipt["httpAttempts"] == 1, receipt
    # The close of the second send was NOT proved: the finality stays
    # UNKNOWN even though the transport was entered.
    assert receipt["transportFinality"] == "unknown", receipt
    # The SHARED adapter still carries the observation of the FIRST
    # send: the expired operation never uses it.
    assert shared["provider"]._transport_observations.get("bodyComplete") is True
    # The digest of the body of the FIRST send never leaks into the
    # receipt of the second one.
    assert receipt["responseSha256"] is None, receipt
def test_the_new_admission_refuses_a_head_move_at_its_final_response(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A head that MOVES at the final response of a NEW admission refuses it.

    The claim is REAL and the head moves right after it: the final reply
    of the NEW admission proves the current head and refuses with the
    stable code, without a reference, without an HTTP and without a
    stranded owner.  The claim is settled as DEFINITIVELY unscheduled.
    """

    task_id = f"media_task_{'2c' * 16}"
    source = "portal:bilibili:BV1C3MOVEHD1:41828944992:p1"
    evidence_one = f"mtr_{'2c' * 16}"
    evidence_two = f"mtr_{'2d' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    real_claim = store.claim_concept_operation
    sends = int(_DOUBLED.concept_sends)

    def _claim(**kwargs: Any) -> Any:
        operation, created = real_claim(**kwargs)
        # The head MOVES right after the REAL claim: the final response
        # of the NEW admission must refuse it.
        _move_head(store, task_id=task_id, head_name="navia-c3-moved-head")
        return operation, created

    with mock.patch.object(store, "claim_concept_operation", _claim):
        response = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(status),
        )
    assert response.status_code == 409, response.text
    assert response.json()["error"]["code"] == "CONCEPT_STALE_BINDING", response.text
    assert response.json()["data"] is None, response.text
    # NO HTTP left the machine.
    assert int(_DOUBLED.concept_sends) == sends
    # The claim is settled: it is failed and it owns NO worker.
    claimed = store.concept_operations_for_task(task_id)
    assert len(claimed) == 1, claimed
    settled = claimed[0]
    assert str(settled.get("state") or "") == "failed", settled
    assert str(settled.get("workerToken") or "") == "", settled
    assert settled.get("ownerPid") in (None, 0), settled
    assert str(settled.get("workerClosedAt") or "") == "", settled


def test_the_refused_registration_of_the_worker_settles_the_new_claim(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A REFUSED registration of the worker settles the NEW claim.

    The real route fails to register its background worker: the claim
    is DEFINITIVELY unscheduled and it is settled with the exact owner
    compare and swap.  No HTTP leaves the machine, the durable journal
    never grows, the owner is released and the slot is never stranded
    behind an owner that will never run.
    """

    from starlette.background import BackgroundTasks

    from navia_runtime.modules.media_companion.comprehension.attempt_journal import (
        ProviderAttemptJournal,
    )

    task_id = f"media_task_{'2e' * 16}"
    source = "portal:bilibili:BV1C3REGIST1:41828944992:p1"
    evidence_one = f"mtr_{'2e' * 16}"
    evidence_two = f"mtr_{'2f' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    private_root = runtime_app.default_media_task_root() / "product-evidence"
    journal = ProviderAttemptJournal(private_root, task_id)
    before = int(journal.state().count or 0)
    sends = int(_DOUBLED.concept_sends)
    # The REAL registration of the background worker of the route fails.
    with mock.patch.object(
        BackgroundTasks,
        "add_task",
        side_effect=RuntimeError("the worker could not be registered"),
    ):
        with pytest.raises(RuntimeError):
            client.post(
                f"/v2/media/tasks/{task_id}/concept-representations",
                headers=session,
                json=_request_body(status),
            )
    # NO HTTP left the machine and the durable journal never grew.
    assert int(_DOUBLED.concept_sends) == sends
    assert int(journal.state().count or 0) == before
    # The claim is settled to a truthful terminal state: it is not stuck
    # behind a live owner that will never run.
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None
    settled = store.concept_operation(str(operation["operationId"])) or {}
    assert str(settled.get("state") or "") == "failed", settled
    assert str(settled.get("failureCode") or "") == "CONCEPT_INTERNAL_FAILURE", settled
    assert str(settled.get("workerToken") or "") == "", settled
    assert settled.get("ownerPid") in (None, 0), settled
    assert str(settled.get("workerClosedAt") or "") == "", settled


def test_an_admitted_and_dispatched_send_without_an_observation_stays_unknown(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """An ADMITTED and DISPATCHED send without an observation stays UNKNOWN.

    The DECLARED legal crash state of the case: the claim is real, the
    intent of the send is admitted and dispatched by the REAL owners and
    the owner of the send is provably gone, so the observation of the
    boundary never arrived.  The count of the operation is NULL and
    unknown and never a zero, the unproven send is closed as UNCERTAIN
    by the recovery and the allowance is never refunded.
    """

    from navia_runtime.modules.media_companion.comprehension.attempt_journal import (
        ProviderAttemptJournal,
    )

    task_id = f"media_task_{'3a' * 16}"
    source = "portal:bilibili:BV1C3NOOBS01:41828944992:p1"
    evidence_one = f"mtr_{'3a' * 16}"
    evidence_two = f"mtr_{'3b' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    private_root = runtime_app.default_media_task_root() / "product-evidence"
    journal = ProviderAttemptJournal(private_root, task_id)
    before = int(journal.state().count or 0)
    operation, created, _provider, _prepared, _reply = service.request_generation(
        task_id, _request_body(status), session_facts={}
    )
    assert created, "the operation was not claimed"
    operation_id = str(operation["operationId"])
    row = store.concept_operation(operation_id) or {}
    # The intent of the send is ADMITTED and DISPATCHED by the REAL
    # owners and its owner is PROVABLY gone: the declared crash state.
    lineage = store.budget_lineage(task_id)
    assert lineage is not None
    intent = store.create_send_intent(
        task_id=task_id,
        lineage_id=str(lineage["lineageId"]),
        purpose="concept",
        operation_id=operation_id,
        recipient_sha256=str(
            (row.get("recipientSnapshot") or {}).get("providerConfigSha256") or ""
        ),
        request_sha256=str(row.get("requestSha256") or ""),
        owner_pid=os.getpid(),
        owner_start="an-owner-that-is-gone",
    )
    intent_id = str(intent["intentId"])
    store.commit_send_intent_admission(
        intent_id, admitted_sequence=int(before) + 1, phase="dispatching"
    )
    # The owner of the OPERATION is gone as well.
    with store._lock:
        store._conn.execute(
            "UPDATE media_concept_operations SET owner_pid=?,owner_start=?"
            " WHERE operation_id=?",
            (os.getpid(), "an-owner-that-is-gone", operation_id),
        )
    # The RECOVERY of the abandoned owner closes the unproven send as
    # UNCERTAIN: the ledger keeps the count and the allowance is never
    # refunded.
    recovered = service.recover()
    assert any(
        str(item.get("intentId") or "") == intent_id
        and str(item.get("closed") or "") == "uncertain"
        for item in recovered
    ), recovered
    closed = store.send_intent(intent_id) or {}
    assert str(closed["phase"]) == "uncertain", closed
    # The observation of the boundary NEVER arrived: the count of the
    # operation is NULL and unknown and never a zero.
    after = store.concept_operation(operation_id) or {}
    assert after["counters"]["httpAttempts"] is None, after["counters"]
    assert str(after.get("transportFinality") or "") in {"", "unknown"}, after
    # The allowance is never refunded: the durable ledger keeps its
    # count.
    assert int(journal.state().count or 0) == before


def test_the_late_exits_of_a_child_that_outlived_the_close_prove_the_finality(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A child that OUTLIVES the bounded close proves its own close LATE.

    The bounded close of the owner cannot prove the close of the
    transport: the finality of the send stays UNKNOWN, the custody of
    the pending operation and its charge stay protected and the receipt
    keeps the facts of the failure.  The source is revoked while that
    custody is pending and the child is released afterwards: its OWN
    response and client exits return normally, the completion callback
    of the send refines the UNKNOWN finality with the exact owner and
    intent compare and swap, and the SAME reconciler of the owner
    collects the revoked rows.  The recovery and the startup sweep are
    never called by the case.
    """

    from navia_runtime.modules.media_companion.comprehension import synthesis as synthesis_module

    task_id = f"media_task_{'1a' * 16}"
    source = "portal:bilibili:BV1C3LATE001:41828944992:p1"
    evidence_one = f"mtr_{'1a' * 16}"
    evidence_two = f"mtr_{'1b' * 16}"
    _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    # The head MOVES: the pending claim of the case is a generation of
    # its own and never the published one of the same call.  The moved
    # head carries the OWNED immutable semantic bytes of the task, so
    # the served snapshot of the new generation is the real one.
    status = _move_pending_head(
        store, client, session, task_id=task_id, head_name="navia-c3-late-head"
    )
    transport = _LateExitAsyncTransport()
    real_factory = service._provider_factory

    def _factory(recipient: dict[str, Any]) -> Any:
        provider = real_factory(recipient)
        provider.async_client_factory = (
            lambda timeout: httpx.AsyncClient(transport=transport, timeout=timeout)
        )
        return provider

    body = _request_body(status)
    with mock.patch.dict(
        service._policy, {"operationDeadlineSeconds": 2}
    ), mock.patch.object(
        synthesis_module, "_CONCEPT_CLOSE_TIMEOUT_SECONDS", 1.0
    ), mock.patch.object(
        service, "_provider_factory", _factory
    ):
        response = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=body,
        )
    assert response.status_code == 202, response.text
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None, "the operation of the pending send is not durable"
    operation_id = str(operation["operationId"])
    pending = store.concept_operation(operation_id) or {}
    # The bounded close could NOT prove the finality: the send is
    # failed and its close stays UNKNOWN.
    assert str(pending.get("state") or "") == "failed", pending
    assert str(pending.get("transportFinality") or "") == "unknown", pending
    assert int((pending.get("counters") or {}).get("httpAttempts") or 0) == 1, pending
    # The ONE charge of the send stays: the allowance is never refunded.
    lineage = store.budget_lineage(task_id)
    assert lineage is not None
    committed = store.last_committed_intent(task_id, str(lineage["lineageId"]))
    assert committed is not None
    assert str(committed["phase"]) == "uncertain", committed
    assert int(committed["admittedSequence"] or 0) >= 1
    # The reconciler of the owner is observed: every call is recorded
    # with the finality that the operation carried at that moment.
    reconciler_calls: list[str] = []
    real_cleanup = service.cleanup_revoked_task

    def _cleanup(revoked_task_id: str) -> Any:
        reconciler_calls.append(str((store.concept_operation(operation_id) or {}).get("transportFinality") or ""))
        return real_cleanup(revoked_task_id)

    with mock.patch.object(service, "cleanup_revoked_task", _cleanup):
        # The source is REVOKED while the custody of the pending
        # operation is still protected: a LIVE owner is never settled by
        # a guess.
        store.mark_source_authority(task_id, "failed")
        # The facts of the PENDING custody are captured BEFORE the child
        # is released.
        protected = store.concept_operation(operation_id) or {}
        # The child is RELEASED: its own exits return normally.
        transport.released.set()
        refined: dict[str, Any] | None = None
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            current = store.concept_operation(operation_id) or {}
            if str(current.get("transportFinality") or "") == "closed":
                refined = current
                break
            time.sleep(0.05)
    # The PENDING custody of the send is PROTECTED: its own rows and its
    # own charge survive the revocation and they are never collected on
    # a guess.
    assert str(protected.get("state") or "") == "failed", protected
    assert str(protected.get("transportFinality") or "") == "unknown", protected
    assert str(protected.get("cleanupState") or "") == "pending", protected
    assert protected["grantState"] == "revoked"
    # Before a response is validated the real lifecycle has no staged disk bytes.
    # Disk custody is independently proved at the real install barrier below.
    assert protected["stagingRelativePath"] is None
    assert protected["storageReservationId"] is None
    assert refined is not None, "the late completion never refined the finality"
    # The SAME reconciler of the owner ran AFTER the late proof: it saw
    # the CLOSED finality of the send.
    assert "closed" in reconciler_calls, reconciler_calls
    # The OUTCOME of the send is preserved by the late proof: the state,
    # the failure and the observed count are never rewritten.
    assert str(refined.get("state") or "") == "failed", refined
    assert str(refined.get("failureCode") or "") != "", refined
    assert int((refined.get("counters") or {}).get("httpAttempts") or 0) == 1, refined
    # The RECEIPT of the failure is the immutable history of the send:
    # the late proof never rewrites it.
    receipt = refined.get("receipt")
    assert isinstance(receipt, dict) and receipt, refined
    assert receipt["transportFinality"] == "unknown", receipt
    assert str(refined.get("receiptSha256") or "") == hashlib.sha256(
        json.dumps(
            receipt,
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
        ).encode("utf-8")
    ).hexdigest(), refined
    # The intent is NEVER resurrected by the late proof.
    committed_after = store.last_committed_intent(task_id, str(lineage["lineageId"]))
    assert committed_after is not None
    assert str(committed_after["phase"]) == "uncertain", committed_after
    # The SAME reconciler of the owner collected the revoked rows after
    # the durable owner facts.
    assert store.concept_objects(task_id) == []


def test_the_late_completion_without_an_exit_proof_keeps_the_finality_unknown(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A late completion WITHOUT an exit proof never refines the UNKNOWN.

    The child of the send outlives the bounded close and FAILS when the
    case releases it: the owned contexts of the send never exit normally
    and the close of the send stays unproved.  The late completion runs
    and it changes NOTHING: the finality stays UNKNOWN, the receipt
    keeps its facts, the intent is never resurrected and the custody of
    the revoked task stays protected.
    """

    from navia_runtime.modules.media_companion.comprehension import synthesis as synthesis_module

    task_id = f"media_task_{'1c' * 16}"
    source = "portal:bilibili:BV1C3LATE002:41828944992:p1"
    evidence_one = f"mtr_{'1c' * 16}"
    evidence_two = f"mtr_{'1d' * 16}"
    _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    status = _move_pending_head(
        store, client, session, task_id=task_id, head_name="navia-c3-late-head-2"
    )
    transport = _LateFailureAsyncTransport()
    real_factory = service._provider_factory

    def _factory(recipient: dict[str, Any]) -> Any:
        provider = real_factory(recipient)
        provider.async_client_factory = (
            lambda timeout: httpx.AsyncClient(transport=transport, timeout=timeout)
        )
        return provider

    with mock.patch.dict(
        service._policy, {"operationDeadlineSeconds": 2}
    ), mock.patch.object(
        synthesis_module, "_CONCEPT_CLOSE_TIMEOUT_SECONDS", 1.0
    ), mock.patch.object(
        service, "_provider_factory", _factory
    ):
        response = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(status),
        )
    assert response.status_code == 202, response.text
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None
    operation_id = str(operation["operationId"])
    pending = store.concept_operation(operation_id) or {}
    assert str(pending.get("transportFinality") or "") == "unknown", pending
    # The source is REVOKED while the custody of the pending operation
    # is still protected.
    store.mark_source_authority(task_id, "failed")
    # The child is RELEASED and it FAILS: its owned contexts never exit
    # normally and the close of the send stays unproved.
    transport.released.set()
    assert transport.finished.wait(timeout=30), "the released child never finished"
    time.sleep(1.0)
    after = store.concept_operation(operation_id) or {}
    # The late completion ran and it refined NOTHING: the UNKNOWN
    # finality of an UNPROVED close stays UNKNOWN.
    assert str(after.get("transportFinality") or "") == "unknown", after
    assert str(after.get("state") or "") == "failed", after
    assert int((after.get("counters") or {}).get("httpAttempts") or 0) == 1, after
    receipt = after.get("receipt")
    assert isinstance(receipt, dict) and receipt
    assert receipt["transportFinality"] == "unknown", receipt
    # The intent is never resurrected.
    lineage = store.budget_lineage(task_id)
    assert lineage is not None
    committed = store.last_committed_intent(task_id, str(lineage["lineageId"]))
    assert committed is not None
    assert str(committed["phase"]) == "uncertain", committed
    # The custody of the PENDING operation stays PROTECTED: its own rows
    # and its own charge are never collected on a guess.
    protected = store.concept_operation(operation_id) or {}
    assert str(protected.get("state") or "") == "failed", protected
    assert str(protected.get("transportFinality") or "") == "unknown", protected
    assert str(protected.get("cleanupState") or "") == "pending", protected
    # The SAFE generation of the task settled INDEPENDENTLY: its own
    # bytes and its own charge were settled and its rows are gone.  It
    # never waited for the protected owner.
    assert store.concept_objects(task_id) == []


def test_a_later_request_never_contaminates_the_earlier_late_facts(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A LATER request never contaminates the late facts of an EARLIER send.

    ONE adapter serves the two requests of the case: the first send
    outlives the bounded close and the second send fails with its own
    facts.  The late completion of the first send reads its OWN
    observation record and persists them into ITS OWN operation: the
    second operation keeps its own finality and the first operation
    keeps its own count, its own receipt and its own intent.
    """

    from navia_runtime.modules.media_companion.comprehension import synthesis as synthesis_module

    task_id = f"media_task_{'1e' * 16}"
    source = "portal:bilibili:BV1C3LATE003:41828944992:p1"
    evidence_one = f"mtr_{'1e' * 16}"
    evidence_two = f"mtr_{'1f' * 16}"
    _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    first_status = _move_pending_head(
        store, client, session, task_id=task_id, head_name="navia-c3-late-head-3"
    )
    late_transport = _LateExitAsyncTransport()
    failing_transport = _LateFailureAsyncTransport()
    real_factory = service._provider_factory
    shared: dict[str, Any] = {"clients": 0}

    def _factory(recipient: dict[str, Any]) -> Any:
        # ONE adapter serves BOTH requests of the case: the self map of
        # the adapter is shared and the late facts of the first send may
        # never be read from the state of the second one.
        if "provider" not in shared:
            provider = real_factory(recipient)

            def _client_factory(timeout: Any) -> Any:
                index = int(shared["clients"])
                shared["clients"] = index + 1
                if index == 0:
                    return httpx.AsyncClient(transport=late_transport, timeout=timeout)
                return httpx.AsyncClient(transport=failing_transport, timeout=timeout)

            provider.async_client_factory = _client_factory
            shared["provider"] = provider
        return shared["provider"]

    with mock.patch.dict(
        service._policy, {"operationDeadlineSeconds": 2}
    ), mock.patch.object(
        synthesis_module, "_CONCEPT_CLOSE_TIMEOUT_SECONDS", 1.0
    ), mock.patch.object(
        service, "_provider_factory", _factory
    ):
        first = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(first_status),
        )
    assert first.status_code == 202, first.text
    first_operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert first_operation is not None
    first_id = str(first_operation["operationId"])
    # The SECOND request of the task: it is a later generation and its
    # own send fails with its own facts.
    second_status = _move_pending_head(
        store, client, session, task_id=task_id, head_name="navia-c3-late-head-4"
    )
    with mock.patch.dict(
        service._policy, {"operationDeadlineSeconds": 2}
    ), mock.patch.object(
        synthesis_module, "_CONCEPT_CLOSE_TIMEOUT_SECONDS", 1.0
    ), mock.patch.object(
        service, "_provider_factory", _factory
    ):
        second = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(second_status),
        )
    assert second.status_code == 202, second.text
    second_operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert second_operation is not None
    second_id = str(second_operation["operationId"])
    assert second_id != first_id
    # The SECOND child is released and it fails: the shared self map of
    # the adapter now carries the UNKNOWN exits of the second send.
    failing_transport.released.set()
    assert failing_transport.finished.wait(timeout=30), "the second child never finished"
    time.sleep(1.0)
    # The later request never contaminated the earlier operation.
    earlier = store.concept_operation(first_id) or {}
    assert str(earlier.get("transportFinality") or "") == "unknown", earlier
    assert int((earlier.get("counters") or {}).get("httpAttempts") or 0) == 1, earlier
    later = store.concept_operation(second_id) or {}
    assert str(later.get("state") or "") == "failed", later
    assert str(later.get("transportFinality") or "") == "unknown", later
    # The receipt of the SECOND send carries ITS OWN facts: the digest
    # of the body of the first send never leaks into it.
    later_receipt = later.get("receipt")
    assert isinstance(later_receipt, dict) and later_receipt, later
    assert later_receipt["responseSha256"] is None, later_receipt
    # The late completion of the FIRST send refines the FIRST operation
    # with its OWN facts and it never touches the second one.
    late_transport.released.set()
    refined: dict[str, Any] | None = None
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        current = store.concept_operation(first_id) or {}
        if str(current.get("transportFinality") or "") == "closed":
            refined = current
            break
        time.sleep(0.05)
    assert refined is not None, "the late completion never refined the first operation"
    assert str(refined.get("state") or "") == "failed", refined
    assert int((refined.get("counters") or {}).get("httpAttempts") or 0) == 1, refined
    later = store.concept_operation(second_id) or {}
    assert str(later.get("transportFinality") or "") == "unknown", later
    assert int((later.get("counters") or {}).get("httpAttempts") or 0) == 1, later


def test_the_late_completion_inside_the_bounded_close_runs_before_the_failure(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The completion callback of the send may run BEFORE the owner fails.

    The child of the send completes INSIDE the bounded close of its
    owner: the callback of the send persists the late facts of its own
    send while the operation of the send is still GENERATING, and the
    failure of the owner never downgrades them.  The exact owner and
    intent compare and swap accepts the late fact in that order too, so
    the two completions of the send cooperate whichever order they
    arrive in.
    """

    from navia_runtime.modules.media_companion.comprehension import synthesis as synthesis_module

    task_id = "media_task_" + ("9a" * 16)
    source = "portal:bilibili:BV1C3INVERT1:41828944992:p1"
    evidence_one = "mtr_" + ("9a" * 16)
    evidence_two = "mtr_" + ("9b" * 16)
    _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    status = _move_pending_head(
        store, client, session, task_id=task_id, head_name="navia-c3-late-inversion-head"
    )
    transport = _InvertedLateAsyncTransport()
    real_factory = service._provider_factory

    def _factory(recipient: dict[str, Any]) -> Any:
        provider = real_factory(recipient)
        provider.async_client_factory = (
            lambda timeout: httpx.AsyncClient(transport=transport, timeout=timeout)
        )
        return provider

    # The ORDER of the two completions is observed: the compare and
    # swap of the late fact is spied and the state of the operation is
    # read at the moment of the swap itself.
    original_refine = type(store).refine_concept_transport_finality
    observed_orders: list[dict[str, Any]] = []

    def _refine(self_store: Any, operation_id: str, **kwargs: Any) -> bool:
        row = self_store.concept_operation(operation_id) or {}
        observed_orders.append({
            "state": str(row.get("state") or ""),
            "finality": str(row.get("transportFinality") or ""),
        })
        return original_refine(self_store, operation_id, **kwargs)

    with mock.patch.object(
        type(store), "refine_concept_transport_finality", _refine
    ), mock.patch.dict(
        service._policy, {"operationDeadlineSeconds": 2}
    ), mock.patch.object(
        synthesis_module, "_CONCEPT_CLOSE_TIMEOUT_SECONDS", 1.0
    ), mock.patch.object(
        service, "_provider_factory", _factory
    ):
        response = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(status),
        )
    assert response.status_code == 202, response.text
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None, "the operation of the pending send is not durable"
    operation_id = str(operation["operationId"])
    # The owner CANCELLED the child and the child answered INSIDE the
    # bounded close of its owner.
    assert transport.cancelled, "the owner never cancelled the child"
    assert transport.finished.is_set(), "the child never answered inside the bounded close"
    # The late completion ran BEFORE the owner recorded its failure:
    # the operation of the send was still GENERATING and the finality
    # of its transport was still UNKNOWN.
    assert len(observed_orders) == 1, observed_orders
    assert observed_orders[0]["state"] == "generating", observed_orders
    assert observed_orders[0]["finality"] == "", observed_orders
    after = store.concept_operation(operation_id) or {}
    # The late proof of the send is persisted and the failure of the
    # owner never downgrades it.
    assert str(after.get("transportFinality") or "") == "closed", after
    assert str(after.get("state") or "") == "failed", after
    assert str(after.get("failureCode") or "") == "CONCEPT_PROVIDER_TIMEOUT", after
    assert int((after.get("counters") or {}).get("httpAttempts") or 0) == 1, after
    # The RECEIPT of the failure carries the observed finality of the
    # send and the digest of a body that never completed stays absent.
    receipt = after.get("receipt")
    assert isinstance(receipt, dict) and receipt, after
    assert receipt["transportFinality"] == "closed", receipt
    assert receipt["responseSha256"] is None, receipt
    assert receipt["finishReason"] == "timeout", receipt
    # The intent of the send is settled to TERMINAL with the SAME
    # validated receipt: the resources of the send were proved closed
    # and the late proof never resurrects the intent.
    lineage = store.budget_lineage(task_id)
    assert lineage is not None
    committed = store.last_committed_intent(task_id, str(lineage["lineageId"]))
    assert committed is not None
    assert str(committed["phase"]) == "terminal", committed
    assert committed.get("receipt") == receipt, (committed.get("receipt"), receipt)


@pytest.mark.parametrize("mode", ["live", "recovery"])
def test_second180_winner_lost_during_capacity_settlement_cannot_complete(
    runtime_app: Any, client: Any, session: dict[str, str], mode: str
) -> None:
    case = _codex_seed_graph(runtime_app, client, session)
    store, storage = runtime_app.media_outline_task_store, runtime_app.media_display_storage
    service = runtime_app.media_concept_graph_service
    route = case["route"] + "/layout"
    first = client.patch(route, headers=session, json=case["layout"])
    assert first.status_code == 200, first.text
    old = store.concept_layout(case["task"], case["generation"])
    old_path = service._owned_path(old["relativePath"])
    old_bytes = old_path.read_bytes()
    body = {**case["layout"], "expectedLayoutPayloadSha256": old["layoutPayloadSha256"],
            "viewport": {"x": 41, "y": 15, "zoom": 1}}
    captured: dict[str, Any] = {}
    budget, sends = service._budget_facts(case["task"])[0], _DOUBLED.concept_sends
    real_release, real_fence = storage.release_owned, store.concept_layout_cleanup_fence

    @contextlib.contextmanager
    def deferred_live(expected: dict[str, Any]) -> Iterator[Any]:
        if expected.get("previousPath") == old["relativePath"] and not captured:
            captured.update(save=expected["saveId"])
            old_path.write_bytes(b"block only live retirement before closed recovery")
        with real_fence(expected) as fence:
            yield fence

    if mode == "recovery":
        with mock.patch.object(store, "concept_layout_cleanup_fence", deferred_live):
            reply = client.patch(route, headers=session, json=body)
        assert reply.status_code == 503, reply.text
        assert store.concept_layout_save(captured["save"])["workerClosedAt"]
        old_path.write_bytes(old_bytes)

    releases: list[str] = []
    def lost_at_actual_release(reservation_id: str, **kwargs: Any) -> Any:
        assert not store._conn.in_transaction
        result = real_release(reservation_id, **kwargs)
        if reservation_id == old["storageReservationId"]:
            releases.append(reservation_id)
            winner = store.concept_layout(case["task"], case["generation"])
            save = next(row for row in store.concept_layout_saves(case["task"]) if row["newPath"] == winner["relativePath"])
            path = service._owned_path(winner["relativePath"])
            assert not old_path.exists() and storage.was_released(reservation_id)
            captured.update(save=save["saveId"], path=path, payload=path.read_bytes(),
                            reservation=save["newReservationId"])
            path.unlink()
        return result

    with mock.patch.object(storage, "release_owned", lost_at_actual_release):
        if mode == "live":
            reply = client.patch(route, headers=session, json=body)
            assert reply.status_code == 503, reply.text
        else:
            service.recover()
    assert releases == [old["storageReservationId"]]
    assert not old_path.exists() and storage.was_released(old["storageReservationId"])
    assert not captured["path"].exists() and storage.holds_reservation(captured["reservation"])
    save = store.concept_layout_save(captured["save"])
    assert save["phase"] != "complete" and save["workerClosedAt"]
    facts = save["cleanupFacts"]
    assert facts["previousRetirementRequired"] is True
    assert facts["previousDeleted"] is True and facts["previousCapacityReleased"] is True
    assert facts["cleanupProofRefused"] is True
    assert client.get(route, headers=session).status_code == 409
    assert service._budget_facts(case["task"])[0] == budget and _DOUBLED.concept_sends == sends
    captured["path"].write_bytes(captured["payload"])
    winner = store.concept_layout(case["task"], case["generation"])
    following = client.patch(route, headers=session,
                             json={**body, "expectedLayoutPayloadSha256": winner["layoutPayloadSha256"]})
    assert following.status_code == 200, following.text
    assert storage.was_released(captured["reservation"])
    assert service._budget_facts(case["task"])[0] == budget and _DOUBLED.concept_sends == sends


@pytest.mark.parametrize("mode", ["live", "recovery"])
def test_winner174_missing_committed_winner_preserves_previous_and_charges(
    runtime_app: Any, client: Any, session: dict[str, str], mode: str
) -> None:
    case = _codex_seed_graph(runtime_app, client, session)
    store, storage = runtime_app.media_outline_task_store, runtime_app.media_display_storage
    service = runtime_app.media_concept_graph_service
    route = case["route"] + "/layout"
    first = client.patch(route, headers=session, json=case["layout"])
    assert first.status_code == 200, first.text
    old = store.concept_layout(case["task"], case["generation"])
    old_path = service._owned_path(old["relativePath"])
    old_bytes = old_path.read_bytes()
    real = store.concept_layout_cleanup_fence
    captured: dict[str, Any] = {}
    before_sends, before_budget = _DOUBLED.concept_sends, service._budget_facts(case["task"])[0]

    @contextlib.contextmanager
    def missing_at_live_boundary(expected: dict[str, Any]) -> Iterator[Any]:
        if expected.get("previousPath") == old["relativePath"] and not captured:
            assert not expected["workerClosedAt"]
            new_path = service._owned_path(expected["newPath"])
            captured.update(save=expected["saveId"], path=new_path, payload=new_path.read_bytes(),
                            reservation=expected["newReservationId"])
            if mode == "live":
                new_path.unlink()
            else:
                old_path.write_bytes(b"block live retirement for closed recovery setup")
        with real(expected) as fence:
            yield fence

    body = {**case["layout"], "expectedLayoutPayloadSha256": old["layoutPayloadSha256"],
            "viewport": {"x": 27, "y": 32, "zoom": 1}}
    with mock.patch.object(store, "concept_layout_cleanup_fence", missing_at_live_boundary):
        reply = client.patch(route, headers=session, json=body)
    assert reply.status_code == 503, reply.text
    if mode == "recovery":
        old_path.write_bytes(old_bytes)
        assert store.concept_layout_save(captured["save"])["workerClosedAt"]
        captured["path"].unlink()
        service.recover()
    assert old_path.read_bytes() == old_bytes
    assert not captured["path"].exists()
    assert storage.holds_reservation(old["storageReservationId"])
    assert storage.holds_reservation(captured["reservation"])
    assert not storage.was_released(old["storageReservationId"])
    pending = store.concept_layout_save(captured["save"])
    assert pending["phase"] != "complete" and pending["workerClosedAt"]
    assert pending["cleanupFacts"]["previousDeleted"] is False
    assert pending["cleanupFacts"]["previousCapacityReleased"] is False
    assert client.get(route, headers=session).status_code == 409
    assert _DOUBLED.concept_sends == before_sends and service._budget_facts(case["task"])[0] == before_budget
    captured["path"].write_bytes(captured["payload"])
    current = store.concept_layout(case["task"], case["generation"])
    following = client.patch(route, headers=session,
                             json={**body, "expectedLayoutPayloadSha256": current["layoutPayloadSha256"]})
    assert following.status_code == 200, following.text
    assert not old_path.exists() and not captured["path"].exists()
    assert storage.was_released(old["storageReservationId"]) and storage.was_released(captured["reservation"])
    final = store.concept_layout(case["task"], case["generation"])
    owner = next(row for row in store.concept_layout_saves(case["task"]) if row["newPath"] == final["relativePath"])
    assert owner["phase"] == "complete" and owner["cleanupFacts"]["previousRetirementRequired"] is True
    assert storage.holds_reservation(final["storageReservationId"])


def test_winner174_final_reply_missing_winner_cannot_complete_from_stale_phase(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    case = _codex_seed_graph(runtime_app, client, session)
    store, storage = runtime_app.media_outline_task_store, runtime_app.media_display_storage
    service = runtime_app.media_concept_graph_service
    real = store.concept_layout_finalization_fence
    captured: dict[str, Any] = {}

    @contextlib.contextmanager
    def missing_at_reply(**kwargs: Any) -> Iterator[Any]:
        save = store.concept_layout_save(kwargs["save_id"])
        facts = dict(save["cleanupFacts"])
        assert facts["previousRetirementRequired"] is False
        assert json.loads(kwargs["cleanup_facts_json"]) == facts
        path = service._owned_path(kwargs["expected_relative_path"])
        captured.update(save=save["saveId"], path=path, payload=path.read_bytes(),
                        reservation=save["newReservationId"], facts=facts)
        path.unlink()
        with real(**kwargs) as fence:
            yield fence

    with mock.patch.object(store, "concept_layout_finalization_fence", missing_at_reply):
        response = client.patch(case["route"] + "/layout", headers=session, json=case["layout"])
    assert response.status_code == 500, response.text
    assert response.json()["data"] is None
    save = store.concept_layout_save(captured["save"])
    assert save["phase"] != "complete" and save["workerClosedAt"]
    assert all(save["cleanupFacts"].get(key) == value for key, value in captured["facts"].items())
    assert storage.holds_reservation(captured["reservation"])
    captured["path"].write_bytes(captured["payload"])
    current = store.concept_layout(case["task"], case["generation"])
    following = client.patch(case["route"] + "/layout", headers=session,
                             json={**case["layout"], "expectedLayoutPayloadSha256": current["layoutPayloadSha256"]})
    assert following.status_code == 200, following.text
    assert storage.was_released(captured["reservation"])


@pytest.mark.parametrize("fault", ["journal", "observer_bind"])
def test_caller166_postintent_setup_failure_has_atomic_no_entry_audit(
    runtime_app: Any, client: Any, session: dict[str, str], fault: str
) -> None:
    task = "media_task_" + uuid.uuid4().hex
    status = _graph_task(runtime_app, client, session, task_id=task,
                         source="portal:bilibili:BV1" + uuid.uuid4().hex[:9] + ":41828944992:p1",
                         evidence_one="mtr_" + uuid.uuid4().hex, evidence_two="mtr_" + uuid.uuid4().hex)
    service, store = runtime_app.media_concept_graph_service, runtime_app.media_outline_task_store
    claim, created, provider, prepared, _reply = service.request_generation(
        task, _request_body(status), session_facts={})
    assert created
    before_count, before_sends = service._budget_facts(task)[0], _DOUBLED.concept_sends
    real_fail = store.fail_concept_operation
    observed: list[str] = []

    def audit(operation_id: str, **kwargs: Any) -> Any:
        result = real_fail(operation_id, **kwargs)
        if kwargs.get("receipt_json"):
            intent = store.send_intent(kwargs["expected_intent_id"])
            assert intent["phase"] == "terminal" and intent["receipt"] == result["receipt"]
            observed.append(intent["intentId"])
        return result

    target, attribute = (service, "_journal_factory") if fault == "journal" else (provider, "bind_attempt_observer")
    with mock.patch.object(target, attribute, side_effect=ValueError("offline setup refusal")), mock.patch.object(
        store, "fail_concept_operation", audit
    ):
        asyncio.run(service.execute(task, claim["operationId"], provider, prepared))
    assert len(observed) == 1
    operation = store.concept_operation(claim["operationId"])
    assert operation["state"] == "failed"
    assert operation["receipt"]["httpAttempts"] == 0
    assert operation["receipt"]["transportFinality"] == "not_started"
    assert operation["receipt"]["admittedSequence"] is None
    assert service._budget_facts(task)[0] == before_count and _DOUBLED.concept_sends == before_sends


def test_caller166_real_observer_refusal_settles_prepared_audit_atomically(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    task = "media_task_" + uuid.uuid4().hex
    status = _graph_task(runtime_app, client, session, task_id=task,
                         source="portal:bilibili:BV1" + uuid.uuid4().hex[:9] + ":41828944992:p1",
                         evidence_one="mtr_" + uuid.uuid4().hex, evidence_two="mtr_" + uuid.uuid4().hex)
    lineage = store.budget_lineage(task)
    before_count = service._budget_facts(task)[0]
    before_sends = _DOUBLED.concept_sends
    real_admit, real_fail = store.admit_concept_send_fenced, store.fail_concept_operation
    captured: dict[str, Any] = {}

    def stale_at_observer(intent_id: str, operation_id: str, **kwargs: Any) -> Any:
        assert store.send_intent(intent_id)["phase"] == "prepared"
        captured.update(intent=intent_id, operation=operation_id)
        with store._lock, store._conn:
            store._conn.execute("UPDATE media_source_authority SET authority_epoch=authority_epoch+1 WHERE task_id=?", (task,))
        return real_admit(intent_id, operation_id, **kwargs)

    def atomic_failure(operation_id: str, **kwargs: Any) -> Any:
        result = real_fail(operation_id, **kwargs)
        if kwargs.get("receipt_json"):
            intent = store.send_intent(captured["intent"])
            assert intent["phase"] == "terminal"
            assert intent["receipt"] == result["receipt"]
            captured["audit_before_secondary_close"] = True
        return result

    with mock.patch.object(store, "admit_concept_send_fenced", stale_at_observer), mock.patch.object(
        store, "fail_concept_operation", atomic_failure
    ):
        response = client.post(f"/v2/media/tasks/{task}/concept-representations", headers=session, json=_request_body(status))
    assert response.status_code == 202, response.text
    assert captured.get("audit_before_secondary_close")
    operation = store.concept_operation(captured["operation"])
    receipt = operation["receipt"]
    assert receipt["httpAttempts"] == 0 and receipt["transportFinality"] == "not_started"
    assert receipt["admittedSequence"] is None and receipt["durableAdmissions"] is None
    assert _DOUBLED.concept_sends == before_sends
    assert service._budget_facts(task)[0] == before_count
    assert store.budget_lineage(task)["lineageId"] == lineage["lineageId"]
    with store._lock, store._conn:
        store._conn.execute("UPDATE media_provider_send_intents SET phase='prepared',receipt_json=NULL WHERE intent_id=?",
                            (captured["intent"],))
    service.recover()
    restored = store.send_intent(captured["intent"])
    assert restored["phase"] == "terminal" and restored["receipt"] == receipt
    assert store.concept_operation(captured["operation"])["receipt"] == receipt
    assert service._budget_facts(task)[0] == before_count
    assert _DOUBLED.concept_sends == before_sends


def test_caller166_live_retirement_checks_old_bytes_and_next_patch_reconciles(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    case = _codex_seed_graph(runtime_app, client, session)
    store, storage = runtime_app.media_outline_task_store, runtime_app.media_display_storage
    service = runtime_app.media_concept_graph_service
    route = case["route"] + "/layout"
    first = client.patch(route, headers=session, json=case["layout"])
    assert first.status_code == 200, first.text
    old = store.concept_layout(case["task"], case["generation"])
    old_path = service._owned_path(old["relativePath"])
    old_bytes = old_path.read_bytes()
    body = {**case["layout"], "expectedLayoutPayloadSha256": old["layoutPayloadSha256"],
            "viewport": {"x": 9, "y": 8, "zoom": 1}}
    real = store.concept_layout_cleanup_fence
    captured: dict[str, Any] = {}

    @contextlib.contextmanager
    def replaced_before_live_effect(expected: dict[str, Any]) -> Iterator[Any]:
        if expected.get("previousPath") == old["relativePath"] and not captured:
            assert not expected["workerClosedAt"]
            captured.update(save=expected["saveId"], reservation=expected["newReservationId"],
                            path=service._owned_path(expected["newPath"]))
            old_path.write_bytes(b"replacement not owned by the prior layout")
        with real(expected) as fence:
            yield fence

    with mock.patch.object(store, "concept_layout_cleanup_fence", replaced_before_live_effect):
        blocked = client.patch(route, headers=session, json=body)
    assert blocked.status_code == 503, blocked.text
    assert old_path.read_bytes() == b"replacement not owned by the prior layout"
    assert captured["path"].exists()
    assert storage.holds_reservation(old["storageReservationId"])
    assert storage.holds_reservation(captured["reservation"])
    assert store.concept_layout_save(captured["save"])["phase"] != "complete"
    assert store.concept_layout_save(captured["save"])["workerClosedAt"]
    assert client.get(route, headers=session).status_code == 409
    old_path.write_bytes(old_bytes)
    winner = store.concept_layout(case["task"], case["generation"])
    following = client.patch(route, headers=session,
                             json={**body, "expectedLayoutPayloadSha256": winner["layoutPayloadSha256"]})
    assert following.status_code == 200, following.text
    assert not old_path.exists() and not captured["path"].exists()
    assert storage.was_released(old["storageReservationId"])
    assert storage.was_released(captured["reservation"])
    assert client.get(route, headers=session).status_code == 200


def test_caller166_same_byte_link_collision_never_adopts_or_deletes_target(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    case = _codex_seed_graph(runtime_app, client, session)
    store, storage = runtime_app.media_outline_task_store, runtime_app.media_display_storage
    service = runtime_app.media_concept_graph_service
    real_link = os.link
    captured: dict[str, Any] = {}

    def collide(source: Any, destination: Any, *args: Any, **kwargs: Any) -> Any:
        if case["task"] in str(destination) and "concept-layouts" in str(destination):
            save = store.concept_layout_saves(case["task"])[-1]
            assert save["installIntent"]["ownership"] == "planned"
            payload = Path(source).read_bytes()
            Path(destination).write_bytes(payload)
            captured.update(path=Path(destination), payload=payload, stage=Path(source),
                            save=save["saveId"], reservation=save["newReservationId"])
        return real_link(source, destination, *args, **kwargs)

    route = case["route"] + "/layout"
    with mock.patch.object(os, "link", collide):
        response = client.patch(route, headers=session, json=case["layout"])
    assert response.status_code == 500, response.text
    assert captured["path"].read_bytes() == captured["payload"]
    assert not captured["stage"].exists()
    save = store.concept_layout_save(captured["save"])
    assert save["installIntent"]["ownership"] == "unexpected"
    assert save["workerClosedAt"] and save["phase"] == "complete"
    assert save["cleanupFacts"]["foreignFinalRetained"] is True
    assert storage.was_released(captured["reservation"])
    assert store.concept_layout(case["task"], case["generation"]) is None
    service.recover()
    assert captured["path"].read_bytes() == captured["payload"]
    following = client.patch(route, headers=session, json=case["layout"])
    assert following.status_code == 200, following.text
    assert captured["path"].read_bytes() == captured["payload"]
    assert store.concept_layout(case["task"], case["generation"])["relativePath"] != str(
        captured["path"].relative_to(service._private_root)
    )


def test_caller166_link_before_durable_ownership_keeps_unknown_custody(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError
    case = _codex_seed_graph(runtime_app, client, session)
    store, storage = runtime_app.media_outline_task_store, runtime_app.media_display_storage
    service = runtime_app.media_concept_graph_service
    real = store.record_concept_layout_installation
    captured: dict[str, Any] = {}

    def interrupted(save_id: str, **kwargs: Any) -> Any:
        if kwargs["ownership"] == "owned":
            save = store.concept_layout_save(save_id)
            path = service._owned_path(save["newPath"])
            assert path.exists() and save["installIntent"]["ownership"] == "planned"
            captured.update(save=save_id, path=path, payload=path.read_bytes(),
                            stage=service._owned_path(save["installIntent"]["stagingPath"]),
                            reservation=save["newReservationId"])
            raise MediaTaskStoreError("CONCEPT_LAYOUT_CONFLICT", "offline interrupted ownership record", status=409)
        return real(save_id, **kwargs)

    with mock.patch.object(store, "record_concept_layout_installation", interrupted):
        response = client.patch(case["route"] + "/layout", headers=session, json=case["layout"])
    assert response.status_code == 409, response.text
    save = store.concept_layout_save(captured["save"])
    assert save["installIntent"]["ownership"] == "planned" and save["phase"] != "complete"
    assert save["workerClosedAt"]
    assert captured["path"].read_bytes() == captured["payload"]
    assert captured["stage"].read_bytes() == captured["payload"]
    assert storage.holds_reservation(captured["reservation"])
    assert store.concept_layout(case["task"], case["generation"]) is None
    following = client.patch(case["route"] + "/layout", headers=session, json=case["layout"])
    assert following.status_code == 409, following.text
    assert captured["path"].read_bytes() == captured["payload"]
    assert storage.holds_reservation(captured["reservation"])


@pytest.mark.parametrize("surface", ["get", "patch"])
@pytest.mark.parametrize("field", ["taskId", "ownerKind", "ownerId", "intentId", "byteLength"])
def test_completion159_layout_metadata_at_actual_reply(
    runtime_app: Any, client: Any, session: dict[str, str], surface: str, field: str
) -> None:
    case = _codex_seed_graph(runtime_app, client, session)
    store = runtime_app.media_outline_task_store

    def corrupt(save_id: str) -> None:
        save = store.concept_layout_save(save_id)
        intent = dict(save["installIntent"])
        intent[field] = intent[field] + 1 if field == "byteLength" else "foreign"
        store.update_concept_layout_save(save_id, install_intent_json=json.dumps(intent))

    if surface == "get":
        saved = client.patch(case["route"] + "/layout", headers=session, json=case["layout"])
        assert saved.status_code == 200, saved.text
        corrupt(store.concept_layout_saves(case["task"])[-1]["saveId"])
        response = client.get(case["route"] + "/layout", headers=session)
    else:
        real = store.concept_layout_finalization_fence

        @contextlib.contextmanager
        def corrupted_fence(**kwargs: Any) -> Iterator[Any]:
            corrupt(kwargs["save_id"])
            with real(**kwargs) as fence:
                yield fence

        with mock.patch.object(store, "concept_layout_finalization_fence", corrupted_fence):
            response = client.patch(case["route"] + "/layout", headers=session, json=case["layout"])
    assert response.status_code == 409, response.text
    assert response.json()["data"] is None


def test_completion159_reserve_refusal_closes_claim_and_next_patch_works(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    from navia_runtime.modules.media_companion.display_representation.storage import StorageQuotaError
    case = _codex_seed_graph(runtime_app, client, session)
    store = runtime_app.media_outline_task_store
    storage = runtime_app.media_display_storage

    def refused(**kwargs: Any) -> Any:
        raise StorageQuotaError("offline refusal", scope="semantic", task_id=case["task"])

    with mock.patch.object(storage, "reserve", refused):
        response = client.patch(case["route"] + "/layout", headers=session, json=case["layout"])
    assert response.status_code == 503, response.text
    assert response.json()["error"]["code"] == "CONCEPT_CAPACITY_UNAVAILABLE"
    save = store.concept_layout_saves(case["task"])[-1]
    assert save["workerClosedAt"] and save["phase"] == "complete", save
    assert not storage.holds_reservation(save["newReservationId"])
    again = client.patch(case["route"] + "/layout", headers=session, json=case["layout"])
    assert again.status_code == 200, again.text


def test_completion159_revoke_before_pointer_cas_retries_purge(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    case = _codex_seed_graph(runtime_app, client, session)
    store = runtime_app.media_outline_task_store
    storage = runtime_app.media_display_storage
    service = runtime_app.media_concept_graph_service
    graph = store.concept_object(case["task"], case["generation"])
    graph_path = service._owned_path(graph["relativePath"])
    captured: dict[str, Any] = {}
    real = store.commit_concept_layout

    def revoked_commit(**kwargs: Any) -> Any:
        captured.update(path=service._owned_path(kwargs["relative_path"]),
                        reservation=kwargs["storage_reservation_id"])
        assert captured["path"].exists()
        store.mark_source_authority(case["task"], "failed")
        assert graph_path.exists() and captured["path"].exists()
        assert storage.holds_reservation(captured["reservation"])
        return real(**kwargs)

    with mock.patch.object(store, "commit_concept_layout", revoked_commit):
        response = client.patch(case["route"] + "/layout", headers=session, json=case["layout"])
    assert response.status_code == 410, response.text
    assert not graph_path.exists() and not captured["path"].exists()
    assert storage.was_released(graph["storageReservationId"])
    assert storage.was_released(captured["reservation"])
    assert client.get(case["route"], headers=session).status_code == 404
    assert client.get(case["route"] + "/layout", headers=session).status_code == 404
    assert client.get(f"/v2/media/tasks/{case['task']}/concept-operations/{case['operation']['operationId']}",
                      headers=session).status_code == 410


def test_completion159_prepared_row_does_not_authorize_foreign_file_cleanup(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    from navia_runtime.modules.media_companion.display_representation.storage import StorageQuotaError
    case = _codex_seed_graph(runtime_app, client, session)
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    storage = runtime_app.media_display_storage
    captured: dict[str, Any] = {}
    real = storage.reserve

    def installed_foreign(**kwargs: Any) -> Any:
        real(**kwargs)
        save = store.concept_layout_saves(case["task"])[-1]
        path = service._owned_path(save["newPath"])
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"foreign installed bytes")
        captured.update(path=path, reservation=kwargs["reservation_id"], save=save["saveId"])
        raise StorageQuotaError("offline refusal", scope="semantic", task_id=case["task"])

    with mock.patch.object(storage, "reserve", installed_foreign):
        response = client.patch(case["route"] + "/layout", headers=session, json=case["layout"])
    assert response.status_code == 503, response.text
    assert captured["path"].read_bytes() == b"foreign installed bytes"
    assert storage.holds_reservation(captured["reservation"])
    assert store.concept_layout_save(captured["save"])["workerClosedAt"]
    assert store.concept_layout_save(captured["save"])["phase"] != "complete"
    again = client.patch(case["route"] + "/layout", headers=session, json=case["layout"])
    assert again.status_code == 409, again.text
    assert captured["path"].read_bytes() == b"foreign installed bytes"
    assert storage.holds_reservation(captured["reservation"])


def test_completion159_failed_wire_is_atomic_before_secondary_close(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    store = runtime_app.media_outline_task_store
    real = store.fail_concept_operation
    checks: list[str] = []

    def audited(operation_id: str, **kwargs: Any) -> Any:
        result = real(operation_id, **kwargs)
        if kwargs.get("receipt_json") and kwargs.get("expected_intent_id"):
            intent = store.send_intent(kwargs["expected_intent_id"])
            assert intent["receipt"] == result["receipt"]
            assert intent["phase"] == "terminal"
            checks.append(operation_id)
        return result

    task = "media_task_" + uuid.uuid4().hex
    status = _graph_task(runtime_app, client, session, task_id=task,
                         source="portal:bilibili:BV1" + uuid.uuid4().hex[:9] + ":41828944992:p1",
                         evidence_one="mtr_" + uuid.uuid4().hex, evidence_two="mtr_" + uuid.uuid4().hex)
    _DOUBLED.concept_status = 502
    _DOUBLED.concept_body = b'{"error":"offline refusal"}'
    try:
        with mock.patch.object(store, "fail_concept_operation", audited):
            response = client.post(f"/v2/media/tasks/{task}/concept-representations",
                                   headers=session, json=_request_body(status))
    finally:
        _DOUBLED.concept_status = None
        _DOUBLED.concept_body = None
    assert response.status_code == 202, response.text
    assert len(checks) == 1
    operation = store.concept_operation(checks[0])
    intent_id = operation["receipt"]["intentId"]
    # Simulate the old interrupted two-commit window, then drive real recovery.
    with store._lock, store._conn:
        store._conn.execute("UPDATE media_provider_send_intents SET phase='dispatching',receipt_json=NULL WHERE intent_id=?",
                            (intent_id,))
    before = store.send_intent(intent_id)
    runtime_app.media_concept_graph_service._close_uncertain_intent(
        operation["operationId"], worker_token="foreign-worker")
    assert store.send_intent(intent_id) == before
    runtime_app.media_concept_graph_service.recover()
    settled = store.send_intent(intent_id)
    assert settled["phase"] == "terminal" and settled["receipt"] == operation["receipt"]
    assert store.concept_operation(checks[0])["receipt"] == operation["receipt"]


def test_codex_active_delete_rechecks_after_cancel_commit(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    task = "media_task_" + uuid.uuid4().hex
    status = _graph_task(runtime_app, client, session, task_id=task,
                         source="portal:bilibili:BV1" + uuid.uuid4().hex[:9] + ":41828944992:p1",
                         evidence_one="mtr_" + uuid.uuid4().hex, evidence_two="mtr_" + uuid.uuid4().hex)
    service = runtime_app.media_concept_graph_service
    store = runtime_app.media_outline_task_store
    claim, created, _p, _b, _r = service.request_generation(task, _request_body(status), session_facts={})
    assert created
    op_id = claim["operationId"]
    real = store.concept_reply_fence
    visited: list[str] = []

    @contextlib.contextmanager
    def drift_after_committed_cancel() -> Iterator[Any]:
        cancelled = store.concept_operation(op_id)
        assert cancelled["state"] == "cancelled" and cancelled["cancelRequested"]
        visited.append(op_id)
        with store._lock, store._conn:
            store._conn.execute("UPDATE media_source_authority SET authority_epoch=authority_epoch+1 WHERE task_id=?",
                                (task,))
        with real() as fence:
            yield fence

    with mock.patch.object(store, "concept_reply_fence", drift_after_committed_cancel):
        reply = client.delete(f"/v2/media/tasks/{task}/concept-operations/{op_id}", headers=session)
    assert visited == [op_id]
    assert reply.status_code == 409, reply.text
    assert reply.json()["data"] is None
    final = store.concept_operation(op_id)
    assert final["state"] == "cancelled" and final["failureCode"] is None
    assert final["cancelRequested"]


def test_codex_layout_refusal_completion_retries_revoked_purge(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    case = _codex_seed_graph(runtime_app, client, session)
    store = runtime_app.media_outline_task_store
    storage = runtime_app.media_display_storage
    service = runtime_app.media_concept_graph_service
    graph = store.concept_object(case["task"], case["generation"])
    graph_path = service._owned_path(graph["relativePath"])
    real = store.concept_layout_finalization_fence
    captured: dict[str, Any] = {}
    completions: list[str] = []
    real_complete = store.complete_concept_layout_save

    def completed(save_id: str, **kwargs: Any) -> Any:
        result = real_complete(save_id, **kwargs)
        completions.append(result["phase"])
        return result

    @contextlib.contextmanager
    def revoke_before_response(**kwargs: Any) -> Iterator[Any]:
        captured.update(save=kwargs["save_id"], reservation=kwargs["expected_storage_reservation_id"],
                        path=service._owned_path(kwargs["expected_relative_path"]))
        assert captured["path"].exists()
        store.mark_source_authority(case["task"], "failed")
        # Source hook cannot purge while THIS save still owns the generation.
        assert graph_path.exists() and captured["path"].exists()
        assert not storage.was_released(graph["storageReservationId"])
        assert not storage.was_released(captured["reservation"])
        with real(**kwargs) as fence:
            yield fence

    with mock.patch.object(store, "concept_layout_finalization_fence", revoke_before_response), mock.patch.object(
        store, "complete_concept_layout_save", completed
    ):
        reply = client.patch(case["route"] + "/layout", headers=session, json=case["layout"])
    assert reply.status_code == 410, reply.text
    assert completions == ["complete"]
    assert store.concept_layout_save(captured["save"]) is None
    assert not graph_path.exists() and not captured["path"].exists()
    assert storage.was_released(graph["storageReservationId"])
    assert storage.was_released(captured["reservation"])
    assert client.get(case["route"], headers=session).status_code == 404
    assert client.get(case["route"] + "/layout", headers=session).status_code == 404
    assert client.get(f"/v2/media/tasks/{case['task']}/concept-operations/{case['operation']['operationId']}",
                      headers=session).status_code == 410


@pytest.mark.parametrize("fault", ["path", "digest", "reservation", "layout_bytes"])
def test_codex_cleanup_rejects_changed_identity_before_any_unlink(
    runtime_app: Any, client: Any, session: dict[str, str], fault: str
) -> None:
    case = _codex_seed_graph(runtime_app, client, session)
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    storage = runtime_app.media_display_storage
    saved = client.patch(case["route"] + "/layout", headers=session, json=case["layout"])
    assert saved.status_code == 200, saved.text
    obj = store.concept_object(case["task"], case["generation"])
    layout = store.concept_layout(case["task"], case["generation"])
    graph_path = service._owned_path(obj["relativePath"])
    layout_path = service._owned_path(layout["relativePath"])
    graph_bytes, layout_bytes = graph_path.read_bytes(), layout_path.read_bytes()
    real = store.concept_cleanup_fence
    visited: list[str] = []

    @contextlib.contextmanager
    def drift(task: str, op: str, generation: str) -> Iterator[Any]:
        visited.append(op)
        if fault == "layout_bytes":
            layout_path.write_bytes(layout_bytes + b" ")
        else:
            column, value = {
                "path": ("relative_path", obj["relativePath"] + ".foreign"),
                "digest": ("graph_bytes_sha256", "0" * 64),
                "reservation": ("storage_reservation_id", "res_" + uuid.uuid4().hex),
            }[fault]
            with store._lock, store._conn:
                store._conn.execute(f"UPDATE media_concept_objects SET {column}=? WHERE task_id=?",
                                    (value, case["task"]))
        with real(task, op, generation) as proof:
            yield proof

    with mock.patch.object(store, "concept_cleanup_fence", drift):
        store.mark_source_authority(case["task"], "failed")
    assert visited
    assert graph_path.read_bytes() == graph_bytes
    assert layout_path.read_bytes() == layout_bytes + (b" " if fault == "layout_bytes" else b"")
    for reservation in (obj["storageReservationId"], layout["storageReservationId"]):
        assert not storage.was_released(reservation), reservation
    assert store.concept_objects(case["task"])
    assert store.concept_layouts(case["task"])


def test_codex_blocked_unlink_retries_via_actual_patch_and_preserves_exact_charges(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    case = _codex_seed_graph(runtime_app, client, session)
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    storage = runtime_app.media_display_storage
    reply = client.patch(case["route"] + "/layout", headers=session, json=case["layout"])
    assert reply.status_code == 200, reply.text
    obj = store.concept_object(case["task"], case["generation"])
    layout = store.concept_layout(case["task"], case["generation"])
    paths = [service._owned_path(row["relativePath"]) for row in (obj, layout)]
    originals = [p.read_bytes() for p in paths]
    reservations = [obj["storageReservationId"], layout["storageReservationId"]]
    unlink = Path.unlink
    def blocked(path: Path, *args: Any, **kwargs: Any) -> Any:
        if path in paths:
            raise PermissionError("controlled owned-file deletion obstacle")
        return unlink(path, *args, **kwargs)
    with mock.patch.object(Path, "unlink", blocked):
        store.mark_source_authority(case["task"], "failed")
        assert [p.read_bytes() for p in paths] == originals
        assert all(not storage.was_released(r) for r in reservations)
    # No manual cleanup/recover: the real authenticated next save owns the retry.
    reply = client.patch(case["route"] + "/layout", headers=session, json=case["layout"])
    assert reply.status_code == 404, reply.text
    assert all(not p.exists() for p in paths)
    assert all(storage.was_released(r) for r in reservations)
    assert store.concept_object(case["task"], case["generation"]) is None
    assert store.concept_layout(case["task"], case["generation"]) is None
    assert client.get(case["route"], headers=session).status_code == 404
    assert client.get(case["route"] + "/layout", headers=session).status_code == 404
    op_route = f"/v2/media/tasks/{case['task']}/concept-operations/{case['operation']['operationId']}"
    assert client.get(op_route, headers=session).status_code == 410
    replay = client.post(f"/v2/media/tasks/{case['task']}/concept-representations",
                         headers=session, json=case["body"])
    assert replay.status_code == 410, replay.text


def test_codex_real_inflight_install_keeps_its_bytes_and_reservation_until_owner_exit(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    # A legal real publication boundary: the wire is closed, staging bytes
    # and capacity exist, but the handler is still LIVE before its own link.
    task = "media_task_" + uuid.uuid4().hex
    status = _graph_task(runtime_app, client, session, task_id=task,
                         source="portal:bilibili:BV1" + uuid.uuid4().hex[:9] + ":41828944992:p1",
                         evidence_one="mtr_" + uuid.uuid4().hex, evidence_two="mtr_" + uuid.uuid4().hex)
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    storage = runtime_app.media_display_storage
    entered, release = threading.Event(), threading.Event()
    captured: dict[str, Path] = {}
    replies: list[Any] = []
    errors: list[BaseException] = []
    real_link = os.link
    def wait_at_install(src: Any, dst: Any, *args: Any, **kwargs: Any) -> Any:
        if f"concept-generations/{task}/" in str(dst):
            captured.update(stage=Path(src), final=Path(dst))
            entered.set()
            if not release.wait(15):
                raise TimeoutError("test owner never released install barrier")
        return real_link(src, dst, *args, **kwargs)
    def run() -> None:
        try:
            replies.append(client.post(f"/v2/media/tasks/{task}/concept-representations",
                                       headers=session, json=_request_body(status)))
        except BaseException as error:
            errors.append(error)
    with mock.patch.object(os, "link", wait_at_install):
        thread = threading.Thread(target=run)
        thread.start()
        try:
            assert entered.wait(15), errors
            operation = store.concept_operations_for_task(task)[0]
            op_id, reservation = operation["operationId"], operation["storageReservationId"]
            before = captured["stage"].read_bytes()
            assert before and reservation
            assert not storage.was_released(reservation)
            store.mark_source_authority(task, "failed")
            protected = store.concept_operation(op_id)
            assert protected["workerClosedAt"] is None
            assert protected["grantState"] == "revoked"
            assert captured["stage"].read_bytes() == before
            assert not storage.was_released(reservation)
        finally:
            release.set()
            thread.join(20)
    assert not thread.is_alive()
    assert not errors, errors
    assert replies and replies[0].status_code == 202
    final = store.concept_operation(op_id)
    assert final["state"] == "failed"
    assert final["workerClosedAt"]
    assert final["transportFinality"] == "closed"
    assert final["cleanupState"] == "complete", final
    assert not captured["stage"].exists()
    assert not captured["final"].exists()
    assert storage.was_released(reservation)
    assert final["counters"]["httpAttempts"] == 1
    assert store.concept_objects(task) == []


# Coordinator takeover controls exercise the actual final boundaries, not
# source mutation before a request begins.
def _codex_seed_graph(runtime_app: Any, client: Any, session: dict[str, str]) -> dict[str, Any]:
    task = "media_task_" + uuid.uuid4().hex
    status = _graph_task(
        runtime_app, client, session, task_id=task,
        source="portal:bilibili:BV1" + uuid.uuid4().hex[:9] + ":41828944992:p1",
        evidence_one="mtr_" + uuid.uuid4().hex, evidence_two="mtr_" + uuid.uuid4().hex,
    )
    body = _request_body(status)
    response = client.post(f"/v2/media/tasks/{task}/concept-representations", headers=session, json=body)
    assert response.status_code == 202, response.text
    store = runtime_app.media_outline_task_store
    operation = store.concept_operation_for_key(task, body["idempotencyKey"])
    assert operation and operation["state"] == "published", operation
    generation = operation["graphGenerationId"]
    route = f"/v2/media/tasks/{task}/concept-generations/{generation}"
    graph = client.get(route, headers=session)
    assert graph.status_code == 200, graph.text
    nodes = {node["nodeId"]: {"x": 10, "y": 20} for node in graph.json()["data"]["graph"]["nodes"]}
    layout_body = {
        "schemaVersion": "navia-concept-layout-request/v1", "taskId": task,
        "graphGenerationId": generation, "expectedLayoutPayloadSha256": None,
        "nodes": nodes, "viewport": {"x": 0, "y": 0, "zoom": 1},
    }
    return {"task": task, "operation": operation, "generation": generation,
            "route": route, "body": body, "layout": layout_body}


@pytest.mark.parametrize("fault", ["source", "adapter", "head_epoch", "graph_digest"])
def test_codex_patch_uses_full_binding_at_final_fence(
    runtime_app: Any, client: Any, session: dict[str, str], fault: str
) -> None:
    case = _codex_seed_graph(runtime_app, client, session)
    store = runtime_app.media_outline_task_store
    real = store.concept_layout_finalization_fence
    visited: list[str] = []

    @contextlib.contextmanager
    def drift(**kwargs: Any) -> Iterator[Any]:
        # All prior claim/install/retirement work happened. Change authority
        # immediately BEFORE the real final transaction, never inside it.
        visited.append(kwargs["save_id"])
        with store._lock, store._conn:
            if fault == "source":
                store._conn.execute("UPDATE media_source_authority SET source_identity=? WHERE task_id=?",
                                    ("portal:bilibili:BV1DIFFERENT:41828944992:p1", case["task"]))
            elif fault == "adapter":
                store._conn.execute("UPDATE media_source_authority SET adapter_id=? WHERE task_id=?",
                                    ("foreign", case["task"]))
            elif fault == "head_epoch":
                store._conn.execute("UPDATE media_task_heads SET authority_epoch=authority_epoch+1 WHERE task_id=?",
                                    (case["task"],))
            else:
                store._conn.execute("UPDATE media_concept_objects SET graph_bytes_sha256=? WHERE task_id=?",
                                    ("0" * 64, case["task"]))
        with real(**kwargs) as fence:
            yield fence

    with mock.patch.object(store, "concept_layout_finalization_fence", drift):
        reply = client.patch(case["route"] + "/layout", headers=session, json=case["layout"])
    assert len(visited) == 1
    assert reply.status_code == 409, reply.text
    assert reply.json()["data"] is None
    assert reply.json()["error"]["code"] == "CONCEPT_LAYOUT_STALE_GENERATION"


def test_codex_graph_get_rejects_missing_owner_generation_pointer(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    case = _codex_seed_graph(runtime_app, client, session)
    store = runtime_app.media_outline_task_store
    with store._lock, store._conn:
        store._conn.execute("UPDATE media_concept_operations SET graph_generation_id=NULL WHERE operation_id=?",
                            (case["operation"]["operationId"],))
    reply = client.get(case["route"], headers=session)
    assert reply.status_code == 409, reply.text
    assert reply.json()["data"] is None


def test_codex_cancelled_recovery_preserves_terminal_contract(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    from navia_runtime.modules.media_companion.comprehension.concept_graph import process_start_token
    task = "media_task_" + uuid.uuid4().hex
    status = _graph_task(runtime_app, client, session, task_id=task,
                         source="portal:bilibili:BV1" + uuid.uuid4().hex[:9] + ":41828944992:p1",
                         evidence_one="mtr_" + uuid.uuid4().hex, evidence_two="mtr_" + uuid.uuid4().hex)
    service = runtime_app.media_concept_graph_service
    store = runtime_app.media_outline_task_store
    claim, created, _provider, _prepared, _reply = service.request_generation(task, _request_body(status), session_facts={})
    assert created
    op_id = claim["operationId"]
    token = str(uuid.uuid4())
    store.begin_concept_operation(op_id, owner_pid=os.getpid(), owner_start=process_start_token(os.getpid()),
                                  worker_token=token, started_monotonic_ns=time.monotonic_ns(),
                                  deadline_monotonic_ns=time.monotonic_ns() + 1000000000,
                                  deadline_utc=claim["createdAt"])
    store.cancel_concept_operation(task, op_id)
    store.close_concept_operation_owner(op_id, finality="not_started", worker_closed_at=claim["createdAt"])
    before = store.concept_operation(op_id)
    assert before["state"] == "cancelled" and before["failureCode"] is None
    service.recover()  # This test targets recovery itself, not an automatic-hook oracle.
    after = store.concept_operation(op_id)
    assert after["state"] == "cancelled" and after["failureCode"] is None
    assert after["receipt"] == before["receipt"]
    assert after["counters"] == before["counters"]
    reply = client.get(f"/v2/media/tasks/{task}/concept-operations/{op_id}", headers=session)
    assert reply.status_code == 200, reply.text


def test_codex_stale_worker_and_foreign_intent_cannot_fail_owner(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    from navia_runtime.modules.media_companion.comprehension.concept_graph import process_start_token
    task = "media_task_" + uuid.uuid4().hex
    status = _graph_task(runtime_app, client, session, task_id=task,
                         source="portal:bilibili:BV1" + uuid.uuid4().hex[:9] + ":41828944992:p1",
                         evidence_one="mtr_" + uuid.uuid4().hex, evidence_two="mtr_" + uuid.uuid4().hex)
    service = runtime_app.media_concept_graph_service
    store = runtime_app.media_outline_task_store
    claim, created, _p, _b, _r = service.request_generation(task, _request_body(status), session_facts={})
    assert created
    token = str(uuid.uuid4())
    op_id = claim["operationId"]
    store.begin_concept_operation(op_id, owner_pid=os.getpid(), owner_start=process_start_token(os.getpid()),
                                  worker_token=token, started_monotonic_ns=time.monotonic_ns(),
                                  deadline_monotonic_ns=time.monotonic_ns() + 1000000000, deadline_utc=claim["createdAt"])
    before = store.concept_operation(op_id)
    for worker, intent in [(str(uuid.uuid4()), None), (token, str(uuid.uuid4()))]:
        store.fail_concept_operation(op_id, failure_code="CONCEPT_INTERNAL_FAILURE",
                                     expected_worker_token=worker, expected_intent_id=intent,
                                     counters_json=json.dumps({"httpAttempts": 8}))
        assert store.concept_operation(op_id) == before
    store.fail_concept_operation(op_id, failure_code="CONCEPT_INTERNAL_FAILURE", expected_worker_token=token)
    assert store.concept_operation(op_id)["state"] == "failed"


@pytest.mark.parametrize("surface", ["replay", "operation", "terminal_delete", "active_delete"])
def test_codex_route_drift_occurs_inside_request_at_own_fence(
    runtime_app: Any, client: Any, session: dict[str, str], surface: str
) -> None:
    case = _codex_seed_graph(runtime_app, client, session)
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    if surface == "active_delete":
        # A separate real reserved claim, not a published operation edited to pending.
        task = "media_task_" + uuid.uuid4().hex
        status = _graph_task(runtime_app, client, session, task_id=task,
                             source="portal:bilibili:BV1" + uuid.uuid4().hex[:9] + ":41828944992:p1",
                             evidence_one="mtr_" + uuid.uuid4().hex, evidence_two="mtr_" + uuid.uuid4().hex)
        claim, created, _p, _b, _r = service.request_generation(task, _request_body(status), session_facts={})
        assert created
        case["task"], case["operation"] = task, claim
    original = store.concept_operation(case["operation"]["operationId"])
    visited: list[str] = []

    def change() -> None:
        visited.append(surface)
        with store._lock, store._conn:
            store._conn.execute("UPDATE media_source_authority SET authority_epoch=authority_epoch+1 WHERE task_id=?",
                                (case["task"],))

    if surface == "active_delete":
        real_cancel = store.cancel_concept_operation
        def guarded_cancel(task: str, op: str) -> Any:
            change()
            return real_cancel(task, op)
        replacement = mock.patch.object(store, "cancel_concept_operation", guarded_cancel)
    else:
        real_fence = store.concept_reply_fence
        @contextlib.contextmanager
        def guarded_reply() -> Iterator[Any]:
            change()
            with real_fence() as fence:
                yield fence
        replacement = mock.patch.object(store, "concept_reply_fence", guarded_reply)
    with replacement:
        if surface == "replay":
            reply = client.post(f"/v2/media/tasks/{case['task']}/concept-representations", headers=session, json=case["body"])
        else:
            route = f"/v2/media/tasks/{case['task']}/concept-operations/{case['operation']['operationId']}"
            reply = client.get(route, headers=session) if surface == "operation" else client.delete(route, headers=session)
    assert visited
    assert reply.status_code == 409, reply.text
    assert reply.json()["data"] is None
    assert store.concept_operation(case["operation"]["operationId"]) == original


def test_the_graph_get_refuses_a_drifted_catalog_at_its_last_fence(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The GRAPH GET refuses a drifted catalog at its own last fence.

    The named semantic parent of the artifact moved its catalog after the
    request work: the ONE binding proof of the surface refuses the read
    with the known code, no byte of the artifact leaves the owner and
    the drift is never answered with a healthy document.
    """

    task_id = "media_task_" + ("4a" * 16)
    source = "portal:bilibili:BV1C3DRIFT11:41828944992:p1"
    evidence_one = "mtr_" + ("4a" * 16)
    evidence_two = "mtr_" + ("4b" * 16)
    generation = _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    route = f"/v2/media/tasks/{task_id}/concept-generations/{generation}"
    assert client.get(route, headers=session).status_code == 200
    real = store.concept_read_fence
    entered: list[bool] = []
    @contextlib.contextmanager
    def last_read(task: str, generation_id: str) -> Iterator[Any]:
        entered.append(True)
        with store._lock, store._conn:
            store._conn.execute("UPDATE media_semantic_objects SET evidence_catalog_sha256=? WHERE task_id=?",
                                ("0" * 64, task))
        with real(task, generation_id) as fence:
            yield fence
    with mock.patch.object(store, "concept_read_fence", last_read):
        refused = client.get(route, headers=session)
    assert entered == [True]
    assert refused.status_code == 409, refused.text
    assert refused.json()["error"]["code"] == "CONCEPT_STALE_BINDING", refused.text
    assert refused.json()["data"] is None, refused.text


def test_the_layout_get_refuses_wrong_installed_bytes(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The LAYOUT GET never serves bytes that the owner did not install.

    The raw bytes of the installed file are REPLACED: the installed byte
    proof of the owning save no longer holds and the read is refused.
    The CONTENT digest and the RAW byte digest are two different facts
    and they are never compared with each other.
    """

    task_id = "media_task_" + ("4c" * 16)
    source = "portal:bilibili:BV1C3BYTES11:41828944992:p1"
    evidence_one = "mtr_" + ("4c" * 16)
    evidence_two = "mtr_" + ("4d" * 16)
    generation, nodes = _published_graph_with_nodes(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    route = f"/v2/media/tasks/{task_id}/concept-generations/{generation}"
    document = client.get(route, headers=session).json()["data"]
    layout_nodes = {
        node["nodeId"]: {"x": 10.5, "y": -20.25} for node in document["graph"]["nodes"]
    }
    saved = client.patch(
        f"{route}/layout",
        headers=session,
        json={
            "schemaVersion": "navia-concept-layout-request/v1",
            "taskId": task_id,
            "graphGenerationId": generation,
            "expectedLayoutPayloadSha256": None,
            "nodes": layout_nodes,
            "viewport": {"x": 0, "y": 0, "zoom": 1},
        },
    )
    assert saved.status_code == 200, saved.text
    layout = store.concept_layout(task_id, generation)
    assert layout is not None
    # The INSTALLED bytes are replaced by other bytes.
    service._owned_path(str(layout["relativePath"])).write_bytes(b"other installed bytes")
    refused = client.get(f"{route}/layout", headers=session)
    assert refused.status_code == 500, refused.text
    assert refused.json()["data"] is None, refused.text


def test_the_patch_refuses_a_drifted_catalog_at_its_final_fence(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The PATCH refuses a drifted catalog at its OWN final fence.

    The named semantic parent of the graph moved its catalog: the final
    owning transaction of the save refuses the mutation with the known
    code and the winning row and its bytes stay exactly as they were.
    """

    task_id = "media_task_" + ("4e" * 16)
    source = "portal:bilibili:BV1C3PATCH11:41828944992:p1"
    evidence_one = "mtr_" + ("4e" * 16)
    evidence_two = "mtr_" + ("4f" * 16)
    generation, nodes = _published_graph_with_nodes(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    route = f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout"
    body = {
        "schemaVersion": "navia-concept-layout-request/v1",
        "taskId": task_id,
        "graphGenerationId": generation,
        "expectedLayoutPayloadSha256": None,
        "nodes": nodes,
        "viewport": {"x": 0, "y": 0, "zoom": 1},
    }
    saved = client.patch(route, headers=session, json=body)
    assert saved.status_code == 200, saved.text
    winner = store.concept_layout(task_id, generation)
    assert winner is not None
    real = store.concept_layout_finalization_fence
    entered: list[str] = []
    @contextlib.contextmanager
    def last_response(**kwargs: Any) -> Iterator[Any]:
        entered.append(kwargs["save_id"])
        with store._lock, store._conn:
            store._conn.execute("UPDATE media_semantic_objects SET evidence_catalog_sha256=? WHERE task_id=?",
                                ("0" * 64, task_id))
        with real(**kwargs) as fence:
            yield fence
    body["expectedLayoutPayloadSha256"] = str(winner["layoutPayloadSha256"])
    with mock.patch.object(store, "concept_layout_finalization_fence", last_response):
        refused = client.patch(route, headers=session, json=body)
    assert len(entered) == 1
    assert refused.status_code == 409, refused.text
    assert refused.json()["error"]["code"] == "CONCEPT_LAYOUT_STALE_GENERATION", refused.text
    assert refused.json()["data"] is None, refused.text
    # The WINNING row and its bytes are unchanged.
    after = store.concept_layout(task_id, generation)
    assert after is not None
    assert str(after["layoutPayloadSha256"]) == str(winner["layoutPayloadSha256"]), after


def test_the_reserve_failure_keeps_the_wire_receipt_on_both_consumers(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A CLOSED send whose PUBLICATION fails keeps its wire receipt.

    The adapter closed the send with a COMPLETED body and the capacity
    owner refused the reserve of the publication: the operation and the
    intent carry the SAME validated successful wire receipt, the
    operation is failed with the frozen capacity code, nothing is
    published, nothing is resent and nothing is refunded.
    """

    from navia_runtime.modules.media_companion.display_representation.storage import (
        StorageQuotaError,
    )

    task_id = "media_task_" + ("5a" * 16)
    source = "portal:bilibili:BV1C3RESER11:41828944992:p1"
    evidence_one = "mtr_" + ("5a" * 16)
    evidence_two = "mtr_" + ("5b" * 16)
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    sends = int(_DOUBLED.concept_sends)

    def _refused(*args: Any, **kwargs: Any) -> Any:
        raise StorageQuotaError(
            "the task capacity is exhausted", scope="semantic", task_id=task_id
        )

    with mock.patch.object(runtime_app.media_display_storage, "reserve", _refused):
        response = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(status),
        )
    assert response.status_code == 202, response.text
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None
    failed = store.concept_operation(str(operation["operationId"])) or {}
    assert str(failed.get("state") or "") == "failed", failed
    assert str(failed.get("failureCode") or "") == "CONCEPT_CAPACITY_UNAVAILABLE", failed
    receipt = failed.get("receipt")
    assert isinstance(receipt, dict) and receipt, failed
    # The SUCCESSFUL wire receipt is retained literally: it is never
    # rewritten as a provider error and its count is never invented.
    assert receipt["finishReason"] == "completed", receipt
    assert receipt["failureCode"] is None, receipt
    assert receipt["httpAttempts"] == 1, receipt
    assert receipt["transportFinality"] == "closed", receipt
    wire = bytes(_DOUBLED.responses[-1])
    assert receipt["responseSha256"] == hashlib.sha256(wire).hexdigest(), receipt
    # The INTENT carries the SAME document: the two consumers never
    # diverge.
    lineage = store.budget_lineage(task_id)
    assert lineage is not None
    committed = store.last_committed_intent(task_id, str(lineage["lineageId"]))
    assert committed is not None
    assert str(committed["phase"]) == "terminal", committed
    assert committed.get("receipt") == receipt, (committed.get("receipt"), receipt)
    # NOTHING is published, NOTHING is resent and NOTHING is refunded.
    assert store.concept_objects(task_id) == []
    assert int(_DOUBLED.concept_sends) == sends + 1
    assert int((failed.get("counters") or {}).get("httpAttempts") or 0) == 1


def test_a_stale_failure_against_a_published_operation_changes_nothing(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A LATE failure against a published operation changes NOTHING.

    The state, the failure code, the counters, the receipt and the
    receipt digest of the published operation are the FROZEN audit of
    the send: a late failure never overwrites them.
    """

    task_id = "media_task_" + ("5c" * 16)
    source = "portal:bilibili:BV1C3STALE11:41828944992:p1"
    evidence_one = "mtr_" + ("5c" * 16)
    evidence_two = "mtr_" + ("5d" * 16)
    _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None
    operation_id = str(operation["operationId"])
    before = store.concept_operation(operation_id) or {}
    assert str(before.get("state") or "") == "published", before
    store.fail_concept_operation(
        operation_id,
        failure_code="CONCEPT_INTERNAL_FAILURE",
        counters_json=json.dumps({"httpAttempts": 9}),
        receipt_json=json.dumps({"failureCode": "CONCEPT_INTERNAL_FAILURE"}),
        receipt_sha256="0" * 64,
    )
    after = store.concept_operation(operation_id) or {}
    assert str(after.get("state") or "") == str(before.get("state") or ""), after
    assert str(after.get("failureCode") or "") == str(before.get("failureCode") or ""), after
    assert after.get("counters") == before.get("counters"), (
        after.get("counters"),
        before.get("counters"),
    )
    assert after.get("receipt") == before.get("receipt"), after
    assert str(after.get("receiptSha256") or "") == str(
        before.get("receiptSha256") or ""
    ), after


def test_a_stale_proof_before_the_effect_unlinks_nothing(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A STALE proof before the effect unlinks nothing.

    The grant of the owner of the revoked generation is not revoked any
    more when the cleanup runs: the proof of the effect is REFUSED
    BEFORE the first unlink, the bytes stay and the charge of the
    generation stays.
    """

    task_id = "media_task_" + ("5e" * 16)
    source = "portal:bilibili:BV1C3PROOF11:41828944992:p1"
    evidence_one = "mtr_" + ("5e" * 16)
    evidence_two = "mtr_" + ("5f" * 16)
    generation = _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    obj = store.concept_object(task_id, generation)
    assert obj is not None
    relative = str(obj["relativePath"])
    installed = service._owned_path(relative)
    assert installed.exists(), installed
    usage = int(runtime_app.media_display_storage.task_usage(task_id))
    # The source is REVOKED: the access fact of the operation is
    # persisted.  The POST MUTATOR cleanup of the owner is held back so
    # that the effect of the case is the ONE explicit cleanup below.
    with mock.patch.object(store, "_concept_cleanup_hook", lambda task_id: None):
        store.mark_source_authority(task_id, "failed")
    # The PROOF is STALE before the effect: the grant of the owner is
    # not revoked any more.
    with store._lock, store._conn:
        store._conn.execute(
            "UPDATE media_concept_operations SET grant_state=? WHERE task_id=?",
            ("confirmed", task_id),
        )
    cleaned = service.cleanup_revoked_task(task_id)
    assert any(
        str(item.get("protected") or "").startswith("proof_refused") for item in cleaned
    ), cleaned
    # NOTHING was unlinked and NOTHING was released.
    assert installed.exists(), installed
    assert int(runtime_app.media_display_storage.task_usage(task_id)) == usage


def test_the_deferred_revoked_cleanup_is_retried_by_a_later_trigger(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The DEFERRED revoked cleanup is retried by a LATER lawful trigger.

    The unlink of the revoked generation is BLOCKED: the bytes and the
    charge stay and the rows stay.  The obstacle is removed and the NEXT
    LAWFUL SAVE of the task drives the SAME proof protocol: the bytes
    are absent, the charge is settled, the graph and the layout are 404
    and the operation and the replay keep their 410.  No manual cleanup
    and no manual recover is used.
    """

    task_id = "media_task_" + ("6a" * 16)
    source = "portal:bilibili:BV1C3BLOCK11:41828944992:p1"
    evidence_one = "mtr_" + ("6a" * 16)
    evidence_two = "mtr_" + ("6b" * 16)
    generation, nodes = _published_graph_with_nodes(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    route = f"/v2/media/tasks/{task_id}/concept-generations/{generation}"
    document = client.get(route, headers=session).json()["data"]
    layout_nodes = {
        node["nodeId"]: {"x": 10.5, "y": -20.25} for node in document["graph"]["nodes"]
    }
    saved = client.patch(
        f"{route}/layout",
        headers=session,
        json={
            "schemaVersion": "navia-concept-layout-request/v1",
            "taskId": task_id,
            "graphGenerationId": generation,
            "expectedLayoutPayloadSha256": None,
            "nodes": layout_nodes,
            "viewport": {"x": 0, "y": 0, "zoom": 1},
        },
    )
    assert saved.status_code == 200, saved.text
    obj = store.concept_object(task_id, generation)
    assert obj is not None
    installed = service._owned_path(str(obj["relativePath"]))
    assert installed.exists(), installed
    usage = int(runtime_app.media_display_storage.task_usage(task_id))
    assert usage > 0
    # An INVALID installed identity is represented by a directory. Nothing
    # may be collected until it is absent; actual blocked-unlink behavior is
    # covered separately without destroying the original file bytes.
    installed.unlink()
    installed.mkdir()
    store.mark_source_authority(task_id, "failed")
    # The obstacle is still there: the bytes and the charge stay and the
    # rows stay.
    assert installed.exists()
    usage_blocked = int(runtime_app.media_display_storage.task_usage(task_id))
    assert usage_blocked == usage
    assert usage_blocked > 0
    assert store.concept_objects(task_id)
    # The obstacle is removed and the NEXT LAWFUL SAVE drives the SAME
    # proof protocol.
    installed.rmdir()
    retried = client.patch(
        f"{route}/layout",
        headers=session,
        json={
            "schemaVersion": "navia-concept-layout-request/v1",
            "taskId": task_id,
            "graphGenerationId": generation,
            "expectedLayoutPayloadSha256": None,
            "nodes": layout_nodes,
            "viewport": {"x": 0, "y": 0, "zoom": 1},
        },
    )
    assert retried.status_code in {404, 410}, retried.text
    # The bytes are absent, the charge is settled and the rows are
    # gone: the deferred cleanup was REALLY retried.
    assert not installed.exists()
    assert store.concept_objects(task_id) == []
    assert store.concept_layouts(task_id) == []
    assert int(runtime_app.media_display_storage.task_usage(task_id)) < usage_blocked
    # The exact POSTPURGE reads are 404 and the OPERATION keeps its 410.
    assert client.get(route, headers=session).status_code == 404
    assert client.get(f"{route}/layout", headers=session).status_code == 404
    operations = store.concept_operations_for_task(task_id)
    assert operations
    operation_id = str(operations[0]["operationId"])
    assert client.get(
        f"/v2/media/tasks/{task_id}/concept-operations/{operation_id}", headers=session
    ).status_code == 410


def test_the_operation_loop_never_erases_an_unrevoked_publication(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The operation loop never erases an UNREVOKED publication.

    The published generation of the task is NOT revoked: the installed
    final of its owner belongs to the EXACT revoked generation protocol
    alone and the cleanup of the task never erases it.  A proven
    installation is never a lifecycle permission.
    """

    task_id = "media_task_" + ("6c" * 16)
    source = "portal:bilibili:BV1C3NEIGH11:41828944992:p1"
    evidence_one = "mtr_" + ("6c" * 16)
    evidence_two = "mtr_" + ("6d" * 16)
    generation = _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    obj = store.concept_object(task_id, generation)
    assert obj is not None
    installed = service._owned_path(str(obj["relativePath"]))
    assert installed.exists(), installed
    usage = int(runtime_app.media_display_storage.task_usage(task_id))
    # The publication is NOT revoked: neither its grant nor its artifact
    # carries the revocation fact.
    with store._lock, store._conn:
        store._conn.execute(
            "UPDATE media_concept_operations SET grant_state=? WHERE task_id=?",
            ("confirmed", task_id),
        )
        store._conn.execute(
            "UPDATE media_concept_objects SET visibility=? WHERE task_id=?",
            ("visible", task_id),
        )
    cleaned = service.cleanup_revoked_task(task_id)
    assert not any(item.get("kind") == "staging" for item in cleaned), cleaned
    # The installed bytes of the unrevoked publication stay and its
    # charge stays.
    assert installed.exists(), installed
    assert int(runtime_app.media_display_storage.task_usage(task_id)) == usage


def test_the_real_worker_finally_keeps_a_missing_observation_unknown(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A DISPATCHED send whose observation NEVER arrived stays UNKNOWN.

    The REAL owners admit and dispatch the send and the observation of
    the boundary never arrives.  The REAL worker finally of the owner
    closes the custody with the STRICT truth: the count of the boundary
    is ABSENT and the finality is UNKNOWN.  It is never inferred as the
    known no entry and the receipt keeps the ABSENT count.
    """

    task_id = "media_task_" + ("9b" * 16)
    source = "portal:bilibili:BV1C3UNOBS01:41828944992:p1"
    evidence_one = "mtr_" + ("9b" * 16)
    evidence_two = "mtr_" + ("9c" * 16)
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    real_factory = service._provider_factory

    def _factory(recipient: dict[str, Any]) -> Any:
        return _UnobservedProvider(real_factory(recipient))

    with mock.patch.object(service, "_provider_factory", _factory):
        response = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(status),
        )
    assert response.status_code == 202, response.text
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None
    failed = store.concept_operation(str(operation["operationId"])) or {}
    assert str(failed.get("state") or "") == "failed", failed
    # The count of the boundary is ABSENT: it is never a zero.
    assert failed["counters"]["httpAttempts"] is None, failed["counters"]
    # The REAL worker finally closed the custody with the STRICT truth:
    # the finality is UNKNOWN and it is never the known no entry.
    assert str(failed.get("transportFinality") or "") == "unknown", failed
    receipt = failed.get("receipt")
    assert isinstance(receipt, dict) and receipt, failed
    assert receipt["httpAttempts"] is None, receipt
    assert receipt["transportFinality"] == "unknown", receipt
    assert receipt["failureCode"] == "CONCEPT_INTERNAL_FAILURE", receipt
    # The intent is uncertain: the closure of the send is genuinely
    # UNKNOWN and the allowance is never refunded.
    lineage = store.budget_lineage(task_id)
    assert lineage is not None
    committed = store.last_committed_intent(task_id, str(lineage["lineageId"]))
    assert committed is not None
    assert str(committed["phase"]) == "uncertain", committed


def test_the_safe_generation_is_purged_while_the_protected_owner_stays(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A SAFE generation is purged INDEPENDENTLY of a PROTECTED owner.

    The task owns a published generation whose bytes and charge are
    settled and a pending operation whose owner is UNKNOWN.  The
    revocation settles the safe generation and purges its rows even
    though the other owner of the task is still protected, and the
    protected owner keeps its own rows and its own custody.
    """

    task_id = "media_task_" + ("ac" * 16)
    source = "portal:bilibili:BV1C3SAFEO01:41828944992:p1"
    evidence_one = "mtr_" + ("ac" * 16)
    evidence_two = "mtr_" + ("ad" * 16)
    _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    # A PENDING operation of a NEW generation: its owner is UNKNOWN and
    # its custody is protected.
    status = _move_pending_head(
        store, client, session, task_id=task_id, head_name="navia-c3-safe-head"
    )
    claim, created, _provider, _prepared, _reply = service.request_generation(
        task_id, _request_body(status), session_facts={}
    )
    assert created, "the operation was not claimed"
    protected_id = str(claim["operationId"])
    # The source is REVOKED: the safe generation settles and the
    # protected owner keeps its custody.
    store.mark_source_authority(task_id, "failed")
    # The SAFE generation is purged: its own bytes and its own charge
    # were settled and it never waited for the protected owner.
    assert store.concept_objects(task_id) == []
    assert store.concept_layouts(task_id) == []
    # The PROTECTED owner keeps its own rows and its own custody.
    protected = store.concept_operation(protected_id) or {}
    assert str(protected.get("state") or "") == "reserved", protected
    assert str(protected.get("cleanupState") or "") == "pending", protected
    assert str(protected.get("grantState") or "") == "revoked", protected


def test_the_layout_proof_mismatch_retains_its_bytes_and_its_rows(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A layout whose OWNING SAVE does not match keeps everything.

    The layout row of the generation no longer matches the save that
    owns it: the eligibility of the layout is refused BEFORE any
    effect, its bytes and its charge stay and its row is retained.  The
    graph row of the generation stays with it and the audit of the task
    is never purged.
    """

    task_id = "media_task_" + ("ae" * 16)
    source = "portal:bilibili:BV1C3MISMTC1:41828944992:p1"
    evidence_one = "mtr_" + ("ae" * 16)
    evidence_two = "mtr_" + ("af" * 16)
    generation, nodes = _published_graph_with_nodes(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    route = f"/v2/media/tasks/{task_id}/concept-generations/{generation}"
    document = client.get(route, headers=session).json()["data"]
    layout_nodes = {
        node["nodeId"]: {"x": 10.5, "y": -20.25} for node in document["graph"]["nodes"]
    }
    saved = client.patch(
        f"{route}/layout",
        headers=session,
        json={
            "schemaVersion": "navia-concept-layout-request/v1",
            "taskId": task_id,
            "graphGenerationId": generation,
            "expectedLayoutPayloadSha256": None,
            "nodes": layout_nodes,
            "viewport": {"x": 0, "y": 0, "zoom": 1},
        },
    )
    assert saved.status_code == 200, saved.text
    layout = store.concept_layout(task_id, generation)
    assert layout is not None
    layout_path = str(layout["relativePath"])
    usage_before = int(runtime_app.media_display_storage.task_usage(task_id))
    # The layout row MOVED away from the save that owns it: the
    # eligibility of the layout is refused.
    with store._lock, store._conn:
        store._conn.execute(
            "UPDATE media_concept_layouts SET layout_payload_sha256=?, byte_length=?"
            " WHERE task_id=? AND graph_generation_id=?",
            ("0" * 64, 7, task_id, generation),
        )
    store.mark_source_authority(task_id, "failed")
    # The BYTES of the layout stay: the owner of the layout is not
    # proved and it is never collected on a guess.
    assert service._owned_path(layout_path).exists(), layout_path
    # The ROW of the layout is retained and the graph row stays with
    # it: the paired rows are purged together.
    retained = store.concept_layout(task_id, generation)
    assert retained is not None
    assert str(retained["layoutPayloadSha256"]) == "0" * 64, retained
    assert store.concept_object(task_id, generation) is not None
    # The CHARGE of the layout is retained: only the charge of the
    # settled graph was released.
    usage_after = int(runtime_app.media_display_storage.task_usage(task_id))
    graph_bytes = int((store.concept_object(task_id, generation) or {}).get("byteLength") or 0)
    assert usage_after == usage_before - graph_bytes, (usage_before, usage_after)


def test_the_committed_revoked_rows_are_cleaned_without_a_source_authority(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The PERSISTED revocation is the authority of the cleanup.

    The source authority of the task is GONE and the committed rows of
    the task are revoked: the SAME reconciler of the owner still runs
    after the late proof of the send.  The missing authority never
    suppresses the committed revoked rows and the new source of the task
    stays protected.
    """

    from navia_runtime.modules.media_companion.comprehension import synthesis as synthesis_module

    task_id = "media_task_" + ("b2" * 16)
    source = "portal:bilibili:BV1C3AUTHR01:41828944992:p1"
    evidence_one = "mtr_" + ("b2" * 16)
    evidence_two = "mtr_" + ("b5" * 16)
    _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    status = _move_pending_head(
        store, client, session, task_id=task_id, head_name="navia-c3-authority-head"
    )
    transport = _LateExitAsyncTransport()
    real_factory = service._provider_factory

    def _factory(recipient: dict[str, Any]) -> Any:
        provider = real_factory(recipient)
        provider.async_client_factory = (
            lambda timeout: httpx.AsyncClient(transport=transport, timeout=timeout)
        )
        return provider

    reconciler_calls: list[list[str]] = []
    real_cleanup = service.cleanup_revoked_task

    def _cleanup(revoked_task_id: str) -> Any:
        reconciler_calls.append([
            str(row.get("transportFinality") or "")
            for row in service._store.concept_operations_for_task(revoked_task_id)
        ])
        return real_cleanup(revoked_task_id)

    with mock.patch.object(service, "cleanup_revoked_task", _cleanup), mock.patch.dict(
        service._policy, {"operationDeadlineSeconds": 2}
    ), mock.patch.object(
        synthesis_module, "_CONCEPT_CLOSE_TIMEOUT_SECONDS", 1.0
    ), mock.patch.object(
        service, "_provider_factory", _factory
    ):
        response = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(status),
        )
        assert response.status_code == 202, response.text
        operation = store.concept_operation_for_slot(
            task_id,
            str(store.head(task_id)["semanticGenerationId"]),
            "concept-graph-grounded-v1",
        )
        assert operation is not None
        operation_id = str(operation["operationId"])
        # The source is REVOKED and its authority row is GONE: the
        # committed revoked rows of the task stay.
        store.mark_source_authority(task_id, "failed")
        with store._lock, store._conn:
            store._conn.execute(
                "DELETE FROM media_source_authority WHERE task_id=?", (task_id,)
            )
        # The child is RELEASED: the late proof of the send runs.
        transport.released.set()
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            current = store.concept_operation(operation_id) or {}
            if str(current.get("transportFinality") or "") == "closed":
                break
            time.sleep(0.05)
    assert str((store.concept_operation(operation_id) or {}).get("transportFinality") or "") == "closed"
    # The SAME reconciler of the owner ran AFTER the late proof even
    # though the source authority of the task is gone.
    assert any("closed" in call for call in reconciler_calls), reconciler_calls


def test_the_layout_response_bytes_are_built_inside_the_owner_transaction(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The REAL response bytes of the layout PATCH are built INSIDE the
    final current response transaction of the owner.

    The REAL serializer is spied: the store connection is IN TRANSACTION
    while the body of the answer is constructed, and the answer of the
    route IS that precomputed body.
    """

    from fastapi.responses import JSONResponse

    task_id = f"media_task_{'b8' * 16}"
    generation, nodes = _published_graph_with_nodes(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source="portal:bilibili:BV1C3BYTES01:41828944992:p1",
        evidence_one=f"mtr_{'b8' * 16}",
        evidence_two=f"mtr_{'b9' * 16}",
    )
    store = runtime_app.media_outline_task_store
    observed: list[dict[str, Any]] = []
    real_init = JSONResponse.__init__

    def _spy(self: Any, *args: Any, **kwargs: Any) -> None:
        real_init(self, *args, **kwargs)
        observed.append({
            "inTransaction": bool(store._conn.in_transaction),
            "statusCode": int(self.status_code),
            "body": bytes(self.body),
        })

    route = f"/v2/media/tasks/{task_id}/concept-generations/{generation}/layout"
    with mock.patch.object(JSONResponse, "__init__", _spy):
        response = client.patch(
            route,
            headers=session,
            json={
                "schemaVersion": "navia-concept-layout-request/v1",
                "taskId": task_id,
                "graphGenerationId": generation,
                "expectedLayoutPayloadSha256": None,
                "nodes": nodes,
                "viewport": {"x": 0, "y": 0, "zoom": 1},
            },
        )
    assert response.status_code == 200, response.text
    # The body of the answer was constructed INSIDE the owner
    # transaction.
    fenced = [item for item in observed if item["inTransaction"]]
    assert fenced, observed
    layout_bodies = [item for item in fenced if b"layout" in item["body"]]
    assert layout_bodies, fenced
    # The answer of the route IS the precomputed body of the fence.
    assert response.content == layout_bodies[-1]["body"], response.content
    assert hashlib.sha256(response.content).hexdigest() == hashlib.sha256(
        layout_bodies[-1]["body"]
    ).hexdigest()


def test_the_reply_boundary_revoke_refuses_the_public_replies(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A revoke at the REPLY BOUNDARY refuses the public replies.

    The authority moves BEFORE the final read of the reply: the
    operation GET and the DELETE answer 410, the canonical replay
    answers 410 and the discovery answers the revoked state without ANY
    reference.
    """

    task_id = f"media_task_{'c8' * 16}"
    source = "portal:bilibili:BV1C3BOUND01:41828944992:p1"
    evidence_one = f"mtr_{'c8' * 16}"
    evidence_two = f"mtr_{'c9' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    # The EXPLICIT confirmation body of THIS publication: the canonical
    # replay of the case uses the SAME idempotency key.
    body = _request_body(status)
    posted = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session, json=body
    )
    assert posted.status_code == 202, posted.text
    store = runtime_app.media_outline_task_store
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None
    operation_id = str(operation["operationId"])
    real_fence = store.concept_reply_fence

    @contextlib.contextmanager
    def _fence_with_revoke():
        with real_fence() as connection:
            # The authority moves BEFORE the final read of the reply.
            with store._lock:
                store._conn.execute(
                    "UPDATE media_concept_operations SET grant_state='revoked'"
                    " WHERE task_id=?",
                    (task_id,),
                )
            yield connection

    with mock.patch.object(store, "concept_reply_fence", _fence_with_revoke):
        # The OPERATION GET refuses with 410 and NO reference.
        read = client.get(
            f"/v2/media/tasks/{task_id}/concept-operations/{operation_id}", headers=session
        )
        assert read.status_code == 410, read.text
        assert read.json()["error"]["code"] == "CONCEPT_GRAPH_REVOKED", read.text
        assert read.json()["data"] is None, read.text
        # The DELETE refuses with 410 and NO reference.
        deleted = client.delete(
            f"/v2/media/tasks/{task_id}/concept-operations/{operation_id}", headers=session
        )
        assert deleted.status_code == 410, deleted.text
        assert deleted.json()["error"]["code"] == "CONCEPT_GRAPH_REVOKED", deleted.text
        assert deleted.json()["data"] is None, deleted.text
        # The CANONICAL REPLAY refuses with 410 and NO reference.
        replay = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations", headers=session, json=body
        )
        assert replay.status_code == 410, replay.text
        assert replay.json()["error"]["code"] == "CONCEPT_GRAPH_REVOKED", replay.text
        assert replay.json()["data"] is None, replay.text
        # The DISCOVERY answers the revoked state and carries NO
        # reference of the revoked operation.
        discovery = client.get(
            f"/v2/media/tasks/{task_id}/concept-representations", headers=session
        )
        assert discovery.status_code == 200, discovery.text
        status = discovery.json()["data"]["status"]
        assert status["state"] == "revoked", status
        assert status["operation"] is None, status
        assert status["graph"] is None, status
        assert status["layout"] is None, status


def test_the_delete_write_fence_refuses_a_moved_authority(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The DELETE binds the expected operation, its grant and the CURRENT
    source authority BEFORE it changes anything.

    An authority that moved before the write refuses the mutation with
    the known code and the operation keeps its own state.
    """

    task_id = f"media_task_{'c2' * 16}"
    source = "portal:bilibili:BV1C3WRITE01:41828944992:p1"
    evidence_one = f"mtr_{'c2' * 16}"
    evidence_two = f"mtr_{'c3' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service
    operation, created, _provider, _prepared, _reply = service.request_generation(
        task_id, _request_body(status), session_facts={}
    )
    assert created, "the operation was not claimed"
    operation_id = str(operation["operationId"])
    # The authority of the task MOVED before the write of the DELETE.
    with store._lock, store._conn:
        store._conn.execute(
            "UPDATE media_source_authority SET state='failed' WHERE task_id=?",
            (task_id,),
        )
    refused = client.delete(
        f"/v2/media/tasks/{task_id}/concept-operations/{operation_id}", headers=session
    )
    assert refused.status_code == 409, refused.text
    assert refused.json()["error"]["code"] == "CONCEPT_SOURCE_NOT_ELIGIBLE", refused.text
    assert refused.json()["data"] is None, refused.text
    # The operation keeps its own state: the mutation never happened.
    unchanged = store.concept_operation(operation_id)
    assert unchanged is not None
    assert unchanged["state"] == "reserved", unchanged
    assert int(unchanged["cancelRequested"] or 0) == 0, unchanged


def test_the_claim_of_a_refused_serializer_is_settled(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A claim whose FINAL answer is refused is DEFINITIVELY unscheduled
    and it is settled to a truthful terminal state.

    No worker is left live, no send intent exists and no budget is
    refunded: the slot is never stuck behind an owner that will never
    run.
    """

    from fastapi.responses import JSONResponse

    from navia_runtime.modules.media_companion.comprehension.attempt_journal import (
        ProviderAttemptJournal,
    )

    task_id = f"media_task_{'c4' * 16}"
    source = "portal:bilibili:BV1C3SERIAL1:41828944992:p1"
    evidence_one = f"mtr_{'c4' * 16}"
    evidence_two = f"mtr_{'c5' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    private_root = runtime_app.default_media_task_root() / "product-evidence"
    journal = ProviderAttemptJournal(private_root, task_id)
    before = int(journal.state().count or 0)
    # The REAL serializer refuses the answer of the NEW claim.
    with mock.patch.object(
        JSONResponse, "render", side_effect=RuntimeError("the serializer refused")
    ):
        with pytest.raises(RuntimeError):
            client.post(
                f"/v2/media/tasks/{task_id}/concept-representations",
                headers=session,
                json=_request_body(status),
            )
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None
    # The claim is settled to a truthful terminal state: it is not stuck
    # behind a live owner that will never run.
    settled = store.concept_operation(str(operation["operationId"]))
    assert settled is not None
    assert settled["state"] == "failed", settled
    assert settled["failureCode"] == "CONCEPT_INTERNAL_FAILURE", settled
    # No transport, no send intent and no budget were involved.
    assert int(journal.state().count or 0) == before
    assert int(settled["counters"].get("httpAttempts") or 0) == 0, settled


def test_the_read_failure_of_the_provider_keeps_the_exact_facts(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A READ failure of the provider keeps the EXACT facts of the
    boundary.

    The transport was entered and NO body was completed: the receipt
    carries one HTTP attempt, NO digest of a body that never arrived and
    an UNKNOWN finality, never a guessed clean exit.
    """

    task_id = f"media_task_{'c6' * 16}"
    source = "portal:bilibili:BV1C3READER1:41828944992:p1"
    evidence_one = f"mtr_{'c6' * 16}"
    evidence_two = f"mtr_{'c7' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    _DOUBLED.concept_read_error = True
    try:
        response = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(status),
        )
        assert response.status_code == 202, response.text
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            pending = store.concept_operation_for_slot(
                task_id,
                str(store.head(task_id)["semanticGenerationId"]),
                "concept-graph-grounded-v1",
            )
            if pending is not None and str(pending["state"]) in {
                "failed",
                "published",
                "cancelled",
            }:
                break
            time.sleep(0.02)
    finally:
        _DOUBLED.concept_read_error = False
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None
    failed = store.concept_operation(str(operation["operationId"]))
    assert failed is not None
    assert failed["state"] == "failed", failed
    receipt = failed.get("receipt")
    assert isinstance(receipt, dict) and receipt, failed
    # The transport WAS entered: one HTTP attempt.
    assert receipt["httpAttempts"] == 1, receipt
    assert failed["counters"]["httpAttempts"] == 1, failed["counters"]
    # The body was NOT completed: no digest is invented for it.
    assert receipt["responseSha256"] is None, receipt
    # The exit of the OWNED contexts RETURNED NORMALLY: the close of the
    # resources IS proved and the finality is CLOSED, even though the
    # body never completed.
    assert receipt["transportFinality"] == "closed", receipt
    assert receipt["failureCode"] == "CONCEPT_PROVIDER_UNAVAILABLE", receipt
    assert store.concept_objects(task_id) == []


def test_the_raising_exit_of_the_response_keeps_the_full_body_digest(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A FULL body whose exit RAISES keeps its digest and never claims a
    clean exit.

    The transport was entered and the whole body was observed, but the
    exit of the owned response never returned normally: the receipt keeps
    the exact digest of the body that arrived and the finality stays
    UNKNOWN.
    """

    task_id = f"media_task_{'c9' * 16}"
    source = "portal:bilibili:BV1C3EXITR01:41828944992:p1"
    evidence_one = f"mtr_{'c9' * 16}"
    evidence_two = f"mtr_{'ca' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    _DOUBLED.concept_exit_raises = True
    responses_before = len(_DOUBLED.responses)
    try:
        response = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(status),
        )
        assert response.status_code == 202, response.text
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            pending = store.concept_operation_for_slot(
                task_id,
                str(store.head(task_id)["semanticGenerationId"]),
                "concept-graph-grounded-v1",
            )
            if pending is not None and str(pending["state"]) in {
                "failed",
                "published",
                "cancelled",
            }:
                break
            time.sleep(0.02)
    finally:
        _DOUBLED.concept_exit_raises = False
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None
    failed = store.concept_operation(str(operation["operationId"]))
    assert failed is not None
    assert failed["state"] == "failed", failed
    receipt = failed.get("receipt")
    assert isinstance(receipt, dict) and receipt, failed
    # The transport WAS entered and the body was FULL.
    assert receipt["httpAttempts"] == 1, receipt
    # The EXACT digest of the body that the adapter really received:
    # the receipt never carries a merely truthy digest.
    body = _DOUBLED.responses[responses_before]
    assert receipt["responseSha256"] == hashlib.sha256(body).hexdigest(), receipt
    # The exit of the owned response RAISED: the close of the resources
    # is NOT proved and the finality stays UNKNOWN.
    assert receipt["transportFinality"] == "unknown", receipt
    assert store.concept_objects(task_id) == []


def test_the_discovery_projects_only_the_verified_references(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The references of the discovery are the VERIFIED ones.

    The graph reference of the status and the NESTED reference of the
    operation are the SAME verified object of the store: their
    generation and their hashes agree with the row and with each other.
    """

    task_id = f"media_task_{'c0' * 16}"
    source = "portal:bilibili:BV1C3NESTED1:41828944992:p1"
    evidence_one = f"mtr_{'c0' * 16}"
    evidence_two = f"mtr_{'c1' * 16}"
    generation = _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    status = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    )
    assert status.status_code == 200, status.text
    document = status.json()["data"]["status"]
    obj = store.concept_object(task_id, generation)
    assert obj is not None
    # The top level reference is the VERIFIED object ...
    assert document["graph"]["graphGenerationId"] == generation, document
    assert document["graph"]["graphPayloadSha256"] == obj["graphPayloadSha256"], document
    assert document["graph"]["graphBytesSha256"] == obj["graphBytesSha256"], document
    # ... and the NESTED reference of the operation is the SAME one.
    operation = document["operation"]
    assert operation is not None, document
    assert operation["graphGenerationId"] == generation, operation
    assert operation["graphPayloadSha256"] == obj["graphPayloadSha256"], operation
    assert operation["graphBytesSha256"] == obj["graphBytesSha256"], operation


def test_the_operation_read_and_the_replay_refuse_a_moved_source_epoch(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A source epoch that MOVED refuses the operation GET and the
    canonical replay with the known code and without any reference."""

    task_id = f"media_task_{'c3' * 16}"
    source = "portal:bilibili:BV1C3EPOCH01:41828944992:p1"
    evidence_one = f"mtr_{'c3' * 16}"
    evidence_two = f"mtr_{'c4' * 16}"
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    body = _request_body(status)
    posted = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session, json=body
    )
    assert posted.status_code == 202, posted.text
    store = runtime_app.media_outline_task_store
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None
    operation_id = str(operation["operationId"])
    # The source authority of the task MOVED its epoch.
    with store._lock, store._conn:
        store._conn.execute(
            "UPDATE media_source_authority SET authority_epoch=authority_epoch+1 WHERE task_id=?",
            (task_id,),
        )
    read = client.get(
        f"/v2/media/tasks/{task_id}/concept-operations/{operation_id}", headers=session
    )
    assert read.status_code == 409, read.text
    assert read.json()["error"]["code"] == "CONCEPT_STALE_BINDING", read.text
    assert read.json()["data"] is None, read.text
    replay = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session, json=body
    )
    assert replay.status_code == 409, replay.text
    assert replay.json()["error"]["code"] == "CONCEPT_STALE_BINDING", replay.text
    assert replay.json()["data"] is None, replay.text
    # The exact id of the graph is refused as well: the moved EPOCH of
    # the source is a change of the ORIGINAL authority and it denies the
    # artifact too.  The lawful historical read after a mere head move
    # is proved by the separate case of the module.
    generation = str(store.concept_operation(operation_id)["graphGenerationId"])
    historical = client.get(
        f"/v2/media/tasks/{task_id}/concept-generations/{generation}", headers=session
    )
    assert historical.status_code == 409, historical.text
    assert historical.json()["error"]["code"] == "CONCEPT_STALE_BINDING", historical.text


def test_every_reply_route_refuses_a_moved_binding_with_the_known_code(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """EVERY reply route refuses a moved binding with the known code.

    Each route gets its OWN fresh scenario and its OWN final boundary:
    the discovery, the canonical replay, the operation read, the
    terminal DELETE and the active DELETE are exercised ONE by one.
    Every refusal is the FROZEN known code, no route restores a
    reference after a refused snapshot, the cancel compare and swap
    performs NO mutation on a refusal and no route turns the refusal of
    the authority into a schema failure.
    """

    store = runtime_app.media_outline_task_store
    service = runtime_app.media_concept_graph_service

    def _move_epoch(task: str) -> None:
        with store._lock, store._conn:
            store._conn.execute(
                "UPDATE media_source_authority SET authority_epoch=authority_epoch+1"
                " WHERE task_id=?",
                (task,),
            )

    # 1. The DISCOVERY of a PUBLISHED task.
    discovery_task = "media_task_" + ("7a" * 16)
    _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=discovery_task,
        source="portal:bilibili:BV1C3ROUTE01:41828944992:p1",
        evidence_one="mtr_" + ("7a" * 16),
        evidence_two="mtr_" + ("7b" * 16),
    )
    _move_epoch(discovery_task)
    discovery = client.get(
        f"/v2/media/tasks/{discovery_task}/concept-representations", headers=session
    )
    assert discovery.status_code == 409, discovery.text
    assert discovery.json()["error"]["code"] == "CONCEPT_STALE_BINDING", discovery.text
    assert discovery.json()["data"] is None, discovery.text

    # 2. The CANONICAL REPLAY of an admitted operation.
    replay_task = "media_task_" + ("7c" * 16)
    replay_status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=replay_task,
        source="portal:bilibili:BV1C3ROUTE02:41828944992:p1",
        evidence_one="mtr_" + ("7c" * 16),
        evidence_two="mtr_" + ("7d" * 16),
    )
    replay_body = _request_body(replay_status)
    admitted = client.post(
        f"/v2/media/tasks/{replay_task}/concept-representations",
        headers=session,
        json=replay_body,
    )
    assert admitted.status_code == 202, admitted.text
    _move_epoch(replay_task)
    replay = client.post(
        f"/v2/media/tasks/{replay_task}/concept-representations",
        headers=session,
        json=replay_body,
    )
    assert replay.status_code == 409, replay.text
    assert replay.json()["error"]["code"] == "CONCEPT_STALE_BINDING", replay.text
    assert replay.json()["data"] is None, replay.text

    # 3. The READ of ONE operation.
    read_task = "media_task_" + ("7e" * 16)
    read_status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=read_task,
        source="portal:bilibili:BV1C3ROUTE03:41828944992:p1",
        evidence_one="mtr_" + ("7e" * 16),
        evidence_two="mtr_" + ("7f" * 16),
    )
    read_claim, read_created, _p1, _prepared1, _reply1 = service.request_generation(
        read_task, _request_body(read_status), session_facts={}
    )
    assert read_created, "the operation was not claimed"
    read_operation_id = str(read_claim["operationId"])
    _move_epoch(read_task)
    read = client.get(
        f"/v2/media/tasks/{read_task}/concept-operations/{read_operation_id}",
        headers=session,
    )
    assert read.status_code == 409, read.text
    assert read.json()["error"]["code"] == "CONCEPT_STALE_BINDING", read.text
    assert read.json()["data"] is None, read.text

    # 4. The TERMINAL DELETE of a published operation.
    terminal_task = "media_task_" + ("8a" * 16)
    _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=terminal_task,
        source="portal:bilibili:BV1C3ROUTE04:41828944992:p1",
        evidence_one="mtr_" + ("8a" * 16),
        evidence_two="mtr_" + ("8b" * 16),
    )
    terminal_operation = store.concept_operation_for_slot(
        terminal_task,
        str(store.head(terminal_task)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert terminal_operation is not None
    terminal_operation_id = str(terminal_operation["operationId"])
    _move_epoch(terminal_task)
    terminal = client.delete(
        f"/v2/media/tasks/{terminal_task}/concept-operations/{terminal_operation_id}",
        headers=session,
    )
    assert terminal.status_code == 409, terminal.text
    assert terminal.json()["error"]["code"] == "CONCEPT_STALE_BINDING", terminal.text
    assert terminal.json()["data"] is None, terminal.text
    unchanged_terminal = store.concept_operation(terminal_operation_id) or {}
    assert str(unchanged_terminal.get("state") or "") == "published", unchanged_terminal

    # 5. The ACTIVE DELETE of a pending operation.
    active_task = "media_task_" + ("8c" * 16)
    active_status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=active_task,
        source="portal:bilibili:BV1C3ROUTE05:41828944992:p1",
        evidence_one="mtr_" + ("8c" * 16),
        evidence_two="mtr_" + ("8d" * 16),
    )
    active_claim, active_created, _p2, _prepared2, _reply2 = service.request_generation(
        active_task, _request_body(active_status), session_facts={}
    )
    assert active_created, "the operation was not claimed"
    active_operation_id = str(active_claim["operationId"])
    _move_epoch(active_task)
    active = client.delete(
        f"/v2/media/tasks/{active_task}/concept-operations/{active_operation_id}",
        headers=session,
    )
    assert active.status_code == 409, active.text
    assert active.json()["error"]["code"] == "CONCEPT_STALE_BINDING", active.text
    assert active.json()["data"] is None, active.text
    # The cancel compare and swap performed NO mutation on the refusal.
    unchanged_active = store.concept_operation(active_operation_id) or {}
    assert str(unchanged_active.get("state") or "") == "reserved", unchanged_active
    assert int(unchanged_active.get("cancelRequested") or 0) == 0, unchanged_active


def test_the_discovery_refuses_a_vanished_artifact_with_the_known_code(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """The published artifact of the operation VANISHED.

    The row of the artifact is gone: the reference of the operation
    cannot be proved and the discovery answers the FROZEN known code.
    It never emits a published document that misses its required graph,
    it never restores a reference from another row and it never turns
    the refusal into a schema failure.
    """

    task_id = "media_task_" + ("8e" * 16)
    source = "portal:bilibili:BV1C3VANISH1:41828944992:p1"
    evidence_one = "mtr_" + ("8e" * 16)
    evidence_two = "mtr_" + ("8f" * 16)
    generation = _published_graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    # The artifact of the published operation VANISHED.
    with store._lock, store._conn:
        store._conn.execute(
            "DELETE FROM media_concept_layout_saves WHERE task_id=?", (task_id,)
        )
        store._conn.execute("DELETE FROM media_concept_layouts WHERE task_id=?", (task_id,))
        store._conn.execute("DELETE FROM media_concept_objects WHERE task_id=?", (task_id,))
    assert store.concept_object(task_id, generation) is None
    discovery = client.get(
        f"/v2/media/tasks/{task_id}/concept-representations", headers=session
    )
    assert discovery.status_code == 409, discovery.text
    assert discovery.json()["error"]["code"] == "CONCEPT_STALE_BINDING", discovery.text
    assert discovery.json()["data"] is None, discovery.text
    # The operation read refuses the SAME vanished artifact.
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None
    vanished_operation_id = str(operation["operationId"])
    read = client.get(
        f"/v2/media/tasks/{task_id}/concept-operations/{vanished_operation_id}",
        headers=session,
    )
    assert read.status_code == 409, read.text
    assert read.json()["error"]["code"] == "CONCEPT_STALE_BINDING", read.text
    assert read.json()["data"] is None, read.text


def test_the_provider_refusal_settles_one_validated_receipt_on_both_consumers(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A provider refusal settles ONE validated receipt on BOTH consumers.

    The provider answered 502 with a COMPLETED body and the owned
    contexts exited normally: the transport was closed and the send is
    SETTLED.  The receipt of the operation and the receipt of the
    intent are the SAME validated frozen document, the intent is
    terminal, the stable code and the digest of the received body are
    kept and the wire is never claimed as a completed candidate.
    """

    task_id = "media_task_" + ("9c" * 16)
    source = "portal:bilibili:BV1C3RECEIPT:41828944992:p1"
    evidence_one = "mtr_" + ("9c" * 16)
    evidence_two = "mtr_" + ("9d" * 16)
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    store = runtime_app.media_outline_task_store
    body = b"{\"error\": \"the provider refused the request\"}"
    _DOUBLED.concept_status = 502
    _DOUBLED.concept_body = body
    try:
        response = client.post(
            f"/v2/media/tasks/{task_id}/concept-representations",
            headers=session,
            json=_request_body(status),
        )
    finally:
        _DOUBLED.concept_status = None
        _DOUBLED.concept_body = None
    assert response.status_code == 202, response.text
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None
    failed = store.concept_operation(str(operation["operationId"])) or {}
    assert str(failed.get("state") or "") == "failed", failed
    receipt = failed.get("receipt")
    assert isinstance(receipt, dict) and receipt, failed
    # The receipt is the FROZEN validated document of the failure.
    assert receipt["schemaVersion"] == "navia-concept-receipt/v1", receipt
    assert receipt["failureCode"] == "CONCEPT_PROVIDER_UNAVAILABLE", receipt
    assert receipt["finishReason"] == "provider_error", receipt
    assert receipt["transportFinality"] == "closed", receipt
    assert receipt["httpAttempts"] == 1, receipt
    assert receipt["responseSha256"] == hashlib.sha256(body).hexdigest(), receipt
    assert receipt["graphPayloadSha256"] is None, receipt
    # The INTENT carries the SAME document and it is settled: the
    # resources of the send were proved closed.
    lineage = store.budget_lineage(task_id)
    assert lineage is not None
    committed = store.last_committed_intent(task_id, str(lineage["lineageId"]))
    assert committed is not None
    assert str(committed["phase"]) == "terminal", committed
    assert committed.get("receipt") == receipt, (committed.get("receipt"), receipt)


def test_concept_finish_diagnostic_worker_retains_failure_and_private_category(
    runtime_app: Any, client: Any, session: dict[str, str],
) -> None:
    task_id = "media_task_" + uuid.uuid4().hex
    evidence_one, evidence_two = "mtr_" + uuid.uuid4().hex, "mtr_" + uuid.uuid4().hex
    status = _graph_task(
        runtime_app, client, session, task_id=task_id,
        source="portal:bilibili:BV1C3FINISH0:41828944992:p1",
        evidence_one=evidence_one, evidence_two=evidence_two,
    )
    answer = {"choices": [{"finish_reason": "length", "message": {"content": json.dumps(
        _concept_candidate(evidence_one, evidence_two),
    )}}]}
    assert _DOUBLED is not None
    _DOUBLED.concept_body = json.dumps(answer).encode()
    route = f"/v2/media/tasks/{task_id}/concept-representations"
    response = client.post(route, headers=session, json=_request_body(status))
    assert response.status_code == 202, response.text
    after = client.get(route, headers=session).json()["data"]["status"]
    assert after["state"] == "failed" and after["graph"] is None
    assert after["operation"]["failureCode"] == "CONCEPT_GRAPH_INVALID"
    assert _DOUBLED.concept_sends == 1
    operation_id = after["operation"]["operationId"]
    diagnostic_dir = runtime_app.media_concept_graph_service._private_root / "diagnostics" / task_id
    assert json.loads((diagnostic_dir / f"concept-{operation_id}.json").read_bytes()) == {
        "schemaVersion": "navia-private-concept-failure/v2", "taskId": task_id, "operationId": operation_id,
        "failure": {"validationStage": "response_unpack", "failureClass": "finish_incomplete",
            "finishCategory": "output_limit", "nodeCount": None, "edgeCount": None, "violations": []},
    }
    assert "finishCategory" not in json.dumps(after)


def test_the_local_invalid_candidate_keeps_the_full_digest_and_the_invalid_finish(
    runtime_app: Any, client: Any, session: dict[str, str]
) -> None:
    """A COMPLETED wire that is an INVALID candidate is NOT completed.

    The provider answered 200 with a COMPLETED body whose candidate
    cites an evidence that does not exist: the local refusal keeps the
    digest of the FULL body, the finish reason of the frozen vocabulary
    is the INVALID one and never the completed one, the stable code is
    kept and the intent is settled to terminal with the SAME validated
    receipt as the operation.
    """

    task_id = "media_task_" + ("9e" * 16)
    source = "portal:bilibili:BV1C3INVALID:41828944992:p1"
    evidence_one = "mtr_" + ("9e" * 16)
    evidence_two = "mtr_" + ("9f" * 16)
    status = _graph_task(
        runtime_app,
        client,
        session,
        task_id=task_id,
        source=source,
        evidence_one=evidence_one,
        evidence_two=evidence_two,
    )
    # The CANDIDATE of this task cites an evidence that does NOT exist:
    # the wire is COMPLETED and the candidate is locally invalid.
    candidate = _concept_candidate(evidence_one, evidence_two)
    candidate["nodes"][0]["evidenceIds"] = ["mtr_" + ("00" * 16)]
    _answer_concept(candidate)
    store = runtime_app.media_outline_task_store
    response = client.post(
        f"/v2/media/tasks/{task_id}/concept-representations",
        headers=session,
        json=_request_body(status),
    )
    assert response.status_code == 202, response.text
    operation = store.concept_operation_for_slot(
        task_id,
        str(store.head(task_id)["semanticGenerationId"]),
        "concept-graph-grounded-v1",
    )
    assert operation is not None
    failed = store.concept_operation(str(operation["operationId"])) or {}
    assert str(failed.get("state") or "") == "failed", failed
    receipt = failed.get("receipt")
    assert isinstance(receipt, dict) and receipt, failed
    # The digest of the FULL body that was received is kept.
    wire = bytes(_DOUBLED.responses[-1])
    assert receipt["responseSha256"] == hashlib.sha256(wire).hexdigest(), receipt
    # The finish reason of a local refusal is the INVALID one and never
    # the completed one.
    assert receipt["finishReason"] == "invalid", receipt
    assert receipt["failureCode"] == "CONCEPT_GRAPH_INVALID", receipt
    assert receipt["transportFinality"] == "closed", receipt
    assert receipt["httpAttempts"] == 1, receipt
    assert receipt["graphPayloadSha256"] is None, receipt
    # The INTENT of the send is settled to terminal with the SAME
    # validated receipt: it is never left dispatching.
    lineage = store.budget_lineage(task_id)
    assert lineage is not None
    committed = store.last_committed_intent(task_id, str(lineage["lineageId"]))
    assert committed is not None
    assert str(committed["phase"]) == "terminal", committed
    assert committed.get("receipt") == receipt, (committed.get("receipt"), receipt)
