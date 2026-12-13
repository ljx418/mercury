#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { PREVIEW_CONTROL_PHASE_FD, PREVIEW_CONTROL_PHASES, writePublicPreviewTerminal,
  removeExactOwnedRoot, resolveRepositoryFile, ownedPtyControllerParent, PREVIEW_BRIDGE_PLAN_ENV } from "./bounded_human_preview_operation.mjs";
import { previewHandoffMatches, PREVIEW_HANDOFF_FD } from "./lib/preview_operation_custody.mjs";
import { isV76StandingSuccessor, requiresOwnedPreviewPty } from "./lib/preview_attribution_draft.mjs";
import { adoptDesktopPreviewStage, commitDesktopPreviewDelivery, discardDesktopPreviewDelivery } from "./lib/preview_desktop_delivery.mjs";

const entry = fileURLToPath(import.meta.url);
const operator = path.join(path.dirname(entry), "bounded_human_preview_operation.mjs");
const repoRoot = path.resolve(path.dirname(entry), "../..");
export const BRIDGE_WORKER_ARG = "--supervisor";

// EOF belongs to the controller. Only the retained operator handle is
// disconnected. Its existing watchdog remains the only active-phase stopper.
export function supervisePreviewOperator({ controller, child, output = () => {}, diagnostic = () => {},
  onRelease = () => {}, captureAfterRelease = false }) {
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    onRelease();
    if (child.connected) child.disconnect();
  };
  controller.once("end", release);
  controller.once("error", release);
  controller.resume();
  if (controller.readableEnded || controller.destroyed) release();
  child.stdout?.on("data", chunk => { if (!released || captureAfterRelease) output(chunk); });
  child.stderr?.on("data", chunk => { if (!released) diagnostic(chunk); });
  return new Promise(resolve => {
    const finish = result => {
      controller.removeListener("end", release);
      controller.removeListener("error", release);
      controller.pause();
      resolve(result);
    };
    child.on("error", () => {
      if (!Number.isInteger(child.pid)) finish({ exitObserved: false, code: null, signal: null });
    });
    child.once("exit", (code, signal) => finish({ exitObserved: true, code, signal }));
  });
}

function relayTo(stream) {
  let available = true;
  stream.on("error", () => { available = false; });
  return bytes => { if (available) stream.write(bytes); };
}

export async function forwardPreviewControl({ terminal, child, output = () => {}, diagnostic = () => {} }) {
  let released = false;
  const release = () => {
    if (!released) { released = true; child.stdin.end(); }
  };
  terminal.stdin.once("end", release);
  terminal.stdin.once("error", release);
  child.stdin.on("error", () => {});
  const signals = ["SIGHUP", "SIGINT", "SIGTERM"];
  for (const signal of signals) terminal.once(signal, release);
  terminal.stdin.resume();
  if (terminal.stdin.readableEnded || terminal.stdin.destroyed) release();
  child.stdout.on("data", chunk => { if (!released) output(chunk); });
  child.stderr.on("data", chunk => { if (!released) diagnostic(chunk); });
  try {
    return await new Promise(resolve => {
      child.on("error", () => { if (!Number.isInteger(child.pid)) resolve(1); });
      child.once("exit", (code, signal) => resolve(signal ? 1 : code));
    });
  } finally {
    terminal.stdin.removeListener("end", release);
    terminal.stdin.removeListener("error", release);
    for (const signal of signals) terminal.removeListener(signal, release);
    terminal.stdin.pause();
    child.stdin.destroy();
    await drainUntilClosed([child.stdout, child.stderr]);
  }
}

function readActiveOperation() {
  try {
    const control = JSON.parse(fs.readFileSync(path.join(repoRoot, "docs/active/project/design/v3-execution-control.json")));
    const gate = control.nextClaudeCodeGate;
    if (gate?.status !== "bounded_preview_operation" || gate.visibleActionAllowed !== true) return null;
    const file = resolveRepositoryFile(repoRoot, gate.operationPlanPath);
    const bytes = fs.readFileSync(file);
    if (createHash("sha256").update(bytes).digest("hex") !== gate.operationPlanSha256) return null;
    const operation = JSON.parse(bytes).previewOperation;
    return operation?.runId === gate.operationRunId && operation?.authorizationId === gate.operationAuthorizationId
      ? { ...operation, boundPlanSha256: gate.operationPlanSha256 } : null;
  } catch { return null; }
}

function collectHandoff(stream) {
  let text = "";
  let malformed = false;
  stream.setEncoding("utf8").on("data", chunk => {
    if (malformed) return;
    text += chunk;
    if (Buffer.byteLength(text) > 2048) { malformed = true; text = ""; }
  });
  return () => {
    if (malformed || !text.endsWith("\n")) return null;
    try { return JSON.parse(text); } catch { return null; }
  };
}

export function collectPreviewControlPhase(stream, runId) {
  let buffer = "", phase = null, rejected = false;
  stream.setEncoding("utf8").on("data", chunk => {
    if (rejected) return;
    buffer += chunk;
    if (Buffer.byteLength(buffer) > 2048) { rejected = true; return; }
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      try {
        const event = JSON.parse(line);
        const order = PREVIEW_CONTROL_PHASES.indexOf(event.phase);
        if (event.runId !== runId || Object.keys(event).length !== 2
            || order <= PREVIEW_CONTROL_PHASES.indexOf(phase)) { rejected = true; return; }
        phase = event.phase;
      } catch { rejected = true; return; }
    }
  });
  return () => rejected || buffer ? null : phase;
}

export function publishPreviewControllerExit({ repositoryRoot, runId, phase, result, removed, standing = null }) {
  if (!/^gc-b6b-[0-9]{8}T[0-9]{6}Z$/.test(runId ?? "")) return false;
  const base = path.join(repositoryRoot, "docs/active/project/evidence/v3_media_companion/v3-completion");
  const location = path.join(base, `hpreview-controller-${runId}`);
  try {
    if (fs.realpathSync(base) !== base) return false;
    const observed = result.exitObserved === true;
    const lastPhase = PREVIEW_CONTROL_PHASES.includes(phase) ? phase : null;
    const record = { schemaVersion: "navia-hpreview-supervisor-exit/v1", runId, lastPhase,
      reason: !observed ? "operator_exit_unobserved"
        : result.signal ? "operator_signaled" : result.code === 0 ? "operator_exit_zero"
          : lastPhase && PREVIEW_CONTROL_PHASES.indexOf(lastPhase) < PREVIEW_CONTROL_PHASES.indexOf("preflight_child_owned")
            ? "operator_nonzero_before_recorded_preflight_child" : "operator_exit_nonzero",
      operatorExitObserved: observed, exitCode: observed && Number.isInteger(result.code) ? result.code : null,
      custodyDisposal: removed === true ? "removed_by_bridge" : removed === false ? "bridge_removal_unproved" : "no_bridge_disposal",
      productTerminal: false, stagePass: false };
    if (standing !== null) {
      if (!/^[a-f0-9]{64}$/.test(standing.planSha256 ?? "") || typeof standing.rootAbsent !== "boolean") return false;
      Object.assign(record, { schemaVersion: "navia-hpreview-supervisor-exit/v2",
        planSha256: standing.planSha256, rootAbsent: standing.rootAbsent, finishedAtUtc: new Date().toISOString() });
    }
    fs.mkdirSync(location, { mode: 0o700 });
    const file = path.join(location, "controller-exit.json");
    const payload = `${JSON.stringify(record, null, 2)}\n`;
    fs.writeFileSync(file, payload,
      { mode: 0o600, flag: "wx" });
    return fs.readFileSync(file, "utf8") === payload;
  } catch { return false; }
}

export function collectStandingPreviewDelivery({ operation, output, desktopRoot,
  publish = terminal => writePublicPreviewTerminal(terminal, { repositoryRoot: repoRoot }) }) {
  const max = 128 * 1024;
  let buffer = Buffer.alloc(0), terminal = null, invalid = false;
  return {
    push(chunk) {
      if (invalid) return;
      if (buffer.length + chunk.length > max) { invalid = true; return; }
      buffer = Buffer.concat([buffer, chunk]);
      for (let end; (end = buffer.indexOf(10)) !== -1;) {
        const line = buffer.subarray(0, end + 1);
        buffer = buffer.subarray(end + 1);
        try {
          const value = JSON.parse(line);
          if (terminal || value?.runId !== operation.runId) { invalid = true; return; }
          if (value.event === "H_PREVIEW_WINDOW_OPEN") output(line);
          else terminal = value;
        } catch { invalid = true; return; }
      }
    },
    finish({ result, recorded, rootAbsent, controllerReleased = false }) {
      const exit = result.exitObserved && !result.signal && Number.isInteger(result.code) ? result.code : 1;
      if (!terminal) return exit === 0 ? 1 : exit;
      const { desktopStage, pendingTerminal, ...safeTerminal } = terminal;
      const mustCommit = isV76StandingSuccessor(operation);
      const pending = mustCommit && desktopStage ? adoptDesktopPreviewStage({ stage: desktopStage,
        runId: operation.runId, desktopRoot }) : null;
      const boundTerminal = (row, ready) => row?.runId === operation.runId && row.planSha256 === operation.boundPlanSha256
        && row.operationSucceeded === ready && row.previewReadyObserved === ready;
      const eligible = !invalid && buffer.length === 0 && exit === 0 && recorded && rootAbsent && !controllerReleased
          && terminal.planSha256 === operation.boundPlanSha256
          && terminal.exitCode === 0
          && terminal.ok === true && terminal.previewReady === true && terminal.cleanupOk === true
          && (mustCommit ? boundTerminal(pendingTerminal?.success, true) && boundTerminal(pendingTerminal?.refusal, false)
            : terminal.publicTerminalWritten === true && terminal.desktopDelivery?.complete === true);
      if (eligible) {
        if (!mustCommit) {
          output(`${JSON.stringify(safeTerminal)}\n`);
          return 0;
        }
        if (commitDesktopPreviewDelivery(pending)) {
          const written = publish(pendingTerminal.success);
          if (written.ok) {
            output(`${JSON.stringify({ ...safeTerminal, desktopDelivery: pending,
              publicTerminalWritten: true, publicTerminalSha256: written.terminalSha256 })}\n`);
            return 0;
          }
        }
      }
      const rollbackOk = desktopStage ? pending !== null && discardDesktopPreviewDelivery(pending) : null;
      const refusal = mustCommit && boundTerminal(pendingTerminal?.refusal, false) ? publish(pendingTerminal.refusal) : null;
      output(`${JSON.stringify({ ...safeTerminal, ok: false, exitCode: 1, previewReady: false, desktopDelivery: null,
        ...(desktopStage ? { desktopRollbackOk: rollbackOk } : {}),
        ...(refusal ? { publicTerminalWritten: refusal.ok, publicTerminalSha256: refusal.terminalSha256 ?? null } : {}),
        ...(terminal.preview ? { preview: { ...terminal.preview, ready: false } } : {}),
        ...(!recorded || !rootAbsent || invalid || buffer.length || exit === 0
          ? { failureCode: "HPREVIEW_CONTROLLER_DELIVERY_UNPROVED" } : {}),
      })}\n`);
      return 1;
    },
  };
}

async function drainUntilClosed(streams) {
  let timer;
  try {
    await Promise.race([Promise.all(streams.map(stream => new Promise(resolve => {
      if (stream.readableEnded || stream.destroyed) resolve();
      else { stream.once("end", resolve); stream.once("close", resolve); }
    }))), new Promise(resolve => { timer = setTimeout(resolve, 250); })]);
  } finally {
    clearTimeout(timer);
    for (const stream of streams) stream.destroy();
  }
}

export function disposePreviewHandoff(handoff, facts, now = () => Date.now(), fsImpl = fs) {
  const directory = previewHandoffMatches(handoff, { ...facts, now: now() });
  if (!directory) return null;
  return removeExactOwnedRoot(directory, handoff.rootIdentity, {
    // Ownership has already been relinquished. Do not move the last known
    // location again: if removal fails the custody receipt remains usable.
    fsImpl, alreadyQuarantined: true,
    beforeRemoval: () => now() < Date.parse(facts.operation.deleteByUtc),
  });
}

async function main(argv) {
  const supervisor = argv[0] === BRIDGE_WORKER_ARG;
  const root = supervisor ? argv[1] : argv[0];
  if (argv.length !== (supervisor ? 2 : 1) || !root?.startsWith("--owned-root=")) return 2;
  const operation = readActiveOperation();
  const requiresPty = requiresOwnedPreviewPty(operation);
  const inheritedPlan = supervisor ? process.env[PREVIEW_BRIDGE_PLAN_ENV] : undefined;
  if ((inheritedPlan && (!requiresPty || inheritedPlan !== operation.boundPlanSha256))
      || (requiresPty && (supervisor ? inheritedPlan !== operation.boundPlanSha256
        || !ownedPtyControllerParent(process.ppid, root, { bridge: entry }) : process.stdin.isTTY !== true))) {
    process.stderr.write("HPREVIEW_OWNED_PTY_REQUIRED\n");
    return 2;
  }
  if (supervisor) {
    const child = spawn(process.execPath, [operator, root], {
      detached: true, stdio: ["ignore", "pipe", "pipe", "ipc", "pipe", "pipe"],
    });
    const handoffStream = child.stdio[PREVIEW_HANDOFF_FD];
    const handoff = collectHandoff(handoffStream);
    const phaseStream = child.stdio[PREVIEW_CONTROL_PHASE_FD];
    const lastPhase = collectPreviewControlPhase(phaseStream, operation?.runId);
    const output = relayTo(process.stdout);
    let controllerReleased = false;
    const delivery = operation?.standingAttempt && operation.desktopDelivery
      ? collectStandingPreviewDelivery({ operation, output: chunk => { if (!controllerReleased) output(chunk); } }) : null;
    const result = await supervisePreviewOperator({ controller: process.stdin, child,
      output: delivery?.push ?? output, diagnostic: relayTo(process.stderr),
      captureAfterRelease: isV76StandingSuccessor(operation), onRelease: () => { controllerReleased = true; } });
    await drainUntilClosed([child.stdout, child.stderr, handoffStream, phaseStream]);
    const ownedRoot = root.slice("--owned-root=".length);
    const removed = disposePreviewHandoff(handoff(), {
      root: ownedRoot, operation, childPid: child.pid, exitObserved: result.exitObserved,
    });
    if (removed !== null) {
      relayTo(process.stdout)(`${JSON.stringify({ event: "H_PREVIEW_BRIDGE_DISPOSAL",
        runId: operation.runId, operatorExitObserved: true, removed })}\n`);
    }
    let standing = null;
    if (operation?.standingAttempt) {
      const absent = file => {
        try { fs.lstatSync(file); return false; } catch (error) { return error?.code === "ENOENT"; }
      };
      const tombstone = path.join(path.dirname(ownedRoot),
        `.${path.basename(ownedRoot)}.cleanup-${createHash("sha256").update(operation.runId).digest("hex")}`);
      const rootAbsent = absent(ownedRoot) && absent(tombstone);
      standing = { planSha256: operation.boundPlanSha256, rootAbsent };
    }
    const recorded = operation && publishPreviewControllerExit({ repositoryRoot: repoRoot, runId: operation.runId,
      phase: lastPhase(), result, removed, standing });
    if (operation && !recorded) {
      relayTo(process.stderr)("HPREVIEW_CONTROLLER_EXIT_RECORD_UNAVAILABLE\n");
    }
    process.stdin.destroy();
    return delivery ? delivery.finish({ result, recorded: recorded === true, controllerReleased,
      rootAbsent: standing.rootAbsent && removed !== false })
      : result.exitObserved && !result.signal ? result.code : 1;
  }
  const child = spawn(process.execPath, [entry, BRIDGE_WORKER_ARG, root], {
    detached: true, stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env, [PREVIEW_BRIDGE_PLAN_ENV]: requiresPty ? operation.boundPlanSha256 : "" },
  });
  const result = await forwardPreviewControl({ terminal: process, child,
    output: relayTo(process.stdout), diagnostic: relayTo(process.stderr) });
  process.stdin.destroy();
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === entry) {
  process.exitCode = await main(process.argv.slice(2));
}
