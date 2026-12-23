#!/usr/bin/env node
// Entry point: MCP over stdio. One JSON message per line on stdin, one per line on stdout, and nothing else on stdout.
// No network access, no file written, no telemetry.
import { readFileSync } from 'node:fs';
import { createServer, failure } from './protocol.mjs';
import { instructions, tools } from './tools/index.mjs';

const LONGEST = 1_000_000; // characters in one message; a real one has a few hundred
const { name, version, homepage } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

const server = createServer({
  info: { name, title: 'Cobblemon data', version, websiteUrl: homepage },
  instructions,
  tools,
  log: (error) => process.stderr.write(`${error?.stack ?? error}\n`),
});
const send = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);

let rest = ''; // the beginning of a line whose end has not arrived yet
let tooLong = false;

function read(line) {
  if (tooLong || line.length > LONGEST) {
    tooLong = false;
    return send(failure(undefined, -32600, `Invalid request: a message cannot have more than ${LONGEST} characters.`));
  }
  if (!line.trim()) return undefined;
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return send(failure(undefined, -32700, 'Parse error: each line must be one complete JSON message.'));
  }
  return server.receive(message, send);
}

process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  const lines = chunk.split('\n');
  lines[0] = rest + lines[0];
  rest = lines.pop();
  lines.forEach(read);
  if (rest.length > LONGEST) [rest, tooLong] = ['', true];
});
process.stdin.on('end', () => {
  if (rest) read(rest);
  server.close(send); // with stdin closed, nothing keeps the process alive: it exits by itself
});
process.stdout.on('error', () => process.exit()); // the client is gone
