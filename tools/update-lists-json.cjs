// Собирает lists.json из файлов списков: убирает дубли, пересчитывает count,
// добавляет пул (<сервис>-ip) рядом с каждым доменным списком, ставит все на
// "включено по умолчанию" кроме GitHub и сортирует по алфавиту названий.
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

// 1. Убрать дубли по id, сохранив первую запись (у неё исходные name_ru/description_ru).
const base = [];
const seen = new Set();
for (const entry of doc.domain_lists) {
  if (seen.has(entry.id)) continue;
  seen.add(entry.id);
  base.push(entry);
}

// 2. Доменные списки + их пулы.
const out = [];
let added = 0;
for (const entry of base) {
  if (entry.kind !== 'domains') continue;
  entry.count = countLines(path.join(dir, entry.file));
  out.push(entry);

  const ipsFile = entry.file.replace(/\.lst$/, '.ips.lst');
  const count = countLines(path.join(dir, ipsFile));
  if (count === 0) continue;
  const ipsId = entry.id + '-ip';
  const existing = base.find((e) => e.id === ipsId);
  out.push({
    id: ipsId,
    name_ru: (existing && existing.name_ru) || entry.name_ru + ' (IP)',
    file: ipsFile,
    count,
    default_on: true,
    kind: 'subnets',
    description_ru: entry.description_ru + ' — пул адресов, только пополняется',
    source: entry.source,
    source_name: entry.source_name,
  });
  added++;
}

// 3. Списки без доменов (например Telegram) переносятся как есть — кроме пулов,
// которые уже собраны на шаге 2 (иначе получаются дубли по id).
for (const entry of base) {
  if (entry.kind === 'domains') continue;
  if (out.some((e) => e.id === entry.id)) continue;
  entry.count = countLines(path.join(dir, entry.file));
  out.push(entry);
}

// 4. Все включены, кроме GitHub; порядок — по алфавиту названий.
for (const e of out) e.default_on = true; // слово владельца 08.12.2026: включены все плитки
out.sort((a, b) => a.name_ru.localeCompare(b.name_ru, 'ru'));

// 5. Пары сервис + пул IP: в базовую запись пишем same_as_ip (массив из id пула).
// steering-парсер в steer1.sh берёт same_as_ip[0] и склеивает плитки.
const byId = new Map(out.map((e) => [e.id, e]));
for (const e of out) {
  const ipMatch = /^(.+)-ip$/.exec(e.id);
  if (!ipMatch) continue;
  const base = byId.get(ipMatch[1]);
  if (base) base.same_as_ip = [e.id];
}

doc.domain_lists = out;
const now = new Date();
// Время — московское (UTC+3, без перехода на летнее), как в остальных наших документах.
const msk = new Date(now.getTime() + 3 * 3600 * 1000).toISOString();
doc.version = msk.slice(0, 16).replace('T', '_').replace(':', '-');
doc.generated_at = msk.slice(0, 19) + '+03:00';
fs.writeFileSync(jsonPath, JSON.stringify(doc, null, 2) + '\n', 'utf8');

console.log('записей: ' + out.length + ' (пулов: ' + added + '), version: ' + doc.version);
for (const e of out) {
  console.log(String(e.count).padStart(4) + '  ' + e.kind.padEnd(8) + (e.default_on ? 'on  ' : 'off ') + e.id.padEnd(20) + e.file);
}