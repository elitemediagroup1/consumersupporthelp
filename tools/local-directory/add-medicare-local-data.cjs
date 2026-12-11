'use strict';

const fs = require('node:fs');
const path = require('node:path');
const data = require('./cms-hospitals.json');
const root = path.resolve(__dirname, '../..');
const origin = 'https://consumersupporthelp.com';
const source = 'https://data.cms.gov/provider-data/dataset/xubh-q36u';
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link = (url, label) => '<a href="' + escape(url) + '">' + escape(label) + '</a>';
const routes = [];

function publish(route, title, description, content) {
  const file = path.join(root, route, 'index.html');
  const original = fs.readFileSync(file, 'utf8');
  const panel = /<article class="service-guide-panel">[\s\S]*?<\/article>/;
  if (!panel.test(original)) throw new Error('Expected a generated Medicare guide at ' + route);
  const out = original.replace(panel, () => '<article class="service-guide-panel" data-cms-local>' + content +
      '<p class="service-guide-note">Source: ' + link(source, 'CMS Hospital General Information') +
      '. Dataset retrieved December 11, 2026. Counts include acute care and critical access hospital records by the mailing city in CMS.</p></article>')
    .replace(/<title>[^<]*<\/title>/, () => '<title>' + escape(title) + ' | Consumer Support Help</title>')
    .replace(/(<meta name="description" content=")[^"]*"/, (_, prefix) => prefix + escape(description) + '"')
    .replace(/<meta name="robots" content="noindex,follow">/gi, '');
  if (/\bnoindex\b/i.test(out)) throw new Error('Noindex remains on ' + route);
  fs.writeFileSync(file, out);
  routes.push(origin + route);
}

for (const [stateSlug, [state, count, cities]] of Object.entries(data)) {
  const route = '/medicare/' + stateSlug + '/';
  const sorted = Object.entries(cities).sort((a, b) => b[1][1] - a[1][1]);
  const cityLinks = sorted.slice(0, 5).map(([slug, [city, n]]) =>
    '<li>' + link(route + slug + '/', city) + ': ' + n + ' hospital record' + (n === 1 ? '' : 's') + '</li>').join('');
  publish(route, 'Medicare Hospital and Plan Checks in ' + state,
    'Compare Medicare options in ' + state + ' with CMS hospital records and a checklist for checking hospital access.',
    '<h2>How can I compare hospital access in ' + escape(state) + '?</h2><p>The CMS dataset lists ' + count +
    ' acute care or critical access hospital records in ' + escape(state) + '. Use the state and city records to identify facilities, then confirm the exact location and plan network.</p>' +
    (cityLinks ? '<h2>Hospital records in selected cities</h2><ul>' + cityLinks + '</ul>' : '') +
    '<h2>Check the plan and the providers separately</h2><p>Start with ' + link('https://www.medicare.gov/plan-compare/', 'Medicare Plan Finder') +
    ' for your ZIP code. Ask the plan whether the hospital campus and treating clinicians are in network, and ask about referrals or prior authorization for scheduled care. With Original Medicare, confirm how the facility and clinicians participate in Medicare.</p>');
  for (const [citySlug, [city, n, facilities]] of sorted) {
    const rows = facilities.map(([name, street, zip, id]) => '<li><strong>' + escape(name) + '</strong><br>' +
      escape(street) + ', ' + escape(state) + ' ' + escape(zip) + '<br>' +
      link('https://www.medicare.gov/care-compare/details/hospital/' + id, 'Open the Medicare Care Compare listing') + '</li>').join('');
    publish(route + citySlug + '/', 'Medicare Hospital Checks in ' + city + ', ' + state,
      'Find CMS hospital records for ' + city + ' and learn how to verify each facility for your Medicare plan.',
      '<h2>Which hospital records does CMS list in ' + escape(city) + '?</h2><p>CMS lists ' + n +
      ' acute care or critical access hospital record' + (n === 1 ? '' : 's') + ' with this mailing city. ' +
      'These records identify facilities. Confirm the network and coverage directly with the plan.</p><ul class="service-guide-checks">' + rows +
      '</ul><h2>What to verify before scheduled care</h2><p>Give the plan the exact hospital name and address above and the name of the treating clinician. Ask about network status, referrals, prior authorization and your cost-sharing. Compare plans using your home ZIP code.</p>');
  }
}
const file = path.join(root, 'sitemap.xml');
const xml = fs.readFileSync(file, 'utf8');
const existing = new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x => x[1]));
const additions = routes.filter(url => !existing.has(url)).map(url => '  <url><loc>' + url + '</loc><lastmod>2026-12-11</lastmod></url>');
fs.writeFileSync(file, xml.replace('</urlset>', additions.join('\n') + '\n</urlset>'));
console.log('Validated CMS-backed content on ' + routes.length + ' Medicare state and city guides.');
