import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { chromium } from "../../../apps/chrome-extension/node_modules/playwright/index.mjs";
import { createOwnedProcessTracker } from "../lib/process_ownership.mjs";
import ts from "../../../apps/chrome-extension/node_modules/typescript/lib/typescript.js";

const source = fs.readFileSync(new URL("../webpage_preview.mjs", import.meta.url), "utf8");
const ast = ts.createSourceFile("preview.mjs", source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
let navigation;
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === "navigate") navigation = node.initializer.getText(ast);
  ts.forEachChild(node, visit);
}
visit(ast);
const navigate = new Function("effect", "return " + navigation)(promise => promise);

test("synthetic held defer separates parsed document readiness from DOMContentLoaded", { timeout: 20000 }, async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-readiness-"));
  fs.chmodSync(root, 0o700);
  const held = new Set();
  const server = http.createServer((request, response) => {
    if (request.url === "/held.js") { held.add(response); return; }
    if (request.url === "/error") response.statusCode = 503;
    response.setHeader("content-type", "text/html; charset=utf-8");
    response.end(`<html><head><title>Synthetic document</title>${request.url === "/held" ? '<script defer src="/held.js"></script>' : ""}</head><body><main>Synthetic readable document body.</main></body></html>`);
  });
  const tracker = createOwnedProcessTracker();
  tracker.track(process.pid, { label: "synthetic-readiness" });
  let context;
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    context = await chromium.launchPersistentContext(path.join(root, "profile"), {
      executablePath: "/home/administrator/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome",
      headless: true, timeout: 5000, args: ["--mute-audio"],
      proxy: { server: "http://127.0.0.1:9", bypass: "127.0.0.1" },
      env: { PATH: process.env.PATH, HOME: root, TMPDIR: root },
    });
    let blocked = 0;
    await context.route("**/*", route => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      blocked++; return route.abort();
    });
    const normal = await context.newPage();
    const positive = await normal.goto(origin + "/normal", { waitUntil: "domcontentloaded", timeout: 2000 });
    assert.equal(positive.status(), 200);
    assert.equal(await normal.locator("main").isVisible(), true);
    const page = await context.newPage();
    await assert.rejects(page.goto(origin + "/held", { waitUntil: "domcontentloaded", timeout: 1000 }), /Timeout/);
    const facts = await page.evaluate(() => ({ state: document.readyState,
      bodyTextPresent: Boolean(document.body?.innerText.trim()), url: location.pathname }));
    assert.deepEqual(facts, { state: "interactive", bodyTextPresent: true, url: "/held" });
    assert.equal(await page.locator("main").isVisible(), true);
    assert.equal(held.size, 1);
    const revised = await context.newPage();
    const ready = await navigate(revised, origin + "/held", 2000);
    assert.equal(ready.ready, true);
    assert.equal(ready.documentReadyState, "interactive");
    assert.equal(ready.identityMatched, true);
    const errorPage = await context.newPage();
    const refused = await navigate(errorPage, origin + "/error", 2000);
    assert.equal(refused.ready, false);
    assert.equal(refused.httpStatus, 503);
    console.log(JSON.stringify({ synthetic: true, normalHttp: positive.status(), heldDOMContentTimedOut: true,
      heldDocumentState: facts.state, heldBodyVisible: true, revisedDocumentReady: ready.ready,
      httpErrorRefused: refused.httpStatus === 503 && !refused.ready, providerCalls: 0, externalRequestsBlocked: blocked }));
  } finally {
    for (const response of held) response.destroy();
    if (context) await Promise.race([context.close(), new Promise(resolve => setTimeout(resolve, 5000))]);
    tracker.killOwnedLeaks();tracker.stop();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  }
});
