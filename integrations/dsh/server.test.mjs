import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';

const SERVER_PATH = fileURLToPath(new URL('./server.mjs', import.meta.url));
const SOURCE_ID = 'demo:navia:p1';

function startServer() {
  const child = spawn(process.execPath, [SERVER_PATH], { stdio: ['pipe', 'pipe', 'pipe'] });
  const pending = [];
  const waiters = [];
  let buffer = '';
  let stderr = '';

  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buffer += chunk;
    let index;
    while ((index = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (line.length === 0) continue;
      const frame = JSON.parse(line); // 真实协议帧
      const waiter = waiters.shift();
      if (waiter) waiter(frame);
      else pending.push(frame);
    }
  });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => { stderr += chunk; });

  const nextFrame = () =>
    pending.length > 0
      ? Promise.resolve(pending.shift())
      : new Promise((resolve, reject) => {
          waiters.push(resolve);
          setTimeout(() => reject(new Error('等待响应帧超时；stderr=' + stderr)), 5000).unref();
        });

  const write = (payload) => child.stdin.write(JSON.stringify(payload) + '\n');
  const request = async (id, method, params) => {
    write({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) });
    return nextFrame();
  };
  const stop = async () => {
    child.stdin.end();
    await once(child, 'exit');
  };

  return { child, request, write, nextFrame, stop, getStderr: () => stderr };
}

async function withServer(run) {
  const server = startServer();
  try {
    await run(server);
  } finally {
    await server.stop();
  }
}

test('initialize 返回协议版本、工具能力与服务信息', async () => {
  await withServer(async (server) => {
    const frame = await server.request(1, 'initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'dsh-test', version: '0.0.0' },
    });
    assert.equal(frame.jsonrpc, '2.0');
    assert.equal(frame.id, 1);
    assert.equal(frame.result.protocolVersion, '2024-11-05');
    assert.deepEqual(frame.result.capabilities, { tools: { listChanged: false } });
    assert.equal(frame.result.serverInfo.name, 'dsh-navia-watch');
    assert.equal(server.getStderr(), '');
  });
});

test('tools/list 只暴露 video_brief 与 evidence_lookup，且参数严格受限', async () => {
  await withServer(async (server) => {
    const frame = await server.request(2, 'tools/list', {});
    const names = frame.result.tools.map((tool) => tool.name).sort();
    assert.deepEqual(names, ['evidence_lookup', 'video_brief']);
    for (const tool of frame.result.tools) {
      assert.equal(tool.inputSchema.additionalProperties, false);
      assert.equal(typeof tool.description, 'string');
      assert.ok(Array.isArray(tool.inputSchema.required));
    }
    assert.deepEqual(frame.result.tools[0].inputSchema.required, ['sourceId', 'revision']);
  });
});

test('video_brief 返回中文简报且不含图片', async () => {
  await withServer(async (server) => {
    const frame = await server.request(3, 'tools/call', {
      name: 'video_brief',
      arguments: { sourceId: SOURCE_ID, revision: 1 },
    });
    assert.equal(frame.result.isError, false);
    const data = frame.result.structuredContent;
    assert.equal(data.status, 'ok');
    assert.equal(data.sourceId, SOURCE_ID);
    assert.equal(data.revision, 1);
    assert.equal(typeof data.summary, 'string');
    assert.ok(data.summary.length > 0);
    assert.ok(/[\u4e00-\u9fa5]/.test(data.summary));
    assert.equal(data.keyPoints.length, 3);
    assert.equal(data.segments.length, 3);
    const evidence = await server.request(33, 'tools/call', {
      name:'evidence_lookup', arguments:{sourceId:data.sourceId,revision:data.revision,evidenceId:data.references[0].evidenceId}
    });
    assert.deepEqual(evidence.result.structuredContent.segment, data.references[0].segment);
    assert.equal(frame.result.content[0].type, 'text');
    const serialized = JSON.stringify(frame);
    assert.ok(!/image|base64|data:/i.test(serialized));
  });
});

test('evidence_lookup 返回 e1 的引用原文与分段', async () => {
  await withServer(async (server) => {
    const frame = await server.request(4, 'tools/call', {
      name: 'evidence_lookup',
      arguments: { sourceId: SOURCE_ID, revision: 1, evidenceId: 'e1' },
    });
    assert.equal(frame.result.isError, false);
    const data = frame.result.structuredContent;
    assert.equal(data.status, 'ok');
    assert.equal(data.evidenceId, 'e1');
    assert.equal(data.quote, '点击证据条目可以回到原文位置。');
    assert.deepEqual(data.segment, { startSeconds: 30, endSeconds: 42 });
  });
});

test('错误来源被明确拒绝（unsupported_source）', async () => {
  await withServer(async (server) => {
    const brief = await server.request(5, 'tools/call', {
      name: 'video_brief',
      arguments: { sourceId: 'demo:navia:p2', revision: 1 },
    });
    assert.equal(brief.result.isError, true);
    assert.equal(brief.result.structuredContent.status, 'unsupported_source');
    assert.equal(brief.result.structuredContent.supported.sourceId, SOURCE_ID);

    const evidence = await server.request(6, 'tools/call', {
      name: 'evidence_lookup',
      arguments: { sourceId: 'other', revision: 1, evidenceId: 'e1' },
    });
    assert.equal(evidence.result.structuredContent.status, 'unsupported_source');
  });
});

test('过期 revision 被明确拒绝（stale_revision）', async () => {
  await withServer(async (server) => {
    const frame = await server.request(7, 'tools/call', {
      name: 'video_brief',
      arguments: { sourceId: SOURCE_ID, revision: 2 },
    });
    assert.equal(frame.result.isError, true);
    assert.equal(frame.result.structuredContent.status, 'stale_revision');
    assert.equal(frame.result.structuredContent.supported.revision, 1);

    const evidence = await server.request(8, 'tools/call', {
      name: 'evidence_lookup',
      arguments: { sourceId: SOURCE_ID, revision: 0, evidenceId: 'e1' },
    });
    assert.equal(evidence.result.structuredContent.status, 'stale_revision');
  });
});

test('未知 evidenceId 被明确拒绝（unknown_evidence）', async () => {
  await withServer(async (server) => {
    const frame = await server.request(9, 'tools/call', {
      name: 'evidence_lookup',
      arguments: { sourceId: SOURCE_ID, revision: 1, evidenceId: 'e9' },
    });
    assert.equal(frame.result.isError, true);
    assert.equal(frame.result.structuredContent.status, 'unknown_evidence');
    assert.equal(frame.result.structuredContent.supported.evidenceId, 'e1');
  });
});

test('多余参数、缺参、类型错误与未知工具均以 JSON-RPC 错误拒绝', async () => {
  await withServer(async (server) => {
    const extra = await server.request(10, 'tools/call', {
      name: 'video_brief',
      arguments: { sourceId: SOURCE_ID, revision: 1, path: '/etc/passwd' },
    });
    assert.equal(extra.error.code, -32602);

    const missing = await server.request(11, 'tools/call', {
      name: 'video_brief',
      arguments: { sourceId: SOURCE_ID },
    });
    assert.equal(missing.error.code, -32602);

    const wrongType = await server.request(12, 'tools/call', {
      name: 'video_brief',
      arguments: { sourceId: SOURCE_ID, revision: '1' },
    });
    assert.equal(wrongType.error.code, -32602);

    const unknownTool = await server.request(13, 'tools/call', { name: 'fetch_url', arguments: {} });
    assert.equal(unknownTool.error.code, -32602);

    const unknownMethod = await server.request(14, 'resources/list', {});
    assert.equal(unknownMethod.error.code, -32601);
  });
});

test('通知不产生响应帧，非法 JSON 行返回 -32700', async () => {
  await withServer(async (server) => {
    server.write({ jsonrpc: '2.0', method: 'notifications/initialized' });
    server.child.stdin.write('not-json\n');
    const parseError = await server.nextFrame();
    assert.equal(parseError.error.code, -32700);

    const frame = await server.request(15, 'tools/list', {});
    assert.equal(frame.id, 15); // 通知没有产生额外帧
  });
});
