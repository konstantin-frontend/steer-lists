// Дополняет lists.json записями пулов адресов (<сервис>.ips.lst, kind: subnets),
// пересчитывает count у доменных списков и обновляет version/generated_at.
// usage: node update-lists-json.cjs <каталог steer-lists>
const fs = require('fs');
const path = require('path');

const dir = process.argv[2];
if (!dir) {
  console.error('укажите каталог steer-lists');
  process.exit(2);
}

const jsonPath = path.join(dir, 'lists.json');
const doc = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));

/** Число содержательных строк в файле списка. */
function countLines(file) {
  if (!fs.existsSync(file)) return 0;
  return fs
    .readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#')).length;
}

const out = [];
let added = 0;
let fixed = 0;
for (const entry of doc.domain_lists) {
  entry.count = countLines(path.join(dir, entry.file));
  fixed++;
  out.push(entry);
  if (entry.kind !== 'domains') continue;
  const ipsFile = entry.file.replace(/\.lst$/, '.ips.lst');
  const count = countLines(path.join(dir, ipsFile));
  if (count === 0) continue;
  if (out.some((e) => e.id === entry.id + '-ip')) continue;
  out.push({
    id: entry.id + '-ip',
    name_ru: entry.name_ru + ' (IP)',
    file: ipsFile,
    count,
    default_on: entry.default_on,
    kind: 'subnets',
    description_ru: entry.description_ru + ' — пул адресов как страховка доменам',
    source: entry.source,
    source_name: entry.source_name,
  });
  added++;
}

doc.domain_lists = out;
// Все списки включены по умолчанию, кроме GitHub (слово владельца 01.12.2026),
// а порядок — по алфавиту названий: пул идёт сразу за своим сервисом.
for (const e of out) e.default_on = /^github/i.test(e.id) ? false : true;
out.sort((a, b) => a.name_ru.localeCompare(b.name_ru, 'ru'));
const now = new Date();
doc.version = now.toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
doc.generated_at = now.toISOString().replace(/\.\d{3}Z$/, 'Z');
fs.writeFileSync(jsonPath, JSON.stringify(doc, null, 2) + '\n', 'utf8');

console.log('записей было ' + (out.length - added) + ', стало ' + out.length + ' (добавлено пулов: ' + added + ')');
console.log('version: ' + doc.version);
for (const e of out) console.log(String(e.count).padStart(4) + '  ' + e.kind.padEnd(8) + e.id.padEnd(20) + e.file);