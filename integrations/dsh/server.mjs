#!/usr/bin/env node
// 离线 stdio MCP 服务（JSON lines / JSON-RPC 2.0）。
// 仅实现 initialize、tools/list、tools/call；仅两个工具：video_brief、evidence_lookup。
// 不联网、不接受任何路径参数、不返回图片；数据仅来自同目录的 demo.json。
import { readFile } from 'node:fs/promises';

const PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = { name: 'dsh-navia-watch', version: '0.1.0' };
const DEMO_URL = new URL('./demo.json', import.meta.url);
const MAX_LINE_BYTES = 64 * 1024;

const SUPPORTED = Object.freeze({
  sourceId: 'demo:navia:p1',
  revision: 1,
  evidenceId: 'e1',
});

const TOOLS = Object.freeze([
  {
    name: 'video_brief',
    description: '返回离线演示片段 demo:navia:p1（revision 1）的中文简报：摘要、要点与分段。不含图片。',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['sourceId', 'revision'],
      properties: {
        sourceId: { type: 'string', const: SUPPORTED.sourceId, description: '固定为 demo:navia:p1' },
        revision: { type: 'integer', const: SUPPORTED.revision, description: '固定为 1' },
      },
    },
  },
  {
    name: 'evidence_lookup',
    description: '返回演示片段中证据 e1 的引用原文与所在分段（离线样例）。',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['sourceId', 'revision', 'evidenceId'],
      properties: {
        sourceId: { type: 'string', const: SUPPORTED.sourceId, description: '固定为 demo:navia:p1' },
        revision: { type: 'integer', const: SUPPORTED.revision, description: '固定为 1' },
        evidenceId: { type: 'string', const: SUPPORTED.evidenceId, description: '固定为 e1' },
      },
    },
  },
]);

class RpcError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const demo = JSON.parse(await readFile(DEMO_URL, 'utf8'));

function requireString(value, field) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 64) {
    throw new RpcError(-32602, `参数 ${field} 必须是不超过 64 字符的字符串`);
  }
  return value;
}

function requireInteger(value, field) {
  if (!Number.isInteger(value)) {
    throw new RpcError(-32602, `参数 ${field} 必须是整数`);
  }
  return value;
}

// 严格参数：必须是普通对象、只允许声明过的键、必填键齐全。
function readBoundedArgs(raw, required) {
  if (raw === undefined || raw === null) raw = {};
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new RpcError(-32602, 'arguments 必须是对象');
  }
  const allowed = new Set(required);
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) throw new RpcError(-32602, `不支持的参数：${key}`);
  }
  const out = {};
  for (const key of required) {
    if (!Object.hasOwn(raw, key)) throw new RpcError(-32602, `缺少参数：${key}`);
    out[key] = key === 'revision' ? requireInteger(raw[key], key) : requireString(raw[key], key);
  }
  return out;
}

function refusal(status, message) {
  return {
    isError: true,
    content: [{ type: 'text', text: message }],
    structuredContent: { status, message, supported: { ...SUPPORTED } },
  };
}

function ok(text, structuredContent) {
  return { isError: false, content: [{ type: 'text', text }], structuredContent };
}

function callVideoBrief(rawArgs) {
  const { sourceId, revision } = readBoundedArgs(rawArgs, ['sourceId', 'revision']);
  if (sourceId !== SUPPORTED.sourceId) {
    return refusal('unsupported_source', `不支持的来源：${sourceId}。仅支持 ${SUPPORTED.sourceId}。`);
  }
  if (revision !== SUPPORTED.revision) {
    return refusal('stale_revision', `修订版本不受支持：${revision}。仅支持 revision ${SUPPORTED.revision}。`);
  }
  const { title, durationSeconds, language } = demo.source;
  const { summary, keyPoints, segments } = demo.brief;
  const references = demo.evidence.filter(e => e.sourceId === sourceId && e.revision === revision)
    .map(({ evidenceId, segment }) => ({ evidenceId, segment }));
  return ok(`${title}\n${summary}\n依据：${references.map(r => r.evidenceId + ' · ' + r.segment.startSeconds + '–' + r.segment.endSeconds + ' 秒').join('、')}`, {
    references,
    status: 'ok',
    sourceId,
    revision,
    title,
    durationSeconds,
    language,
    summary,
    keyPoints: [...keyPoints],
    segments: segments.map((s) => ({ ...s })),
  });
}

function callEvidenceLookup(rawArgs) {
  const { sourceId, revision, evidenceId } = readBoundedArgs(rawArgs, ['sourceId', 'revision', 'evidenceId']);
  if (sourceId !== SUPPORTED.sourceId) {
    return refusal('unsupported_source', `不支持的来源：${sourceId}。仅支持 ${SUPPORTED.sourceId}。`);
  }
  if (revision !== SUPPORTED.revision) {
    return refusal('stale_revision', `修订版本不受支持：${revision}。仅支持 revision ${SUPPORTED.revision}。`);
  }
  const hit = demo.evidence.find(
    (item) => item.evidenceId === evidenceId && item.sourceId === sourceId && item.revision === revision,
  );
  if (!hit) {
    return refusal('unknown_evidence', `未找到证据：${evidenceId}。仅支持 evidenceId ${SUPPORTED.evidenceId}。`);
  }
  return ok(`模拟片段 · ${hit.segment.startSeconds}–${hit.segment.endSeconds} 秒 · ${hit.evidenceId}：${hit.quote}`, {
    status: 'ok',
    sourceId,
    revision,
    evidenceId: hit.evidenceId,
    quote: hit.quote,
    segment: { ...hit.segment },
  });
}

const HANDLERS = { video_brief: callVideoBrief, evidence_lookup: callEvidenceLookup };

function handleRequest(message) {
  switch (message.method) {
    case 'initialize':
      return {
        protocolVersion: ['2025-03-26','2025-06-18','2025-11-25'].includes(message.params?.protocolVersion)
          ? message.params.protocolVersion : PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
      };
    case 'tools/list':
      return { tools: TOOLS };
    case 'tools/call': {
      const params = message.params ?? {};
      if (typeof params !== 'object' || Array.isArray(params)) {
        throw new RpcError(-32602, 'params 必须是对象');
      }
      const name = params.name;
      if (typeof name !== 'string' || !Object.hasOwn(HANDLERS, name)) {
        throw new RpcError(-32602, `未知工具：${String(name)}`);
      }
      return HANDLERS[name](params.arguments);
    }
    default:
      throw new RpcError(-32601, `不支持的方法：${String(message.method)}`);
  }
}

function send(payload) {
  process.stdout.write(JSON.stringify(payload) + '\n');
}

function handleLine(line) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON 解析失败' } });
    return;
  }
  if (message === null || typeof message !== 'object' || Array.isArray(message)) {
    send({ jsonrpc: '2.0', id: null, error: { code: -32600, message: '请求必须是对象' } });
    return;
  }
  const isNotification = message.id === undefined || message.id === null;
  if (message.method === undefined) {
    if (!isNotification) {
      send({ jsonrpc: '2.0', id: message.id, error: { code: -32600, message: '缺少 method' } });
    }
    return;
  }
  if (typeof message.method !== 'string') {
    if (!isNotification) {
      send({ jsonrpc: '2.0', id: message.id, error: { code: -32600, message: 'method 必须是字符串' } });
    }
    return;
  }
  let result;
  try {
    result = handleRequest(message);
  } catch (error) {
    if (isNotification) return;
    const code = error instanceof RpcError ? error.code : -32603;
    send({ jsonrpc: '2.0', id: message.id, error: { code, message: error.message } });
    return;
  }
  if (isNotification) return; // 通知（如 notifications/initialized）不产生响应帧
  send({ jsonrpc: '2.0', id: message.id, result });
}

let buffer = '';
let discard = false;
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let index;
  while ((index = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, index);
    buffer = buffer.slice(index + 1);
    if (discard) { discard = false; continue; }
    if (Buffer.byteLength(line) > MAX_LINE_BYTES) {
      send({ jsonrpc: '2.0', id: null, error: { code: -32600, message: '单帧超过 64KiB 上限' } });
    } else if (line.trim()) handleLine(line);
  }
  if (Buffer.byteLength(buffer, 'utf8') > MAX_LINE_BYTES) {
    buffer = '';
    if (discard) return;
    discard = true;
    send({ jsonrpc: '2.0', id: null, error: { code: -32600, message: '单帧超过 64KiB 上限' } });
  }
});
