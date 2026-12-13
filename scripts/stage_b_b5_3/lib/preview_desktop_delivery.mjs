import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isStrictPng } from "./review_bundle.mjs";
import { parseStrictJson } from "./strict_json.mjs";

const RUN_ID = /^gc-b6b-[0-9]{8}T[0-9]{6}Z$/;
const SHA256 = /^[a-f0-9]{64}$/;
const SCHEMA = "navia-hpreview-private-workspace-capture/v1";
const CAPTURE_DIR = "async-workspace-capture";
const FRAME_MAX = 1024 * 1024;
const TOTAL_MAX = 96 * FRAME_MAX;
const CLIPS = new Set(["c2-order5", "c2-order6", "c3-layout"]);
const AUXILIARY = ["c2-timeline", "failure"];
const GROUPS = [
  ["C0", "双视频切换与任务隔离", ["c0-return"]],
  ["C1", "两路摘要与证据", ["c1-order5", "c1-order6", "c1-evidence5", "c1-evidence6"]],
  ["C2", "两路播放器回跳", ["c2-order5", "c2-order6"]],
  ["C3", "图谱拖动、保存与重开", ["c3-layout", "c3-reopened"]],
  ["C4", "窄窗、键盘焦点与恢复", ["c4-narrow", "c4-restored"]],
];
const REQUIRED = GROUPS.flatMap(([, , cases]) => cases);
const CASES = new Set([...REQUIRED, ...AUXILIARY]);
const verifiedCaptures = new WeakSet();
const exact = (value, keys) => value && typeof value === "object" && !Array.isArray(value)
  && Object.keys(value).sort().join("\0") === [...keys].sort().join("\0");
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const sameOwner = (a, b) => a?.uid === b?.uid && a?.dev === b?.dev && a?.ino === b?.ino;

function readBounded(directory, name, max) {
  const fd = fs.openSync(path.join(directory, name), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.uid !== process.getuid() || stat.nlink !== 1 || stat.size < 1 || stat.size > max) {
      throw new Error("capture file invalid");
    }
    const bytes = Buffer.alloc(stat.size + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = fs.readSync(fd, bytes, length, bytes.length - length, null);
      if (count === 0) break;
      length += count;
    }
    if (length !== stat.size) throw new Error("capture file changed");
    return bytes.subarray(0, length);
  } finally { fs.closeSync(fd); }
}

export function readOwnedDesktopCapture({ privateRoot, privateIdentity, runId }) {
  let rootFd, captureFd;
  try {
    if (typeof runId !== "string" || !RUN_ID.test(runId) || fs.realpathSync(privateRoot) !== privateRoot
        || !privateIdentity || privateIdentity.uid !== process.getuid()) return null;
    const flags = fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW;
    rootFd = fs.openSync(privateRoot, flags);
    if (!sameOwner(fs.fstatSync(rootFd), privateIdentity)) return null;
    captureFd = fs.openSync(`/proc/self/fd/${rootFd}/${CAPTURE_DIR}`, flags);
    const captureStat = fs.fstatSync(captureFd);
    if (captureStat.uid !== privateIdentity.uid || (captureStat.mode & 0o777) !== 0o700) return null;
    const directory = `/proc/self/fd/${captureFd}`;
    const manifest = parseStrictJson(readBounded(directory, "manifest.json", 128 * 1024));
    if (!exact(manifest, ["schemaVersion", "runId", "cases"]) || manifest.schemaVersion !== SCHEMA
        || manifest.runId !== runId || !Array.isArray(manifest.cases) || manifest.cases.length > CASES.size) return null;
    const cases = new Map(), seen = new Set();
    let total = 0;
    for (const row of manifest.cases) {
      if (!exact(row, ["id", "status", "reason", "frames"]) || !CASES.has(row.id) || seen.has(row.id)
          || !["captured", "not_verified"].includes(row.status) || !Array.isArray(row.frames)) return null;
      seen.add(row.id);
      if (row.status !== "captured" || !REQUIRED.includes(row.id)) continue;
      const clip = CLIPS.has(row.id);
      if (row.reason !== null || (clip ? row.frames.length < 3 || row.frames.length > 24 : row.frames.length !== 1)) return null;
      let previous = -1;
      const frames = row.frames.map((frame, index) => {
        const name = `${row.id}-${String(index).padStart(2, "0")}.png`;
        if (!exact(frame, ["file", "elapsedMs", "bytes", "sha256"]) || frame.file !== name
            || !Number.isSafeInteger(frame.elapsedMs) || frame.elapsedMs < previous || frame.elapsedMs < 0
            || frame.elapsedMs > (clip ? 8000 : 800) || !Number.isSafeInteger(frame.bytes)
            || frame.bytes < 1 || frame.bytes > FRAME_MAX || typeof frame.sha256 !== "string"
            || !SHA256.test(frame.sha256) || total + frame.bytes > TOTAL_MAX) throw new Error("capture frame invalid");
        const bytes = readBounded(directory, name, frame.bytes);
        if (bytes.length !== frame.bytes || digest(bytes) !== frame.sha256 || !isStrictPng(bytes)) {
          throw new Error("capture frame damaged");
        }
        total += bytes.length;
        previous = frame.elapsedMs;
        return { name, elapsedMs: previous, bytes, sha256: frame.sha256 };
      });
      if (clip && frames.at(-1).elapsedMs === frames[0].elapsedMs) return null;
      cases.set(row.id, frames);
    }
    const capture = { runId, cases };
    verifiedCaptures.add(capture);
    return capture;
  } catch { return null; }
  finally {
    if (captureFd !== undefined) fs.closeSync(captureFd);
    if (rootFd !== undefined) fs.closeSync(rootFd);
  }
}

export function desktopDeliveryCoverage(capture, terminal) {
  if (!verifiedCaptures.has(capture) || capture.runId !== terminal?.runId
      || terminal.previewReadyObserved !== true || terminal.ownedBrowserScratchRemoved !== true
      || terminal.ownedRootRemoved !== true) return [];
  return GROUPS.map(([id, label, required]) => ({
    id, label, verified: required.every(key => capture.cases.has(key)), required,
  }));
}

const CHECK_STEPS = {
  C0: "依次查看主视频、次视频、返回主视频；核对摘要和证据没有串到另一视频。",
  C1: "分别对照两个工作区的摘要和证据详情，确认摘要给出了可追溯的内容。",
  C2: "播放两段采样序列，核对从证据执行回跳后，目标播放器和时间对应当前来源。",
  C3: "对照拖动序列和重开截图，检查布局保存后节点位置是否保留。",
  C4: "对照窄窗键盘焦点与恢复宽窗截图，检查主要操作是否仍可访问。",
};
const CASE_LABELS = {
  "c0-return": "返回主视频", "c1-order5": "主视频摘要", "c1-order6": "次视频摘要",
  "c1-evidence5": "主视频证据", "c1-evidence6": "次视频证据",
  "c2-order5": "主视频回跳", "c2-order6": "次视频回跳",
  "c3-layout": "图谱布局操作", "c3-reopened": "图谱重开",
  "c4-narrow": "窄窗与键盘焦点", "c4-restored": "恢复宽窗",
};

function renderDesktopHtml(capture, coverage) {
  let sequences = [];
  const rows = coverage.map(({ id, label, verified, required }) => {
    const figures = required.map(key => {
      const frames = capture.cases.get(key);
      const name = CASE_LABELS[key];
      if (!frames) return `<p>${name}：无合格截图</p>`;
      if (frames.length === 1) return `<figure><a href="frames/${frames[0].name}"><img loading="lazy" src="frames/${frames[0].name}" alt="${name}"></a><figcaption>${name}</figcaption></figure>`;
      sequences.push(frames.map(frame => [frame.name, frame.elapsedMs]));
      return `<figure><img loading="lazy" src="frames/${frames[0].name}" alt="${name}"><figcaption>${name} · ${frames.length} 帧实测采样（无声） <button type="button" data-sequence="${sequences.length - 1}">播放采样</button> <a href="frames/${frames.at(-1).name}">末帧</a></figcaption></figure>`;
    }).join("\n");
    return `<section id="${id}"><h2>${id} ${label} <span class="${verified ? "ok" : "gap"}">${verified ? "证据齐全" : "未验证"}</span></h2><p>${CHECK_STEPS[id]}</p><div class="figures">${figures}</div></section>`;
  });
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Navia H-PREVIEW 人工验收</title><style>
body{background:#f5f7f7;color:#162526;font:16px/1.6 system-ui,sans-serif;margin:0}main{max-width:74rem;margin:auto;padding:1.5rem}header,section{border-bottom:1px solid #ccd5d5;padding:1rem 0}h1,h2{line-height:1.3}code{overflow-wrap:anywhere}.ok,.gap{font-size:.82rem;color:#176344}.gap{color:#903c12}a{color:#145884}.figures{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr));gap:1rem}figure{margin:0;min-width:0}img{max-width:100%;height:auto;border:1px solid #a8b6b6}figcaption{font-size:.9rem}button{font:inherit}
</style></head><body><main><header><h1>Navia H-PREVIEW 人工验收</h1>
<p>真实顺序双视频：<code>${capture.runId}</code>。浏览器与本次临时资源已清理。</p>
<p>截图为脱敏工作区证据；采样序列不是连续录屏。请按 C0–C4 独立审阅，本报告不代表正式 Stage C 或 V3 通过。</p>
<nav aria-label="验收项目">${coverage.map(({ id }) => `<a href="#${id}">${id}</a>`).join(" · ")}</nav></header>
${rows.join("\n")}
</main><script>
const sequences=${JSON.stringify(sequences)};
for(const button of document.querySelectorAll("[data-sequence]"))button.onclick=async()=>{
  const frames=sequences[Number(button.dataset.sequence)], image=button.closest("figure").querySelector("img");
  button.disabled=true; try {for(let i=0;i<frames.length;i++){if(i)await new Promise(r=>setTimeout(r,Math.max(16,frames[i][1]-frames[i-1][1]))); image.src="frames/"+frames[i][0];}}
  finally {button.disabled=false;}
};
</script></body></html>
`;
}

const ownedDeliveries = new WeakMap();
export const PREVIEW_DESKTOP_ROOT = "/mnt/c/Users/Administrator/Desktop";
const ownerIdentity = ({ uid, dev, ino }) => ({ uid, dev, ino });

export function discardDesktopPreviewDelivery(delivery) {
  const custody = delivery && ownedDeliveries.get(delivery);
  if (!custody) return false;
  ownedDeliveries.delete(delivery);
  try {
    if (!sameOwner(fs.lstatSync(custody.directory), custody.identity)) return false;
    try {
      if (!sameOwner(fs.lstatSync(delivery.indexPath), custody.indexIdentity)
          || !custody.indexIdentity) return false;
    } catch (error) { if (error?.code !== "ENOENT") return false; }
    fs.rmSync(custody.directory, { recursive: true, force: false });
    return !fs.existsSync(custody.directory);
  } catch { return false; }
}

export function stageDesktopPreviewDelivery({ capture, terminal, desktopRoot }) {
  const coverage = desktopDeliveryCoverage(capture, terminal);
  if (!coverage.length) return null;
  let ownedDirectory, identity;
  try {
    if (typeof desktopRoot !== "string" || !path.isAbsolute(desktopRoot)
        || fs.realpathSync(desktopRoot) !== desktopRoot || !fs.lstatSync(desktopRoot).isDirectory()) return null;
    const destination = path.join(desktopRoot, `Navia-H-PREVIEW-${capture.runId}`);
    fs.mkdirSync(destination, { mode: 0o700 });
    ownedDirectory = destination;
    identity = fs.lstatSync(destination);
    const framesDir = path.join(destination, "frames");
    fs.mkdirSync(framesDir, { mode: 0o700 });
    const payload = new Map();
    for (const frames of capture.cases.values()) {
      for (const frame of frames) {
        const name = `frames/${frame.name}`;
        fs.writeFileSync(path.join(destination, name), frame.bytes, { mode: 0o600, flag: "wx" });
        payload.set(name, { sha256: frame.sha256, size: frame.bytes.length });
      }
    }
    const html = Buffer.from(renderDesktopHtml(capture, coverage), "utf8");
    const staging = path.join(destination, ".index.pending");
    fs.writeFileSync(staging, html, { flag: "wx", mode: 0o600 });
    const htmlSha256 = digest(html);
    const manifest = Buffer.from([...payload].map(([name, pin]) => `${pin.sha256}  ${name}`)
      .concat(`${htmlSha256}  index.html`).join("\n") + "\n");
    fs.writeFileSync(path.join(destination, "PAYLOAD_MANIFEST.sha256"), manifest,
      { flag: "wx", mode: 0o600 });
    const indexPath = path.join(destination, "index.html");
    const delivery = { indexPath, complete: coverage.every(row => row.verified),
      cases: coverage.map(({ id, verified }) => ({ id, verified })) };
    payload.set(".index.pending", { sha256: htmlSha256, size: html.length });
    payload.set("PAYLOAD_MANIFEST.sha256", { sha256: digest(manifest), size: manifest.length });
    ownedDeliveries.set(delivery, { runId: capture.runId, directory: ownedDirectory, identity,
      framesIdentity: fs.lstatSync(framesDir), payload });
    if (!desktopStageIntact(delivery)) throw new Error("desktop stage readback failed");
    return delivery;
  } catch {
    if (!ownedDirectory) return null;
    let rollbackOk = false;
    try {
      if (identity && sameOwner(fs.lstatSync(ownedDirectory), identity)) {
        fs.rmSync(ownedDirectory, { recursive: true, force: false });
        rollbackOk = !fs.existsSync(ownedDirectory);
      }
    } catch { /* Retain the rollback failure in the result. */ }
    return { complete: false, stagingFailed: true, rollbackOk };
  }
}

export function transferDesktopPreviewStage(delivery) {
  const custody = ownedDeliveries.get(delivery);
  if (!custody || delivery.complete !== true) return null;
  return { runId: custody.runId, directoryIdentity: ownerIdentity(custody.identity),
    framesIdentity: ownerIdentity(custody.framesIdentity),
    manifestSha256: custody.payload.get("PAYLOAD_MANIFEST.sha256").sha256 };
}

// The bridge derives the output path, never accepts one from child output.
// Adopt custody before reading content so a same-owner stage with corrupt
// payload can still be rolled back without deleting a foreign directory.
export function adoptDesktopPreviewStage({ stage, runId, desktopRoot = PREVIEW_DESKTOP_ROOT }) {
  try {
    if (!exact(stage, ["runId", "directoryIdentity", "framesIdentity", "manifestSha256"])
        || stage.runId !== runId || !RUN_ID.test(runId) || !/^[a-f0-9]{64}$/.test(stage.manifestSha256)
        || ![stage.directoryIdentity, stage.framesIdentity].every(value => exact(value, ["uid", "dev", "ino"])
          && value.uid === process.getuid() && [value.dev, value.ino].every(Number.isSafeInteger))
        || fs.realpathSync(desktopRoot) !== desktopRoot) return null;
    const directory = path.join(desktopRoot, `Navia-H-PREVIEW-${runId}`);
    if (!sameOwner(fs.lstatSync(directory), stage.directoryIdentity)) return null;
    const delivery = { indexPath: path.join(directory, "index.html"), complete: false,
      cases: GROUPS.map(([id]) => ({ id, verified: true })) };
    const custody = { directory, identity: stage.directoryIdentity,
      framesIdentity: stage.framesIdentity, payload: new Map() };
    ownedDeliveries.set(delivery, custody);
    try {
      if (!sameOwner(fs.lstatSync(path.join(directory, "frames")), stage.framesIdentity)) return null;
      const manifest = readBounded(directory, "PAYLOAD_MANIFEST.sha256", 64 * 1024);
      if (digest(manifest) !== stage.manifestSha256) return delivery;
      const records = manifest.toString("utf8").trimEnd().split("\n");
      const counts = new Map();
      for (const record of records) {
        const match = /^([a-f0-9]{64})  (index\.html|frames\/([a-z0-9-]+)-[0-9]{2}\.png)$/.exec(record);
        if (!match || (match[3] && !REQUIRED.includes(match[3]))) return delivery;
        const name = match[2] === "index.html" ? ".index.pending" : match[2];
        if (custody.payload.has(name)) return delivery;
        const bytes = readBounded(directory, name, match[3] ? 1048576 : 256 * 1024);
        if (digest(bytes) !== match[1]) return delivery;
        custody.payload.set(name, { sha256: match[1], size: bytes.length });
        if (match[3]) counts.set(match[3], (counts.get(match[3]) ?? 0) + 1);
      }
      custody.payload.set("PAYLOAD_MANIFEST.sha256", { sha256: stage.manifestSha256, size: manifest.length });
      delivery.complete = custody.payload.has(".index.pending") && REQUIRED.every(id => {
        const n = counts.get(id);
        return CLIPS.has(id) ? n >= 3 && n <= 24 : n === 1;
      });
    } catch { /* A digest or file failure is not a complete delivery. */ }
    return delivery;
  } catch { return null; }
}

function desktopStageIntact(delivery) {
  const custody = ownedDeliveries.get(delivery);
  if (!custody) return false;
  try {
    const { directory, identity, framesIdentity, payload } = custody;
    return sameOwner(fs.lstatSync(directory), identity)
      && sameOwner(fs.lstatSync(path.join(directory, "frames")), framesIdentity)
      && [...payload].every(([name, pin]) => digest(readBounded(directory, name, pin.size)) === pin.sha256);
  } catch { return false; }
}

export function commitDesktopPreviewDelivery(delivery) {
  if (delivery?.complete !== true || !desktopStageIntact(delivery)) return false;
  try {
    const custody = ownedDeliveries.get(delivery);
    const { directory } = custody;
    const staging = path.join(directory, ".index.pending");
    // Never overwrite an index created between staging and commit.
    const indexIdentity = fs.lstatSync(staging);
    fs.linkSync(staging, delivery.indexPath);
    custody.indexIdentity = indexIdentity;
    fs.unlinkSync(staging);
    return true;
  } catch { return false; }
}
