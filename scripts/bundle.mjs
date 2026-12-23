#!/usr/bin/env node
// Builds dist/cobblemon-mcp-<version>.mcpb, the file that Claude Desktop opens to install the server.
// Three files are brought up to date on the way: manifest.json, with the version and the list of tools, README.md, with the
// addresses of this version, and server.json, the entry of the MCP registry, with the address of the bundle and its SHA-256.
//
// An .mcpb file is a plain ZIP with manifest.json at its root. It is written here with Node alone, and always with
// the same dates and the same order: the same files and the same Node give the same bytes.
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { tools } from '../src/tools/index.mjs';

const ROOT = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT));
const write = (path, content) => writeFileSync(new URL(path, ROOT), content);
const json = (path) => JSON.parse(read(path));
const update = (path, changes) => write(path, `${JSON.stringify(Object.assign(json(path), changes), null, 2)}\n`);
const inside = (folder) => readdirSync(new URL(`${folder}/`, ROOT), { withFileTypes: true })
  .sort((a, b) => (a.name < b.name ? -1 : 1))
  .flatMap((entry) => (entry.isDirectory() ? inside(`${folder}/${entry.name}`) : [`${folder}/${entry.name}`]));

// ---- ZIP ----

const TABLE = Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n >>> 0;
});
const crc32 = (bytes) => (bytes.reduce((crc, byte) => TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

/** Numbers of 2 or 4 bytes, little-endian, as ZIP wants them: pack([2, 20], [4, crc]…). */
function pack(...fields) {
  const bytes = Buffer.alloc(fields.reduce((size, [width]) => size + width, 0));
  let at = 0;
  for (const [width, value] of fields) at = bytes.writeUIntLE(value, at, width);
  return bytes;
}

function zip(paths) {
  const [parts, directory] = [[], []];
  let offset = 0;
  for (const path of paths) {
    const [name, bytes] = [Buffer.from(path), read(path)];
    const packed = deflateRawSync(bytes, { level: 9 });
    const JANUARY_1980 = [[2, 0], [2, 0x21]]; // time and date: always the same
    const common = [[2, 20], [2, 0], [2, 8], ...JANUARY_1980, [4, crc32(bytes)], [4, packed.length], [4, bytes.length], [2, name.length], [2, 0]];
    parts.push(pack([4, 0x04034b50], ...common), name, packed);
    directory.push(pack([4, 0x02014b50], [2, 0x0314], ...common, [2, 0], [2, 0], [2, 0], [4, (0o100644 << 16) >>> 0], [4, offset]), name);
    offset += 30 + name.length + packed.length;
  }
  const size = directory.reduce((sum, part) => sum + part.length, 0);
  const end = pack([4, 0x06054b50], [2, 0], [2, 0], [2, paths.length], [2, paths.length], [4, size], [4, offset], [2, 0]);
  return Buffer.concat([...parts, ...directory, end]);
}

// ---- the bundle and the registry entry ----

const { version } = json('package.json');
update('manifest.json', { version, tools: tools.map(({ name, description }) => ({ name, description })) });
write('README.md', String(read('README.md')).replace(/(releases\/download\/v|cobblemon-mcp-)\d+\.\d+\.\d+/g, `$1${version}`));

const files = ['manifest.json', 'package.json', 'icon.png', 'README.md', 'LICENSE', ...inside('src'), ...inside('data')];
const bundle = zip(files);
const name = `cobblemon-mcp-${version}.mcpb`;
mkdirSync(new URL('dist/', ROOT), { recursive: true });
write(`dist/${name}`, bundle);

const { repository, packages: [entry] } = json('server.json');
const identifier = `${repository.url}/releases/download/v${version}/${name}`;
const fileSha256 = createHash('sha256').update(bundle).digest('hex');
update('server.json', { version, packages: [{ ...entry, identifier, fileSha256 }] });
console.log(`dist/${name}: ${files.length} files, ${bundle.length} bytes, SHA-256 ${fileSha256}`);
