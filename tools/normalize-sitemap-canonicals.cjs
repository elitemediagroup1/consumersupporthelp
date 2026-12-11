const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const origin = 'https://consumersupporthelp.com';
const sitemap = path.join(root, 'sitemap.xml');
const xml = fs.readFileSync(sitemap, 'utf8');
let changes = 0;

for (const match of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
  const url = new URL(match[1]);
  if (url.origin !== origin) continue;
  const route = url.pathname.slice(1);
  const file = path.join(root, route.endsWith('/') || !route ? route + 'index.html' : route + '.html');
  if (!fs.existsSync(file)) continue;
  const html = fs.readFileSync(file, 'utf8');
  const canonical = /<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/i;
  const tag = '<link rel="canonical" href="' + url.href + '">';
  const existing = canonical.exec(html)?.[0];
  const href = existing?.match(/\bhref=["']([^"']+)["']/i)?.[1];
  // Preserve intentionally different canonicals and noindexed pages.
  if (/<meta\b(?=[^>]*\bname=["']robots["'])(?=[^>]*\bcontent=["'][^"']*\bnoindex\b)[^>]*>/i.test(html)) continue;
  if (existing && (!href || new URL(href, origin).href !== url.href || href === url.href)) continue;
  const output = existing ? html.replace(canonical, tag) : html.replace(/<\/head>/i, tag + '\n</head>');
  if (output !== html) { fs.writeFileSync(file, output); changes++; }
}

fs.writeFileSync(sitemap, xml.replace(/(<loc>https:\/\/consumersupporthelp\.com\/final-expense<\/loc>\s*<lastmod>)[^<]+/, (_match, prefix) => prefix + '2026-12-10'));
console.log('Normalized canonical tags on ' + changes + ' sitemap pages.');
