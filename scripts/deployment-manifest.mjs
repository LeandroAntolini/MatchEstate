import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Explicit source graph: never send .env, tests, legacy exports or local caches.
const root = path.resolve(import.meta.dirname, '..');
const included = new Set();
function include(file) {
  const absolute = path.resolve(root, file);
  if (!absolute.startsWith(root + path.sep)) throw new Error('Source outside project');
  const relative = path.relative(root, absolute).replaceAll('\\', '/');
  if (included.has(relative)) return;
  included.add(relative);
  if (!/\.(tsx?|css)$/.test(relative)) return;
  const source = fs.readFileSync(absolute, 'utf8');
  for (const match of source.matchAll(/(?:from\s*|import\s*(?:\(\s*)?)(['"])([^'"]+)\1/g)) {
    if (!match[2].startsWith('.')) continue;
    const base = path.resolve(path.dirname(absolute), match[2]);
    const resolved = [base, ...['.ts', '.tsx', '.css', '/index.ts', '/index.tsx'].map(ext => base + ext)]
      .find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
    if (!resolved) throw new Error('Missing source import: ' + match[2]);
    include(path.relative(root, resolved));
  }
}
for (const file of ['src/main.tsx', 'src/vite-env.d.ts', 'index.html', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts', 'vercel.json']) include(file);
for (const file of fs.readdirSync(path.join(root, 'public'))) if (fs.statSync(path.join(root, 'public', file)).isFile()) include('public/' + file);
const files = [...included].sort().map(file => ({ file, data: fs.readFileSync(path.join(root, file)).toString('base64'), encoding: 'base64' }));
const digest = crypto.createHash('sha256').update(JSON.stringify(files)).digest('hex');
const chunks = [];
for (const file of files) {
  for (let offset = 0; offset < file.data.length; offset += 12000) {
    const piece = { ...file, data: file.data.slice(offset, offset + 12000), part: offset / 12000 };
    let chunk = chunks.at(-1);
    if (!chunk || JSON.stringify(chunk).length + JSON.stringify(piece).length > 24000) chunks.push(chunk = []);
    chunk.push(piece);
  }
}
const index = process.argv.indexOf('--chunk');
if (index >= 0) process.stdout.write(JSON.stringify(chunks[Number(process.argv[index + 1])]));
else process.stdout.write(JSON.stringify({ digest, fileCount: files.length, chunks: chunks.length, bytes: files.reduce((sum, f) => sum + Buffer.byteLength(f.data, 'base64'), 0), paths: files.map(f => f.file) }));
