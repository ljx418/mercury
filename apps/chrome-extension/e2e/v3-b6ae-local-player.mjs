/**
 * GC-B6AE-C (F3 / T24): the exact display target through a REAL local player.
 *
 * The proof is end to end and offline:
 *
 *   1. a synthetic video is AUTHORED with an independent frame fact per frame;
 *   2. it is served over loopback from an owned temporary root;
 *   3. an OWNED headless browser (muted, no window) plays it;
 *   4. the production controller sends the source-bound target through the
 *      production content bridge and portal adapter;
 *   5. the adapter seeks the player and the PRESENTED frame is
 *      read back with requestVideoFrameCallback and a canvas readback;
 *   6. the presented pixels are compared with the AUTHORED fixture facts.
 *
 * A mocked currentTime, a dispatched command or an old receipt cannot
 * discharge this proof: the pixels come from the real decoder of the real
 * player, and the timing comes from the real presented frame.
 *
 * Nothing outside the owned temporary root is written, read or left behind.
 */

import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXTENSION_ROOT = path.resolve(HERE, "..");

/** The frame facts of the authored clip: a distinct grey per frame. */
const FPS = 10;
const WIDTH = 64;
const HEIGHT = 48;
/**
 * The exact greys of the authored frames.
 *
 * The clip is a LIMITED RANGE BT.709 clip, so the greys are chosen among
 * the FIXED POINTS of the limited range round trip: the encoder writes
 * Y = round(16 + 219*g/255) and the player reads exactly g back.  The
 * expectation is therefore the AUTHORED value, never a decoded one.
 */
const FRAME_GREYS = [0, 20, 40, 61, 82, 102, 122, 142, 162, 182];
/** The probe point of every frame: the centre, far away from every edge. */
const PROBE = { x: 32, y: 24 };
/** The chapter window the target must belong to. */
const WINDOW = { startMs: 0, endMs: 1000 };
const BVID = "BV1ZpYd66ELP";
const CID = "41828944992";
const PORTAL_HREF = `https://www.bilibili.com/video/${BVID}`;
const SOURCE = `portal:bilibili:${BVID}:${CID}:p1`;

// Used in the fixture document before any diagnostic data crosses to Node.
export function projectPlayerTrace(message, response = null) {
  const request = { type: message.type };
  if (message.seconds !== undefined) request.seconds = message.seconds;
  if (message.expectedSourceIdentity !== undefined) request.expectedSourceIdentity = message.expectedSourceIdentity;
  if (!response) return { message: request, response: null };
  if (!response.ok) {
    return { message: request, response: { ok: false, failureCode: response.failureCode } };
  }
  const { currentTimeSeconds, durationSeconds, paused, observedAt } = response.value;
  const playback = { currentTimeSeconds, durationSeconds, paused, observedAt };
  let value = playback;
  if (message.type === "navia.media.collectPageContext") {
    const { platform, adapterId, adapterRevision, canonicalUrl, mediaId, playbackUnitId, part, title, author, transcriptAvailability } = response.value;
    value = {
      ...playback, platform, adapterId, adapterRevision, canonicalUrl, mediaId, playbackUnitId,
      part: { id: part.id, index: part.index, count: part.count, label: part.label }, title, author, transcriptAvailability,
    };
  }
  return { message: request, response: { ok: true, adapterId: response.adapterId, value } };
}

function fail(message) {
  throw new Error(message);
}

function resolveEsbuild() {
  const pnpm = path.join(EXTENSION_ROOT, "node_modules", ".pnpm");
  const direct = path.join(EXTENSION_ROOT, "node_modules", "esbuild");
  if (fs.existsSync(direct)) return direct;
  if (!fs.existsSync(pnpm)) fail("the extension has no installed esbuild");
  const entry = fs.readdirSync(pnpm).find((name) => name.startsWith("esbuild@"));
  if (!entry) fail("the extension has no installed esbuild");
  return path.join(pnpm, entry, "node_modules", "esbuild");
}

/** Bundle production code without modifying the extension build or sources. */
async function productionPlayerBundle(ownedRoot) {
  const esbuild = await import(pathToFileURL(path.join(resolveEsbuild(), "lib", "main.js")).href);
  const result = await esbuild.build({
    stdin: {
      contents: `
        import { MediaJumpbackController } from "./src/modules/media_companion/product/MediaJumpbackController";
        import { createPageContextMessageHandler } from "./src/contentBridge";
        import * as target from "./src/modules/media_companion/product/mediaDisplayTarget";
        window.production = { MediaJumpbackController, createPageContextMessageHandler, target };
      `,
      resolveDir: EXTENSION_ROOT,
      sourcefile: "owned-player-entry.ts",
      loader: "ts"
    },
    bundle: true,
    format: "iife",
    platform: "browser",
    write: false,
    outfile: path.join(ownedRoot, "production.js"),
    logLevel: "silent"
  });
  const javascript = result.outputFiles.find((file) => file.path.endsWith(".js"));
  if (!javascript) throw new Error("The production player bundle did not emit JavaScript");
  return javascript.text;
}

/** Write one raw PPM frame; the expectation never comes from a decoder. */
function writePpm(file, grey) {
  const header = Buffer.from(`P6\n${WIDTH} ${HEIGHT}\n255\n`, "ascii");
  const body = Buffer.alloc(WIDTH * HEIGHT * 3);
  for (let index = 0; index < WIDTH * HEIGHT; index += 1) {
    body[index * 3] = grey;
    body[index * 3 + 1] = grey;
    body[index * 3 + 2] = grey;
  }
  fs.writeFileSync(file, Buffer.concat([header, body]));
}

function findFfmpeg() {
  const candidates = [process.env.NAVIA_MEDIA_FFMPEG_PATH, "/usr/bin/ffmpeg", "/usr/local/bin/ffmpeg"];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  fail("ffmpeg is required to author the local player fixture");
  return "";
}

/** Author the clip and return its independent frame facts. */
function authorClip(root) {
  const frames = path.join(root, "frames");
  fs.mkdirSync(frames, { recursive: true });
  FRAME_GREYS.forEach((grey, index) => {
    writePpm(path.join(frames, `frame-${String(index).padStart(3, "0")}.ppm`), grey);
  });
  const clip = path.join(root, "clip.webm");
  const completed = spawnSync(
    findFfmpeg(),
    [
      "-hide_banner", "-loglevel", "error", "-y",
      "-framerate", String(FPS),
      "-i", path.join(frames, "frame-%03d.ppm"),
      // A limited range clip of solid greys: the round trip is exact, so the
      // presented pixels are the authored pixels.
      "-color_range", "tv",
      "-color_primaries", "bt709",
      "-color_trc", "bt709",
      "-colorspace", "bt709",
      "-c:v", "libvpx-vp9",
      "-b:v", "0",
      "-crf", "0",
      "-pix_fmt", "yuv420p",
      "-r", String(FPS),
      clip
    ],
    { encoding: "utf8" }
  );
  if (completed.status !== 0) fail(`ffmpeg failed to author the clip: ${completed.stderr}`);
  return {
    path: clip,
    frames: FRAME_GREYS.map((grey, index) => ({
      index,
      grey,
      startMs: Math.round((index * 1000) / FPS),
      endMs: Math.round(((index + 1) * 1000) / FPS)
    }))
  };
}

function buildPlayerPage() {
  return `<!doctype html>
<html lang="zh"><head><meta charset="utf-8"><title>navia local player</title></head>
<body style="margin:0;background:#000">
<video id="v" playsinline preload="auto" muted src="/clip.webm"></video>
<script type="application/json">window.__INITIAL_STATE__ = ${JSON.stringify({
    videoData: {
      bvid: BVID, cid: CID, title: "Owned authored player fixture", owner: { name: "Navia fixture" },
      pages: [{ page: 1, cid: CID, part: "Owned part", duration: 1 }]
    }
  })}</script>
<script>
const projectPlayerTrace = ${projectPlayerTrace.toString()};
window.runProductionSeek = async ({ target, identity, chapter, sourceIdentity, workspaceAuthority, fault = null }) => {
  const video = document.getElementById("v");
  const DEADLINE = Date.now() + 20000;
  const remaining = () => Math.max(0, DEADLINE - Date.now());
  const withDeadline = (promise, milliseconds, label) => new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("the local player timed out waiting for " + label)),
      Math.max(1, milliseconds)
    );
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); }
    );
  });

  if (video.readyState < 2) {
    await withDeadline(new Promise((resolve, reject) => {
      video.addEventListener("loadeddata", resolve, { once: true });
      video.addEventListener("error", () => reject(new Error("the video could not be loaded")), { once: true });
    }), remaining(), "the loaded data");
  }

  video.pause();
  const before = video.currentTime;
  const seconds = window.production.target.rationalToSeconds(target).seconds;
  const original = JSON.stringify({ target, identity, chapter, sourceIdentity });
  const trace = [];
  const authority = structuredClone(workspaceAuthority);
  let workspaceReads = 0;
  const readWorkspace = async () => {
    workspaceReads += 1;
    if (fault === "workspace-refused") throw new Error("owned authority refusal");
    return structuredClone(authority);
  };
  const portalHref = ${JSON.stringify(PORTAL_HREF)};
  // Double only the portal URL and Chrome transport: the real player DOM and
  // media stay on loopback, while the scoped bridge sees an authoritative URL.
  const portalDocument = new Proxy(document, {
    get(target, key) {
      if (key === "location") return { href: portalHref };
      const value = Reflect.get(target, key, target);
      return typeof value === "function" ? value.bind(target) : value;
    }
  });
  const handler = window.production.createPageContextMessageHandler(portalDocument, portalHref);
  // Raw capabilities stay on the transport; the trace receives only projected fields.
  window.chrome = { tabs: {
    query: async () => [{ id: 7, url: portalHref }],
    sendMessage: async (tabId, message) => {
      if (tabId !== 7) throw new Error("unexpected owned tab");
      const entry = projectPlayerTrace(message);
      trace.push(entry);
      if (fault === "missing-player" && message.type === "navia.media.seek") video.remove();
      if ((fault === "source-changed-before-seek" && message.type === "navia.media.seek")
        || (fault === "source-changed-before-observation" && message.type === "navia.media.readPlayback")) {
        const state = document.querySelector('script[type="application/json"]');
        state.textContent = state.textContent.replaceAll("41828944992", "999");
      }
      return withDeadline(new Promise((resolve, reject) => {
        const handled = handler(message, {}, (response) => {
          entry.response = projectPlayerTrace(message, response).response;
          if (fault === "moved-epoch" && message.type === "navia.media.collectPageContext") {
            identity.binding.authorityEpoch += 1;
          }
          if (fault === "moved-runtime-epoch" && message.type === "navia.media.collectPageContext") {
            authority.binding.authorityEpoch += 1;
          }
          resolve(response);
        });
        if (!handled) reject(new Error("production bridge did not handle the message"));
      }), remaining(), "the production bridge");
    }
  } };

  let commandStarted = false;
  let seeked = false;
  let presented = null;
  let observationsBeforeCommand = 0;
  let handle = null;
  let timer = null;
  if (typeof video.requestVideoFrameCallback !== "function") {
    throw new Error("the browser does not report the presented frame");
  }
  const onSeeked = () => { if (commandStarted) seeked = true; };
  video.addEventListener("seeked", onSeeked);
  // Snapshot pixels IN the target frame callback, not after an unrelated
  // callback or an advancing player's later frame. No presented-frame claim
  // is copied into the production command receipt.
  const onFrame = (_now, metadata) => {
    if (!commandStarted) observationsBeforeCommand += 1;
    if (commandStarted && seeked && !video.seeking && Math.abs(metadata.mediaTime - seconds) < 0.000001) {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data;
      const offset = (${PROBE.y} * canvas.width + ${PROBE.x}) * 4;
      let uniform = true;
      for (let at = 0; at < rgba.length; at += 4) {
        if (rgba[at] !== rgba[offset] || rgba[at + 1] !== rgba[offset + 1]
          || rgba[at + 2] !== rgba[offset + 2] || rgba[at + 3] !== 255) uniform = false;
      }
      presented = {
        mediaTime: metadata.mediaTime, presentedFrames: metadata.presentedFrames,
        probe: Array.from(rgba.slice(offset, offset + 3)), uniform,
        size: [canvas.width, canvas.height]
      };
    } else {
      handle = video.requestVideoFrameCallback(onFrame);
    }
  };
  if (fault !== "no-frame-observation") handle = video.requestVideoFrameCallback(onFrame);
  try {
    // Let pre-command callbacks run: they cannot satisfy this observation.
    await withDeadline(new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      remaining(), "the pre-command frame boundary");
    commandStarted = true;
    const receipt = await withDeadline(new window.production.MediaJumpbackController(readWorkspace).seekToDisplayTarget(
      sourceIdentity, target, chapter, "frame", identity
    ), remaining(), "the production controller");
    let observationFailure = null;
    if (receipt.commandAccepted && receipt.observedTimeAvailable) {
      try {
        await withDeadline(new Promise((resolve) => {
          const poll = () => {
            if (presented) resolve();
            else timer = setTimeout(poll, 10);
          };
          poll();
        }), fault === "no-frame-observation" ? 1000 : remaining(), "the target presented frame");
      } catch (error) {
        observationFailure = error.message;
      }
    }
    return {
      receipt, trace, workspaceReads, presented, before, after: video.currentTime, seeked,
      observationsBeforeCommand, observationFailure,
      proofComplete: receipt.targetBound && receipt.commandAccepted && receipt.observedTimeAvailable
        && seeked && presented !== null && observationFailure === null,
      unchanged: original === JSON.stringify({ target, identity, chapter, sourceIdentity }),
      targetSha256: await window.production.target.displaySeekTargetSha256({ ...identity, seekTarget: target })
    };
  } finally {
    if (timer !== null) clearTimeout(timer);
    if (handle !== null) video.cancelVideoFrameCallback(handle);
    video.removeEventListener("seeked", onSeeked);
  }
};
</script>
</body></html>`;
}

async function main() {
  const { chromium } = await import("playwright");
  const ownedRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6ae-local-player-"));
  const profileDir = path.join(ownedRoot, "chrome-profile");
  let context = null;
  let server = null;
  const failures = [];
  const facts = {};
  try {
    const clip = authorClip(ownedRoot);
    const page = buildPlayerPage();
    const production = await productionPlayerBundle(ownedRoot);
    server = http.createServer((request, response) => {
      if (request.url === "/clip.webm") {
        const bytes = fs.readFileSync(clip.path);
        const headers = { "Content-Type": "video/webm", "Accept-Ranges": "bytes" };
        if (request.headers.range) {
          const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range);
          const start = range ? Number(range[1]) : NaN;
          const end = range?.[2] ? Math.min(Number(range[2]), bytes.length - 1) : bytes.length - 1;
          if (!Number.isSafeInteger(start) || start < 0 || start > end) {
            response.writeHead(416, { ...headers, "Content-Range": `bytes */${bytes.length}` });
            response.end();
            return;
          }
          response.writeHead(206, { ...headers, "Content-Range": `bytes ${start}-${end}/${bytes.length}`,
            "Content-Length": end - start + 1 });
          response.end(bytes.subarray(start, end + 1));
          return;
        }
        response.writeHead(200, { ...headers, "Content-Length": bytes.length });
        response.end(bytes);
        return;
      }
      if (request.url === "/production.js") {
        response.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
        response.end(production);
        return;
      }
      if (request.url === "/player") {
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        response.end(page);
        return;
      }
      response.writeHead(404);
      response.end();
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;

    const target = { numerator: "7", denominator: "10" };
    const identity = {
      binding: {
        taskId: "media_task_" + "a".repeat(32),
        taskRevision: 1,
        sourceIdentity: SOURCE,
        sourceBindingId: "00000000-0000-4000-8000-0000000000aa",
        sourceMediaSha256: createHash("sha256").update(fs.readFileSync(clip.path)).digest("hex"),
        dependencyGeneration: "depgen_" + "c".repeat(64),
        semanticGenerationId: "00000000-0000-4000-8000-0000000000bb",
        evidenceCatalogSha256: "6".repeat(64),
        derivativeSha256: "2".repeat(64),
        providerReceiptSha256: "3".repeat(64),
        authorityEpoch: 1
      },
      displayGenerationId: "11111111-2222-4333-8444-555555555555",
      manifestSha256: "4".repeat(64),
      chapterId: "chapter_" + "0".repeat(16),
      frameId: "00000000-0000-4000-8000-000000000064"
    };
    facts.target = target;
    facts.identity = identity;

    fs.mkdirSync(profileDir, { recursive: true, mode: 0o700 });
    context = await chromium.launchPersistentContext(profileDir, {
      // Playwright's own headless cannot play the media pipeline the same
      // way; the NEW headless is launched through the flag and stays silent.
      headless: false,
      args: [
        "--headless=new",
        "--mute-audio",
        "--no-first-run",
        "--no-default-browser-check",
        "--autoplay-policy=no-user-gesture-required",
        "--disable-features=Translate,MediaRouter",
        "--disable-background-networking",
        "--disable-component-update",
        "--disable-sync"
      ]
    });
    const unexpectedRequests = [];
    await context.route("**/*", (route) => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      unexpectedRequests.push(route.request().url());
      return route.abort("blockedbyclient");
    });
    const tab = await context.newPage();
    tab.setDefaultTimeout(25000);
    const run = async (options = {}, setup = null) => {
      await tab.goto(`${origin}/player`, { waitUntil: "load" });
      await tab.addScriptTag({ url: `${origin}/production.js` });
      if (setup) await tab.evaluate(setup);
      return tab.evaluate((input) => window.runProductionSeek(input), {
        target, identity, chapter: WINDOW, sourceIdentity: SOURCE,
        workspaceAuthority: {
          schemaVersion: "navia-media-workspace/v2", semanticState: "current",
          binding: structuredClone(identity.binding), semanticProjection: null,
          display: { state: "committed", operationId: "00000000-0000-4000-8000-0000000000dd",
            generationId: identity.displayGenerationId, manifestSha256: identity.manifestSha256 },
        },
        ...options
      });
    };
    const observed = await run();
    facts.observed = observed;
    assert.equal(observed.receipt.targetBound, true);
    assert.equal(observed.receipt.commandAccepted, true);
    assert.equal(observed.receipt.observedTimeAvailable, true);
    assert.equal(observed.receipt.failureCode, null);
    assert.equal(observed.proofComplete, true);
    assert.equal(observed.workspaceReads, 2);
    assert.equal(observed.receipt.targetSha256, observed.targetSha256);
    assert.equal(observed.unchanged, true, "the exact rational/task/epoch identity must remain unchanged");
    assert.equal(observed.before, 0, "a frame already at the target cannot prove a seek");
    assert.equal(observed.seeked, true);
    assert.ok(observed.presented, "command acceptance alone is not a presented frame");
    assert.deepEqual(observed.trace.map((entry) => entry.message.type), [
      "navia.media.collectPageContext", "navia.media.seek", "navia.media.readPlayback"
    ]);
    assert.equal(observed.trace[0].response.value.mediaId, BVID);
    assert.equal(observed.trace[0].response.value.playbackUnitId, CID);
    assert.equal(observed.trace[0].response.value.part.index, 1);
    assert.equal(observed.trace[1].message.seconds, 0.7);
    assert.equal(observed.trace[1].response.ok, true);
    assert.equal(observed.trace[1].response.adapterId, "bilibili");
    assert.equal("framePresented" in observed.receipt, false);

    const expectedFrame = clip.frames.find((frame) => frame.startMs === 700);
    if (!expectedFrame) fail("the authored frame facts are incomplete");
    assert.ok(Math.abs(observed.presented.mediaTime - 0.7) < 0.000001);
    // The presented pixels are the AUTHORED pixels of that frame.
    const [red, green, blue] = observed.presented.probe;
    if (red !== expectedFrame.grey || green !== expectedFrame.grey || blue !== expectedFrame.grey) {
      failures.push(
        `the presented pixels ${[red, green, blue].join(",")} are not the authored ${expectedFrame.grey}`
      );
    }
    // The frame identity is real: the other frames carry other greys.
    const distinct = new Set(FRAME_GREYS);
    if (distinct.size !== FRAME_GREYS.length) {
      failures.push("the authored frames are not distinct");
    }
    // The size of the presented frame is the authored size.
    assert.deepEqual(observed.presented.size, [WIDTH, HEIGHT]);
    assert.equal(observed.presented.uniform, true, "all authored frame pixels must agree");

    const assertNoCommand = (result) => {
      assert.equal(result.receipt.commandAccepted, false);
      assert.equal(result.receipt.observedTimeAvailable, false);
      assert.equal(result.presented, null, "no pre-command frame may become proof");
      assert.equal(result.proofComplete, false);
      assert.equal(result.trace.some((entry) => entry.message.type === "navia.media.seek"), false);
      assert.equal(result.before, result.after);
    };
    facts.foreignBinding = await run({ identity: {
      ...identity, binding: { ...identity.binding, sourceIdentity: SOURCE.replace(CID, "999") }
    } });
    assertNoCommand(facts.foreignBinding);
    facts.foreignPage = await run({}, () => {
      const state = document.querySelector('script[type="application/json"]');
      state.textContent = state.textContent.replaceAll("41828944992", "999");
    });
    assertNoCommand(facts.foreignPage);
    facts.movedEpoch = await run({ fault: "moved-epoch" });
    assertNoCommand(facts.movedEpoch);
    facts.movedRuntimeEpoch = await run({ fault: "moved-runtime-epoch" });
    assertNoCommand(facts.movedRuntimeEpoch);
    assert.equal(facts.movedRuntimeEpoch.unchanged, true, "the stale input object itself did not change");
    facts.workspaceRefused = await run({ fault: "workspace-refused" });
    assertNoCommand(facts.workspaceRefused);
    facts.sourceChangedBeforeSeek = await run({ fault: "source-changed-before-seek" });
    assert.equal(facts.sourceChangedBeforeSeek.receipt.commandAccepted, false);
    assert.equal(facts.sourceChangedBeforeSeek.receipt.targetBound, false);
    assert.equal(facts.sourceChangedBeforeSeek.receipt.observedTimeAvailable, false);
    assert.equal(facts.sourceChangedBeforeSeek.before, facts.sourceChangedBeforeSeek.after);
    assert.equal(facts.sourceChangedBeforeSeek.proofComplete, false);
    facts.sourceChangedBeforeObservation = await run({ fault: "source-changed-before-observation" });
    assert.equal(facts.sourceChangedBeforeObservation.receipt.commandAccepted, true);
    assert.equal(facts.sourceChangedBeforeObservation.receipt.targetBound, false);
    assert.equal(facts.sourceChangedBeforeObservation.receipt.observedTimeAvailable, false);
    assert.equal(facts.sourceChangedBeforeObservation.proofComplete, false);
    facts.roundedOutside = await run({ target: {
      numerator: (2n ** 60n - 1n).toString(), denominator: (2n ** 60n).toString()
    } });
    assertNoCommand(facts.roundedOutside);
    assert.equal(facts.roundedOutside.receipt.failureCode, "V3_MEDIA_DISPLAY_TARGET_OUT_OF_WINDOW");
    facts.refused = await run({ fault: "missing-player" });
    assert.equal(facts.refused.receipt.commandAccepted, false);
    assert.equal(facts.refused.presented, null);
    assert.equal(facts.refused.receipt.failureCode, "V3_MEDIA_PLAYBACK_UNAVAILABLE");
    facts.noFrame = await run({ fault: "no-frame-observation" });
    assert.equal(facts.noFrame.receipt.commandAccepted, true);
    assert.equal(facts.noFrame.presented, null);
    assert.equal(facts.noFrame.proofComplete, false, "an accepted seek without pixels is not proof");
    assert.match(facts.noFrame.observationFailure, /target presented frame/);
    assert.deepEqual(unexpectedRequests, [], "the fixture must never request the public network");

    await context.close();
    context = null;
  } catch (error) {
    failures.push(error instanceof Error ? error.stack : String(error));
  } finally {
    // The owned browser and the owned server are ALWAYS closed, and the
    // owned root is ALWAYS removed: the cleanup is the proof, not an
    // outer timeout.
    if (context) await context.close().catch((error) => { failures.push(String(error)); });
    if (server) await new Promise((resolve) => server.close(() => resolve()));
    fs.rmSync(ownedRoot, { recursive: true, force: true });
  }

  const ownedRootAbsent = !fs.existsSync(ownedRoot);
  if (!ownedRootAbsent) failures.push("the owned root remained after the cleanup");

  const summary = {
    schemaVersion: "navia-gc-b6ae-local-player-receipt/v1",
    facts,
    failures,
    result: failures.length === 0 ? "passed" : "failed",
    ownedRootRemoved: ownedRootAbsent
  };
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  if (failures.length > 0) {
    process.exitCode = 1;
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
    process.exitCode = 1;
  });
}
