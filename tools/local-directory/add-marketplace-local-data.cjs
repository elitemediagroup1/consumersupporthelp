'use strict';

const fs = require('node:fs');
const path = require('node:path');
const [states, places] = require('./cms-marketplace.json');
const root = path.resolve(__dirname, '../..');
const origin = 'https://consumersupporthelp.com';
const source = 'https://www.cms.gov/data-research/statistics-trends-reports/marketplace-products/2026-marketplace-open-enrollment-period-public-use-files';
const sitemapFile = path.join(root, 'sitemap.xml');
const sitemap = fs.readFileSync(sitemapFile, 'utf8');
const current = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]));
const entries = [];
const format = new Intl.NumberFormat('en-US');
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

for (const [geo, counts] of Object.entries({...states, ...places})) {
  const route = '/aca/' + geo + '/';
  if (current.has(origin + route)) continue;
  const file = path.join(root, route, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const marker = /<article class="service-guide-panel">/;
  const robots = /<meta name="robots" content="noindex,follow">/gi;
  const heading = html.match(/<h1>([^<]+)<\/h1>/)?.[1];
  if (!heading || !marker.test(html) || !robots.test(html) || !html.includes('href="' + origin + route + '"')) {
    throw new Error('Unexpected Marketplace guide markup at ' + route);
  }
  const state = geo.split('/')[0];
  const totals = places[geo] ? counts : [[heading.split(' in ').at(-1), ...counts]];
  const rows = totals.map(([label, all, joined, renewed]) => '<li><strong>' + escape(label) + '</strong> · ' +
    format.format(all) + ' plan selections' + (Number.isInteger(joined) && Number.isInteger(renewed) ?
    ', including ' + format.format(joined) + ' new and ' + format.format(renewed) + ' renewing consumers' : '') + '.</li>').join('');
  const portal = state === 'oregon' ? '<a href="https://explorehealthor.gov/">ExploreHealthOR.gov</a> for 2027 coverage' :
    '<a href="https://www.healthcare.gov/marketplace-in-your-state/">the official Marketplace directory</a> to find your state’s enrollment site';
  const guide = '<section class="service-guide-panel" data-marketplace-local><h2>Where should I shop for Marketplace coverage?</h2><p>Use ' + portal +
    '. Enter your home ZIP code and coverage year before you compare plans. If a city spans more than one county, the actual address matters.</p>' +
    '<h3>What did CMS report during 2026 open enrollment?</h3><ul>' + rows + '</ul><p>These historical counts reflect selections during open enrollment, including renewals. ' +
    'For a new quote, check your household’s current application, the plans offered at your address, and whether your doctors and prescriptions are covered.</p>' +
    '<p class="service-guide-note"><a href="' + source + '">CMS 2026 Marketplace Open Enrollment Period public use files</a>.</p></section>';
  fs.writeFileSync(file, html.replace(robots, '').replace(marker, () => guide + '<article class="service-guide-panel">')
    .replace(/(<meta name="description" content=")[^"]*"/, (_, prefix) => prefix + heading + '. Find your official enrollment site, review local CMS plan-selection figures and learn what to check by ZIP code."'));
  entries.push('  <url><loc>' + origin + route + '</loc><lastmod>2026-12-11</lastmod></url>');
}
fs.writeFileSync(sitemapFile, sitemap.replace('</urlset>', entries.join('\n') + '\n</urlset>'));
console.log('Validated ' + entries.length + ' ACA guides with Marketplace enrollment data.');
