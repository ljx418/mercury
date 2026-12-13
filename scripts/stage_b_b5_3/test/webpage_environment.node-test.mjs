import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import test from "node:test";
import ts from "../../../apps/chrome-extension/node_modules/typescript/lib/typescript.js";

const source = fs.readFileSync(new URL("../webpage_preview.mjs", import.meta.url), "utf8");
const ast = ts.createSourceFile("preview.mjs", source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
const declarations = new Map();
function visit(node) {
  if (ts.isVariableDeclaration(node)) declarations.set(node.name.getText(ast), node.initializer?.getText(ast));
  ts.forEachChild(node, visit);
}
visit(ast);
const makeEnvironment = new Function("process", `const baseNames=${declarations.get("baseNames")},networkNames=${declarations.get("networkNames")};const env=${declarations.get("env")};return ${declarations.get("runtimeEnv")};`);
const proxyKeys = ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "all_proxy", "no_proxy"];

test("actual launch environment retains explicit configured proxy keys, not unrelated secrets", () => {
  const input = { PATH: process.env.PATH, PRIVATE_FIXTURE_KEY: "not inherited" };
  for (const key of proxyKeys) input[key] = `synthetic-${key}`;
  const result = makeEnvironment({ env: input });
  for (const key of proxyKeys) assert.equal(result[key], input[key]);
  assert.equal("PRIVATE_FIXTURE_KEY" in result, false);
  assert.equal("HOME" in result, false);
});

test("absent proxy settings stay absent instead of inventing a proxy", () => {
  const result = makeEnvironment({ env: { PATH: process.env.PATH } });
  for (const key of proxyKeys) assert.equal(key in result, false);
});

test("browser environment does not acquire Runtime-only network configuration", () => {
  const makeBrowserEnvironment = new Function("process", `const baseNames=${declarations.get("baseNames")};return ${declarations.get("env")};`);
  const result = makeBrowserEnvironment({ env: { PATH: process.env.PATH, HTTPS_PROXY: "synthetic" } });
  assert.equal("HTTPS_PROXY" in result, false);
});

test("production HTTP client selects configured route without any socket or Provider request", () => {
  const code = `import sys,json,socket
sys.path.insert(0,sys.argv[1])
from navia_runtime.modules.agent_loop.runtime.llm_direct_provider import LLMDirectProvider
import httpx
calls=[]
def deny(*args,**kwargs):
 calls.append(True)
 raise AssertionError("network forbidden")
socket.socket.connect=deny
with LLMDirectProvider().client_factory() as client:
 def proxy(url):
  return type(client._transport_for_url(httpx.URL(url))._pool).__name__ == "HTTPProxy"
 facts={"remoteProxy":proxy("https://diagnostic.invalid/"),"loopbackProxy":proxy("http://127.0.0.1/"),"networkAttempts":len(calls)}
print(json.dumps(facts))`;
  const env = makeEnvironment({ env: { PATH: process.env.PATH,
    HTTPS_PROXY: "http://127.0.0.1:9", HTTP_PROXY: "http://127.0.0.1:9",
    NO_PROXY: "localhost,127.0.0.1" } });
  const result = spawnSync("services/local-runtime/.venv/bin/python", ["-I", "-B", "-c", code,
    process.cwd() + "/services/local-runtime"], { env, encoding: "utf8", timeout: 15000 });
  assert.equal(result.status, 0, "offline client construction must succeed");
  assert.deepEqual(JSON.parse(result.stdout), { remoteProxy: true, loopbackProxy: false, networkAttempts: 0 });
  const cancelled = makeEnvironment({ env: { PATH: process.env.PATH,
    HTTPS_PROXY: "http://127.0.0.1:9", https_proxy: "", NO_PROXY: "localhost,127.0.0.1" } });
  assert.equal(Object.hasOwn(cancelled, "https_proxy"), true);
  const direct = spawnSync("services/local-runtime/.venv/bin/python", ["-I", "-B", "-c", code,
    process.cwd() + "/services/local-runtime"], { env: cancelled, encoding: "utf8", timeout: 15000 });
  assert.equal(direct.status, 0, "explicit empty override must be retained");
  assert.deepEqual(JSON.parse(direct.stdout), { remoteProxy: false, loopbackProxy: false, networkAttempts: 0 });
});
