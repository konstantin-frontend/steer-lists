// Резолвит домены из списков steer в пул адресов и пишет рядом <имя>.ips.lst.
// Списки с kind: subnets (готовые подсети, как Telegram) не трогает.
// usage: node build-ip-pools.cjs <каталог со списками>
const fs = require('fs');
const path = require('path');
const dns = require('dns').promises;

const dir = process.argv[2];
if (!dir) {
  console.error('укажите каталог');
  process.exit(2);
}

const CDN_HINTS = [
  'cloudflare', 'cloudfront', 'fastly', 'akamai', 'google', 'gstatic',
  'amazonaws', 'azureedge', 'vercel', 'netlify',
];

/** Прочитать имя/about/on и строки домены из .lst. */
function parseList(file) {
  const text = fs.readFileSync(file, 'utf8');
  const lines = text.split(/\r?\n/);
  const meta = { name: '', about: '', on: 'yes' };
  const entries = [];
  for (const raw of lines) {
    const ln = raw.trim();
    if (!ln) continue;
    const m = /^#\s*(name|about|on):\s*(.*)$/i.exec(ln);
    if (m) {
      meta[m[1].toLowerCase()] = m[2].trim();
      continue;
    }
    if (ln.startsWith('#')) continue;
    entries.push(ln);
  }
  return { meta, entries };
}

/** Похоже ли на уже готовую подсеть или адрес, а не на домен. */
function isAddress(entry) {
  return /^[0-9a-fA-F:.]+\/[0-9]{1,3}$/.test(entry) || /^[0-9]{1,3}(\.[0-9]{1,3}){3}$/.test(entry);
}

async function main() {
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.lst') && !f.endsWith('.ips.lst'));
const report = [];

for (const file of files) {
  const { meta, entries } = parseList(path.join(dir, file));
  if (/subnets/i.test(meta.about) || entries.every(isAddress)) {
    report.push({ file, skip: 'уже подсети' });
    continue;
  }
  const ips = new Set();
  const failed = [];
  for (const host of entries) {
    if (isAddress(host)) {
      ips.add(host);
      continue;
    }
    try {
      const rows = await dns.resolve4(host, { ttl: true });
      for (const r of rows) ips.add(r.address + '/32');
    } catch {
      failed.push(host);
    }
  }
  const base = file.replace(/\.lst$/, '');
  // Ручные пины: адреса, которые нужны в маршруте всегда, даже если DNS их
  // сейчас не отдаёт (api.deepai.org отвечает разным наборам в зависимости от пути).
  const manualFile = path.join(dir, base + '.manual.lst');
  if (fs.existsSync(manualFile)) {
    for (const ln of fs.readFileSync(manualFile, 'utf8').split(/\r?\n/)) {
      const v = ln.trim();
      if (!v || v.startsWith('#')) continue;
      ips.add(v.includes('/') ? v : v + '/32');
    }
  }
  if (ips.size === 0) {
    report.push({ file, skip: 'ничего не разрешилось', failed: failed.length });
    continue;
  }
  const outFile = path.join(dir, base + '.ips.lst');
  // Пул только растёт (слово владельца 01.12.2026): адреса из прошлого прогона остаются
  // навсегда, даже если DNS их больше не отдаёт. Лишний адрес в туннеле безвреден,
  // а пропавший — это снова прямое соединение и гео-блок.
  if (fs.existsSync(outFile)) {
    for (const ln of fs.readFileSync(outFile, 'utf8').split(/\r?\n/)) {
      const v = ln.trim();
      if (!v || v.startsWith('#')) continue;
      ips.add(v);
    }
  }
  const body = [
    '# name: ' + (meta.name || base) + ' (IP)',
    '# about: пул адресов для ' + file + ', собран ' + new Date().toISOString().slice(0, 10),
    '# on: ' + (meta.on || 'yes'),
    '',
    ...[...ips].sort(),
    '',
  ].join('\n');
  fs.writeFileSync(outFile, body, 'utf8');
  report.push({ file, out: path.basename(outFile), ips: ips.size, failed: failed.length });
}

console.log('файл'.padEnd(20) + 'адресов  не разрешилось  результат');
for (const r of report) {
  if (r.skip) {
    console.log(r.file.padEnd(20) + '-'.padStart(7) + '-'.padStart(16) + '  ' + r.skip);
  } else {
    console.log(r.file.padEnd(20) + String(r.ips).padStart(7) + String(r.failed).padStart(16) + '  ' + r.out);
  }
}
}

main().catch((e) => {
  console.error('ошибка: ' + e.message);
  process.exit(1);
});