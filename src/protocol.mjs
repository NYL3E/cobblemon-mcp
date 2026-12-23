// The Model Context Protocol, independent of the transport.
//
// Two generations of clients can talk to the same process:
// - since 2026-07-28 there is no handshake: every request names its protocol version in _meta;
// - before that, a client opens the session with "initialize".
import { isObject } from './schema.mjs';

const MODERN = ['2026-07-28'];
const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const META = 'io.modelcontextprotocol/';
const CACHE = { ttlMs: 3_600_000, cacheScope: 'public' }; // the tools never change while the server runs

class ProtocolError extends Error {
  constructor(code, message, data) {
    super(message);
    Object.assign(this, { code, data });
  }
}
const invalid = (message) => new ProtocolError(-32602, message);
const isId = (id) => typeof id === 'string' || Number.isInteger(id);

/** An error reply. Without a readable id, the id is left out. */
export function failure(id, code, message, data) {
  return { jsonrpc: '2.0', ...(isId(id) && { id }), error: { code, message, ...(data && { data }) } };
}

export function createServer({ info, instructions, tools, log }) {
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  const catalog = tools.map(({ run, ...description }) => description);
  const capabilities = { tools: {} };
  const streams = new Set(); // open "subscriptions/listen" requests
  let session; // the version chosen by "initialize"

  function list({ cursor }) {
    if (cursor !== undefined) throw invalid('Invalid cursor: the list of tools has a single page.');
    return { tools: catalog };
  }

  function call({ name, arguments: given = {} }) {
    if (typeof name !== 'string') throw invalid('"name" must be the name of a tool.');
    if (!isObject(given)) throw invalid('"arguments" must be an object.');
    const tool = byName.get(name);
    if (!tool) throw invalid(`Unknown tool: ${name.slice(0, 100)}`);
    return tool.run(given);
  }

  const legacy = {
    initialize({ protocolVersion }) {
      if (typeof protocolVersion !== 'string') throw invalid('"protocolVersion" must be a string.');
      session = LEGACY.includes(protocolVersion) ? protocolVersion : LEGACY[0];
      return { protocolVersion: session, capabilities, serverInfo: info, instructions };
    },
    ping: () => ({}),
    'tools/list': list,
    'tools/call': call,
  };

  const modern = {
    'server/discover': () => ({ supportedVersions: MODERN, capabilities, instructions, ...CACHE }),
    'tools/list': (params) => ({ ...list(params), ...CACHE }),
    'tools/call': call,
  };

  /** True for a request of the modern protocol, false for a legacy one. Refuses the ones that are neither. */
  function isModern(method, meta) {
    const version = meta?.[`${META}protocolVersion`];
    if (version === undefined) {
      if (session || method === 'initialize' || method === 'ping') return false;
      throw invalid(`Missing _meta["${META}protocolVersion"]. A client older than ${MODERN[0]} must send "initialize" first.`);
    }
    if (typeof version !== 'string') throw invalid(`_meta["${META}protocolVersion"] must be a string.`);
    if (!MODERN.includes(version)) {
      throw new ProtocolError(-32022, 'Unsupported protocol version', { supported: MODERN, requested: version });
    }
    if (!isObject(meta[`${META}clientCapabilities`])) throw invalid(`Missing _meta["${META}clientCapabilities"].`);
    return true;
  }

  /** The tools never change, so a subscription is accepted, stays silent, and ends with the process. */
  function subscribe(id, { notifications }, send) {
    if (!isObject(notifications)) throw invalid('"notifications" must be an object.');
    streams.add(id);
    const params = { _meta: { [`${META}subscriptionId`]: id }, notifications: {} };
    send({ jsonrpc: '2.0', method: 'notifications/subscriptions/acknowledged', params });
  }

  function answer(id, method, params, send) {
    if (!isObject(params)) throw invalid('"params" must be an object.');
    const meta = isObject(params._meta) ? params._meta : undefined;
    const isNew = isModern(method, meta);
    if (isNew && method === 'subscriptions/listen') return subscribe(id, params, send);
    const methods = isNew ? modern : legacy;
    if (!Object.hasOwn(methods, method)) throw new ProtocolError(-32601, `Method not found: ${method.slice(0, 100)}`);
    const result = methods[method](params);
    return send({ jsonrpc: '2.0', id, result: isNew ? { resultType: 'complete', ...result, _meta: { [`${META}serverInfo`]: info } } : result });
  }

  /** Handles one message. Everything the server has to say goes through send(). */
  function receive(message, send) {
    if (Array.isArray(message)) {
      if (session !== '2025-03-26' || !message.length) return send(failure(undefined, -32600, 'Invalid request: batches are not supported.'));
      const replies = [];
      for (const one of message) {
        if (Array.isArray(one)) replies.push(failure(undefined, -32600, 'Invalid request: a batch inside a batch.'));
        else receive(one, (reply) => replies.push(reply));
      }
      return replies.length ? send(replies) : undefined;
    }
    const { jsonrpc, id, method, params = {} } = isObject(message) ? message : {};
    if (jsonrpc === '2.0' && method === undefined && ('result' in message || 'error' in message)) return undefined; // a reply, but we never ask anything
    const isNotification = isObject(message) && !Object.hasOwn(message, 'id');
    if (jsonrpc !== '2.0' || typeof method !== 'string' || !(isNotification || isId(id))) {
      return send(failure(id, -32600, 'Invalid request: expected a JSON-RPC 2.0 message with a method, and a string or integer id.'));
    }
    if (isNotification) {
      if (method === 'notifications/cancelled') streams.delete(params?.requestId);
      return undefined;
    }
    try {
      return answer(id, method, params, send);
    } catch (error) {
      if (error instanceof ProtocolError) return send(failure(id, error.code, error.message, error.data));
      log(error);
      return send(failure(id, -32603, 'Internal error'));
    }
  }

  /** Ends the open subscriptions, when the client closes the connection. */
  function close(send) {
    for (const id of streams) send({ jsonrpc: '2.0', id, result: { resultType: 'complete', _meta: { [`${META}subscriptionId`]: id } } });
    streams.clear();
  }

  return { receive, close };
}
