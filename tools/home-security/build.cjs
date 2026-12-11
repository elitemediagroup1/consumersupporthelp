const fs = require('node:fs');
const path = require('node:path');
const cityGuides = require('./city-guides.json');
const buyerGuides = require('./buyer-guides.json');
const { areas, excluded } = require('./coverage.json');

const root = path.resolve(__dirname, '../..');
const folder = path.join(root, 'home-security');
const hub = path.join(root, 'home-security.html');
const sitemap = path.join(root, 'sitemap.xml');
const origin = 'https://consumersupporthelp.com';
const marker = '<!-- Generated from tools/home-security/coverage.json -->';
const url = slug => '/home-security/' + slug + '/';
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
function replaceRegion(file, label, content) {
  const source = fs.readFileSync(file, 'utf8');
  const start = '<!-- ' + label + ' -->';
  const end = '<!-- /' + label + ' -->';
  const a = source.indexOf(start);
  const b = source.indexOf(end);
  if (a < 0 || b <= a) throw new Error('Missing ' + label + ' in ' + file);
  fs.writeFileSync(file, source.slice(0, a + start.length) + '\n' + content + '\n' + source.slice(b));
}

const links = areas.map(area => '<a class="pill pill-link" href="' + url(area.slug) + '">' + escape(area.name) + '</a>');
replaceRegion(hub, 'home-security-directory', links.join('\n'));
replaceRegion(hub, 'home-security-exclusions', excluded.join(', ') + '.');
replaceRegion(hub, 'home-security-schema', '<script type="application/ld+json">' + JSON.stringify({
  '@context': 'https://schema.org', '@type': 'Service', name: 'Home Security System Help',
  description: 'Home security planning guidance and homeowner callback options.',
  areaServed: areas.map(area => ({ '@type': 'AdministrativeArea', name: area.name })),
  provider: { '@type': 'Organization', name: 'Consumer Support Help' }
}) + '</script>');

for (const area of areas) {
  const dest = path.join(folder, area.slug, 'index.html');
  // Retain established state hubs with local articles and city navigation.
  if (fs.existsSync(dest) && !fs.readFileSync(dest, 'utf8').includes(marker)) continue;
  const template = fs.readFileSync(path.join(__dirname, 'state.template'), 'utf8');
  const guide = buyerGuides[area.code];
  const canonical = origin + url(area.slug);
  const title = area.name + ' Home Security | ' + guide.heading;
  const description = area.name + ' home security quotes. ' + guide.advice.split(/(?<=\.) /)[0];
  const breadcrumb = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [['Home', origin + '/'], ['Home security', origin + '/home-security'], [area.name, canonical]]
      .map(([name, item], index) => ({ '@type': 'ListItem', position: index + 1, name, item }))
  };
  const values = {
    title: escape(title), description: escape(guide.searchDescription || description),
    socialDescription: escape(description), heading: escape(guide.heading), advice: escape(guide.advice),
    office: escape(guide.office), breadcrumb: JSON.stringify(breadcrumb).replaceAll('<', '\\u003c'),
    marker, name: escape(area.name), canonical,
    intro: 'Homeowners can request information about monitored alarms, camera installation and current offers. The provider confirms availability for your address.',
    action: '<a class="btn btn-primary" href="/home-security-quote/?state=' + area.code + '">Get my free quote</a><p>After you submit your contact details, a specialist can call about home security pricing.</p>'
  };
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in values)) throw new Error('Unknown template field: ' + key);
    return values[key];
  }));
}
// Publish city guides only where the site's coverage checker has a ZIP example.
const checker = fs.readFileSync(path.join(root, 'netlify/functions/lucy-security-chat.js'), 'utf8');
const zipList = checker.match(/const COVERED_ZIPS = new Set\(\[([^\]]+)\]\)/);
if (!zipList) throw new Error('Home security ZIP coverage list missing');
const coveredZips = new Set(zipList[1].split(',').map(Number));
for (const guide of cityGuides) {
  const area = areas.find(candidate => candidate.slug === guide.state);
  if (!area || !coveredZips.has(Number(guide.sampleZip))) {
    throw new Error('Unverified city market: ' + guide.city);
  }
  const route = url(guide.state) + guide.slug + '/';
  const canonical = origin + route;
  const title = 'Home Security in ' + guide.city + ', ' + area.code + ' | Consumer Support Help';
  const description = 'Compare home security and monitoring in ' + guide.city + '. Read local alarm guidance and check options for your address.';
  const stateLink = url(area.slug);
  const breadcrumbs = [['Home','/'], ['Home security','/home-security'], [area.name,stateLink], [guide.city,route]];
  const schema = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: breadcrumbs.map(([name, item], i) => ({'@type':'ListItem', position:i + 1, name, item:origin + item}))
  }).replaceAll('<', '\\u003c');
  const dest = path.join(folder, guide.state, guide.slug, 'index.html');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}</title><meta name="description" content="${escape(description)}">
<link rel="canonical" href="${canonical}"><link rel="stylesheet" href="/assets/style.css">
<script type="application/ld+json">${schema}</script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-M3FTEYNNQ0"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','G-M3FTEYNNQ0');</script>
<script defer src="/assets/home-security-referral.js"></script><script defer src="/assets/script.js"></script></head>
<body><div id="site-header"></div><main class="container" style="max-width:780px;padding-block:3rem">
<nav aria-label="Breadcrumb">${breadcrumbs.slice(0,-1).map(([name, href]) => '<a href="' + href + '">' + escape(name) + '</a>').join(' / ')}</nav>
<h1>Home security in ${escape(guide.city)}</h1>
<p>Plan your alarm or camera installation, compare monitoring terms, and ask a specialist to check availability for your address.</p>
<h2>${escape(guide.question)}</h2><p>${escape(guide.answer)}</p>
<p><a href="${escape(guide.source)}">Read ${escape(guide.city)}’s official alarm guidance</a></p>
<h2>What should I compare before signing?</h2><p>${escape(guide.comparison)}</p>
<p><a href="/home-security-quote/?state=${area.code}" class="btn btn-primary">Request an address-specific quote</a></p>
<p><a href="${stateLink}">Compare home security options in ${escape(area.name)}</a></p>
</main><div id="site-footer"></div></body></html>
`);
}
for (const state of new Set(cityGuides.map(guide => guide.state))) {
  const file = path.join(folder, state, 'index.html');
  const links = cityGuides.filter(guide => guide.state === state).map(guide =>
    '<li><a href="' + url(state) + guide.slug + '/">' + escape(guide.city) + ' home security guide</a></li>');
  const html = fs.readFileSync(file, 'utf8').replace('</main>', '<section><h2>Local home security guides</h2><ul>' + links.join('') + '</ul></section></main>');
  fs.writeFileSync(file, html);
}
const quotePage = path.join(root, 'home-security-quote/index.html');
replaceRegion(quotePage, 'home-security-state-options', areas.map(a => '          <option value="' + a.code + '">' + escape(a.name) + '</option>').join('\n'));
const locations = [];
for (const area of areas) {
  const statePath = url(area.slug);
  locations.push(statePath);
  for (const city of fs.readdirSync(path.join(folder, area.slug), { withFileTypes: true })) {
    if (city.isDirectory() && fs.existsSync(path.join(folder, area.slug, city.name, 'index.html'))) {
      locations.push(statePath + city.name + '/');
    }
  }
}
replaceRegion(sitemap, 'home-security-locations', locations.map(p => '  <url><loc>' + origin + p + '</loc></url>').join('\n'));
