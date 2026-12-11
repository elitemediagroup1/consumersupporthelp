'use strict';

const fs = require('node:fs');
const path = require('node:path');
const verticals = require('./verticals.cjs');

const root = path.resolve(__dirname, '../..');
const origin = 'https://consumersupporthelp.com';
const locator = '/local-services/';
const sitemap = path.join(root, 'sitemap.xml');
const census = 'https://www.census.gov/data/tables/time-series/demo/popest/2020s-total-cities-and-towns.html';
const hawaii = 'https://files.hawaii.gov/dbedt/economic/archive/databook/db2024/section01.pdf';
const slug = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link = (url, label) => '<a href="' + escape(url) + '">' + escape(label) + '</a>';
const currentRoutes = new Set();
const states = new Map();
for (const row of fs.readFileSync(path.join(__dirname, 'places.tsv'), 'utf8').trim().split('\n')) {
  const [state, place, population] = row.split('\t');
  if (!states.has(state)) states.set(state, []);
  states.get(state).push([place, Number(population)]);
}

const priority = {
  'home-security': { Washington: ['Seattle', 'Tacoma'], Kansas: ['Wichita'], Connecticut: ['Hartford', 'New Haven'] },
  'pest-control': { Washington: ['Seattle'], Minnesota: ['Minneapolis'], 'New Jersey': ['Newark'], Ohio: ['Columbus'], Florida: ['Jacksonville'], Arizona: ['Tucson'], Alabama: ['Huntsville'] },
  'final-expense': { Wyoming: ['Cheyenne'], Nebraska: ['Omaha'], Missouri: ['Columbia'], Kansas: ['Wichita'], Louisiana: ['Lafayette'] },
  'auto-insurance': { Wyoming: ['Casper', 'Cheyenne'], Alaska: ['Juneau'], Montana: ['Great Falls'] },
  'home-insurance': { Alaska: ['Juneau'], Wyoming: ['Casper', 'Cheyenne'], Montana: ['Great Falls', 'Billings'] },
};
const localState = (vertical, state) => '/' + vertical + '/' + slug(state) + '/';

function document(route, title, description, crumbs, body) {
  const schema = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map(([label, href], i) => ({'@type':'ListItem', position:i+1, name:label, item:origin+href})),
  }).replaceAll('<', '\\u003c');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)} | Consumer Support Help</title><meta name="description" content="${escape(description)}"><link rel="canonical" href="${origin+route}">
<link rel="stylesheet" href="/assets/style.css"><script type="application/ld+json">${schema}</script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-M3FTEYNNQ0"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','G-M3FTEYNNQ0');</script>
<script defer src="/assets/script.js"></script></head><body><div id="site-header"></div>
<main class="container" style="max-width:820px;padding-block:3rem"><nav aria-label="Breadcrumb">${crumbs.slice(0,-1).map(([label, href]) => link(href,label)).join(' / ')}</nav>
<h1>${escape(title)}</h1>
${body}</main><div id="site-footer"></div></body></html>\n`;
}

function save(route, title, description, crumbs, body, existingSection = '') {
  const file = path.join(root, route, 'index.html');
  currentRoutes.add(route);
  if (fs.existsSync(file)) {
    const existing = fs.readFileSync(file, 'utf8');
    if (existingSection && !existing.includes('id="local-service-directory"')) {
      const end = existing.includes('</main>') ? '</main>' : '</body>';
      fs.writeFileSync(file, existing.replace(end, existingSection + end));
    }
    return;
  }
  fs.mkdirSync(path.dirname(file), {recursive:true});
  fs.writeFileSync(file, document(route, title, description, crumbs, body));
}

function list(items) {
  return '<ul>' + items.map(([url, label]) => '<li>' + link(url,label) + '</li>').join('') + '</ul>';
}

if (states.size !== 50 || Object.keys(verticals).length !== 19) throw new Error('Expected 50 states and 19 verticals');
const finderData = {
  services: Object.entries(verticals).map(([id, [name]]) => [id, name]),
  states: [...states].map(([state, places]) => [
    slug(state), state, places.map(([city]) => [slug(city), city])
      .sort((a,b) => a[1].localeCompare(b[1], 'en-US')),
  ]),
};
const homepagePath = path.join(root, 'index.html');
const finderBlock = /<!-- local-finder-data -->[\s\S]*?<!-- \/local-finder-data -->/;
const homepageHtml = fs.readFileSync(homepagePath, 'utf8');
if (!finderBlock.test(homepageHtml)) throw new Error('Missing homepage finder markup');
fs.writeFileSync(homepagePath, homepageHtml.replace(finderBlock, () =>
  '<!-- local-finder-data -->\n<script id="local-guide-data" type="application/json">' +
  JSON.stringify(finderData).replaceAll('<', '\\u003c') +
  '</script>\n<!-- /local-finder-data -->'));
const rootCrumbs = [['Home','/'], ['Local guides',locator]];
save(locator, 'Browse consumer guides by state', 'Find insurance, benefits and home-service guidance by state and city.', rootCrumbs,
  '<p>Choose a service to browse state and city planning guides.</p>' +
  list(Object.entries(verticals).map(([id, [name]]) => [locator + id + '/', name])));

for (const [id, [name, question, answer, checklist, sourceLabel, sourceUrl]] of Object.entries(verticals)) {
  const national = '/' + id;
  const landing = locator + id + '/';
  const directoryCrumbs = [...rootCrumbs, [name, landing]];
  save(landing, name + ' by State', 'Browse ' + name.toLowerCase() + ' guidance across the 50 states.', directoryCrumbs,
    '<p>Choose your state for local starting points and questions to ask.</p>' +
    list([...states.keys()].map(state => [localState(id,state), state])) +
    '<p>' + link(national, 'Read the national ' + name + ' guide') + '</p>');
  const rootFile = path.join(root, id + '.html');
  if (!fs.existsSync(rootFile)) throw new Error('Missing national vertical ' + national);
  const homepage = fs.readFileSync(rootFile,'utf8');
  if (!homepage.includes('id="browse-local-service"')) {
    const end = homepage.includes('</main>') ? '</main>' : '</body>';
    fs.writeFileSync(rootFile, homepage.replace(end,
      '<section class="container" id="browse-local-service" style="padding-block:1.5rem"><h2>Find local guidance</h2><p>' +
      link(landing,'Browse ' + name + ' by state') + '</p></section>' + end));
  }
  for (const [state, places] of states) {
    if (places.length !== 10 || new Set(places.map(([city])=>slug(city))).size !== 10) throw new Error('Expected 10 unique places in ' + state);
    const preferred = priority[id]?.[state] || [];
    const sorted = [...places].sort(([a],[b]) => (preferred.indexOf(a)+1 || 100) - (preferred.indexOf(b)+1 || 100));
    const stateRoute = localState(id,state);
    const stateCrumbs = [...directoryCrumbs, [state,stateRoute]];
    const stateOffice = 'https://www.usa.gov/states/' + slug(state);
    const stateResources = '<p>' + link(stateOffice, state + ' government and agency directory') + ' · ' + link(sourceUrl, sourceLabel) + '</p>';
    const answerBlock = '<h2>' + escape(question) + '</h2><p>' + escape(answer) + '</p><h2>What should I ask before taking the next step?</h2><p>' + escape(checklist) + '</p>';
    const cityLinks = '<section id="local-service-directory"><h2>Browse ' + escape(state) + ' cities and communities</h2>' +
      list(sorted.map(([city]) => [stateRoute+slug(city)+'/', city])) + '</section>';
    save(stateRoute, name + ' in ' + state, 'Find ' + state + ' starting points for ' + name.toLowerCase() + ', including ten city and community guides.', stateCrumbs,
      '<p>Use this guide to prepare questions and find official resources. Confirm options for your address before making a decision.</p>' +
      answerBlock + stateResources + cityLinks, cityLinks);
    for (const [city, population] of sorted) {
      const route = stateRoute + slug(city) + '/';
      const year = state === 'Hawaii' ? '2020 Census' : '2025 Census population estimate';
      const source = state === 'Hawaii' ? hawaii : census;
      save(route, name + ' in ' + city + ', ' + state,
        'Find ' + name.toLowerCase() + ' planning guidance for ' + city + ', with questions to ask and official resources for ' + state + '.',
        [...stateCrumbs, [city,route]],
        '<p>Start with your ' + escape(city) + ' address and ZIP code when checking local requirements, service availability or eligibility.</p>' +
        answerBlock + '<h2>Where can I check local requirements?</h2>' + stateResources +
        '<p>Area reference: ' + escape(population.toLocaleString('en-US')) + ' residents in ' + escape(city) + ' (' + link(source,year) + ').</p>' +
        '<p>' + link(stateRoute,'Browse more ' + state + ' cities') + ' · ' + link(national,'Read the national ' + name + ' guide') + '</p>');
    }
  }
}

if (currentRoutes.size !== 10470) throw new Error('Unexpected local directory size: ' + currentRoutes.size);
let xml = fs.readFileSync(sitemap, 'utf8');
const listed = new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]));
const additions = [...currentRoutes].filter(route => !listed.has(origin + route)).map(route => '  <url><loc>' + origin + route + '</loc></url>');
xml = xml.replace('</urlset>', additions.join('\n') + '\n</urlset>');
fs.writeFileSync(sitemap, xml);
console.log('Validated 19 verticals × 50 states × 10 city or community pages, plus directory pages.');
