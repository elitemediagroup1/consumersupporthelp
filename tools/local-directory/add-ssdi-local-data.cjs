'use strict';

const fs = require('node:fs');
const path = require('node:path');
const [states, places] = require('./ssa-field-offices.json');
const root = path.resolve(__dirname, '../..');
const origin = 'https://consumersupporthelp.com';
const source = 'https://www.ssa.gov/data/FO-RS-Address-Open-Close-Time-App-Devs.html';
const locator = 'https://www.ssa.gov/locator/';
const sitemapFile = path.join(root, 'sitemap.xml');
const sitemap = fs.readFileSync(sitemapFile, 'utf8');
const current = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]));
const entries = [];
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

for (const [geo, values] of Object.entries({...states, ...places})) {
  const route = '/ssdi/' + geo + '/';
  if (current.has(origin + route)) continue;
  const file = path.join(root, route, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const marker = /<article class="service-guide-panel">/;
  const robots = /<meta name="robots" content="noindex,follow">/gi;
  const heading = html.match(/<h1>([^<]+)<\/h1>/)?.[1];
  if (!heading || !marker.test(html) || !robots.test(html) || !html.includes('href="' + origin + route + '"')) {
    throw new Error('Unexpected SSDI guide markup at ' + route);
  }
  const listings = places[geo] ?
    '<p>Selected addresses from the SSA directory for this area.</p><ul>' + values.map(([city, street, zip]) =>
      '<li><strong>' + escape(street) + '</strong><br>' + escape(city) + ' ' + escape(zip) + '</li>').join('') + '</ul>' :
    '<p>We found ' + values[0] + ' field-office records with a street address and ZIP code in the state. The city guides below show selected offices.</p><ul>' +
    Object.keys(values[1]).slice(0, 5).map(slug => '<li><a href="' + route + slug + '/">' + escape(values[1][slug][0]) + '</a></li>').join('') + '</ul>';
  const guide = '<section class="service-guide-panel" data-ssa-local><h2>Where can I get help with an SSDI application?</h2>' +
    '<p>Use the <a href="' + locator + '">Social Security office locator</a> with your home ZIP code to confirm the office that serves you and check appointment options before visiting.</p>' + listings +
    '<h3>What should I have ready?</h3><p>If you are starting a claim, review <a href="https://www.ssa.gov/disability">SSA’s disability application instructions</a> and gather provider contact information, dates of treatment and a recent work history. If you already filed, have your SSA notices available so you can ask about a specific request or deadline.</p>' +
    '<p class="service-guide-note"><a href="' + source + '">Social Security Administration field office data</a>, retrieved December 11, 2026.</p></section>';
  fs.writeFileSync(file, html.replace(robots, '').replace(marker, () => guide + '<article class="service-guide-panel">')
    .replace(/(<meta name="description" content=")[^"]*"/, (_, prefix) => prefix + heading + '. Find official Social Security offices, confirm the office for your ZIP code and prepare for an SSDI application."'));
  entries.push('  <url><loc>' + origin + route + '</loc><lastmod>2026-12-11</lastmod></url>');
}
fs.writeFileSync(sitemapFile, sitemap.replace('</urlset>', entries.join('\n') + '\n</urlset>'));
console.log('Validated ' + entries.length + ' SSDI guides with official field office data.');
