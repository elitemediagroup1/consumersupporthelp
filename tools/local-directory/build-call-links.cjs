'use strict';

const fs = require('node:fs');
const path = require('node:path');
const dids = require('./dids.json');
const verticals = require('./verticals.cjs');
const root = path.resolve(__dirname, '../..');
const aliases = {
  'final-expense-tv': 'final-expense',
  'home-insurance-quote': 'home-insurance',
  'home-security-quote': 'home-security',
  'ars-hvac': 'hvac',
};
const digits = /^1\d{10}$/;
const tel = /tel:\+?(\d{10,15})(?!\d)/gi;
const format = number => '(' + number.slice(1,4) + ') ' + number.slice(4,7) + '-' + number.slice(7);
const forms = number => {
  const [, a, b, c] = number.match(/^1?(\d{3})(\d{3})(\d{4})$/) || [];
  if (!a) return [number];
  return ['+'+number, number, '1-'+a+'-'+b+'-'+c, '1 '+a+' '+b+' '+c,
    '('+a+') '+b+'-'+c, a+'-'+b+'-'+c, a+' '+b+' '+c, a+b+c];
};

for (const [id, did] of Object.entries(dids)) {
  if (!digits.test(did) || !Object.hasOwn(verticals, id)) throw new Error('Invalid DID for ' + id);
}
if (Object.keys(verticals).length !== Object.keys(dids).length) throw new Error('Incomplete DID registry');

let count = 0;
function servicePage(file, id) {
  const did = dids[id];
  let html = fs.readFileSync(file, 'utf8');
  const previous = new Set([...html.matchAll(tel)].map(match => match[1]));
  for (const number of previous) {
    if (number === did) continue;
    const old = forms(number);
    const next = forms(did);
    old.forEach((value, i) => { html = html.replaceAll(value, next[i] || did); });
  }
  html = html.replace(tel, 'tel:' + did);
  if (!html.includes('/assets/service-guide.css')) {
    html = html.replace(/<\/head>/i, '<link rel="stylesheet" href="/assets/service-guide.css"></head>');
  }
  const label = verticals[id][0];
  const phoneLink = '<a class="service-call-button" href="tel:' + did + '">Call ' + format(did) + '</a>';
  if (!html.includes('data-service-call="top"')) {
    const top = '<div class="service-call-top" data-service-call="top">' + phoneLink +
      '<span>Ask about options for your ZIP code.</span></div>';
    const heroMarker = '<!-- service-guide-top-call -->';
    html = html.includes(heroMarker) ? html.replace(heroMarker, top) :
      html.replace(/<\/h1>/i, '$&' + top);
  }
  if (!html.includes('data-service-call="bottom"')) {
    const action = '<section class="service-call-bottom" data-service-call="bottom">' +
      '<div><h2>Ready to ask about ' + label + '?</h2>' +
      '<p>Have your ZIP code and questions ready. Availability varies by address and provider.</p></div>' +
      phoneLink + '</section>';
    const end = /<\/main>/i.test(html) ? /<\/main>/i : /<\/body>/i;
    if (!end.test(html)) throw new Error('Missing call action anchor: ' + file);
    html = html.replace(end, action + '$&');
  }
  if (!html.includes('data-service-call="top"') || !html.includes('data-service-call="bottom"')) {
    throw new Error('Missing top or bottom call action: ' + file);
  }
  if ([...html.matchAll(tel)].some(match => match[0] !== 'tel:' + did)) {
    throw new Error('Unexpected DID in ' + file);
  }
  fs.writeFileSync(file, html);
  count++;
}

function walk(directory, id) {
  if (!fs.existsSync(directory)) return;
  for (const entry of fs.readdirSync(directory, {withFileTypes:true})) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(file, id);
    else if (entry.isFile() && entry.name.endsWith('.html')) servicePage(file, id);
  }
}
for (const [route, id] of Object.entries({...Object.fromEntries(Object.keys(dids).map(id => [id,id])), ...aliases})) {
  const file = path.join(root, route + '.html');
  if (fs.existsSync(file)) servicePage(file, id);
  walk(path.join(root, route), id);
  walk(path.join(root, 'local-services', route), id);
}

// Shared pages can contain more than one vertical. Alter only their scoped links.
const home = path.join(root, 'index.html');
const homePage = fs.readFileSync(home,'utf8')
  .replaceAll('tel:+18669942842','tel:' + dids['home-insurance'])
  .replaceAll('(866) 994-2842',format(dids['home-insurance']))
  .replace(/tel:\+(\d+)/g,'tel:$1');
fs.writeFileSync(home,homePage);
console.log('Validated call actions on ' + count + ' vertical pages.');
