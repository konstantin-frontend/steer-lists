// Печатает домены из .lst, которые не разрешаются (их в пул адресов не положить).
// usage: node find-unresolved.cjs <каталог> [файл1 файл2 ...]
const fs = require('fs');
const path = require('path');
const dns = require('dns').promises;

const dir = process.argv[2];
const only = process.argv.slice(3);

function entriesOf(file) {
  return fs
    .readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
}

async function main() {
  const files = (only.length ? only : fs.readdirSync(dir).filter((f) => f.endsWith('.lst') && !f.endsWith('.ips.lst')))
    .map((f) => path.join(dir, f));
  for (const file of files) {
    const bad = [];
    for (const host of entriesOf(file)) {
      if (/^[0-9]/.test(host)) continue;
      try {
        await dns.resolve4(host);
      } catch {
        bad.push(host);
      }
    }
    console.log(path.basename(file) + ': ' + (bad.length ? bad.join(', ') : 'ok'));
  }
}

main().catch((e) => {
  console.error('error: ' + e.message);
  process.exit(1);
});