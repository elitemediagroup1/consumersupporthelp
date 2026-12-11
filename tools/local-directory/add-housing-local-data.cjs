'use strict';

const fs = require('node:fs');
const path = require('node:path');
const data = require('./acs-housing.json');
const researched = require('./city-research.json');
const root = path.resolve(__dirname, '../..');
const origin = 'https://consumersupporthelp.com';
const sitemapFile = path.join(root, 'sitemap.xml');
const sitemap = fs.readFileSync(sitemapFile, 'utf8');
const current = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]));
const entries = [];
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const fuels = {
  gas: ['utility gas', 'Have the contractor identify the venting and gas supply changes in the scope and explain how the system will be tested.'],
  electric: ['electricity', 'Ask whether the quote assumes resistance heat or a heat pump. Compare the proposed cold-weather output and the type of backup heat.'],
  oil: ['fuel oil or kerosene', 'Compare the cost of keeping the oil system as backup with the cost of removing it. Ask who handles the tank if you switch fuels.'],
  propane: ['bottled or tank gas', 'Ask whether the estimate includes any propane supply or venting changes. Check tank ownership and any changes with your fuel supplier.'],
  wood: ['wood', 'If you keep a wood-burning appliance as backup, ask how the new system will cover rooms it does not reach.'],
  coal: ['coal', 'Ask for separate line items for retiring the old equipment and installing the replacement.'],
  solar: ['solar energy', 'Ask how the installer accounted for your existing equipment and how backup heat will be sized.'],
  other: ['another fuel', 'Identify your equipment and energy source from its label or utility bill before getting quotes.'],
  none: ['no heating fuel', 'Start with a room-by-room assessment so each quote specifies the spaces the equipment will serve.']
};

function ageSentence(local, statewide, index, cutoff) {
  const compare = local === statewide ? '' : ' The statewide estimate was ' + statewide[index] + '%.';
  return 'The Census Bureau estimates that ' + local[index] + '% of housing units were built before ' + cutoff + '.' + compare;
}

const guides = {
  hvac(local, statewide) {
    const rows = local[1].map(([fuel, share]) => '<li>' + fuels[fuel][0] + ' <strong>' + share + '%</strong></li>').join('');
    const compare = local === statewide ? '' : '<p>The most reported primary heating fuel statewide was ' + fuels[statewide[1][0][0]][0] + ' (' + statewide[1][0][1] + '%).</p>';
    return ['B25040', 'What heating systems should I compare?', '<p>These are the three most reported primary heating fuels among occupied housing units in the guide area.</p><ul>' + rows + '</ul>' + compare +
      '<h3>What to ask before replacing your system</h3><p>If your home heats with ' + fuels[local[1][0][0]][0] + ', ask for a quote that matches that setup and a separate quote for any conversion you are considering. ' + fuels[local[1][0][0]][1] + '</p>'];
  },
  windows(local, statewide) {
    return ['B25034', 'What should I check before replacing windows in an older home?', '<p>' + ageSentence(local, statewide, 2, 1970) +
      ' Check the year your own home was built and ask the installer to inspect the sill and frame before pricing an insert or full-frame replacement.</p>' +
      '<h3>How to compare the written scopes</h3><p>Have each installer identify which openings can keep the existing frame, what repairs are included and how the opening will be flashed. For pre-1978 housing, review the <a href="https://www.epa.gov/lead/lead-renovation-repair-and-painting-program">EPA lead-safe renovation guidance</a> before work that will disturb paint.</p>'];
  },
  electrical(local, statewide) {
    return ['B25034', 'What should an electrician look at in an older home?', '<p>' + ageSentence(local, statewide, 3, 1950) +
      ' The year built does not identify the wiring or panel currently installed.</p><h3>What to request in an electrical inspection</h3><p>Ask the electrician to document the panel rating, available circuit capacity and the condition of the wiring they can inspect. If you are adding a major appliance or EV charger, ask for the load calculation and have each bidder identify any panel, circuit or service changes separately.</p>'];
  }
};

for (const [geo, local] of Object.entries(data)) {
  const statewide = data[geo.split('/')[0]];
  for (const [vertical, render] of Object.entries(guides)) {
    const route = '/' + vertical + '/' + geo + '/';
    if (current.has(origin + route) || researched[route]) continue;
    const file = path.join(root, route, 'index.html');
    const html = fs.readFileSync(file, 'utf8');
    const [table, question, body] = render(local, statewide);
    const source = 'https://data.census.gov/table/ACSDT5Y2024.' + table + '?g=' + local[0];
    const marker = /<article class="service-guide-panel">/;
    const robots = /<meta name="robots" content="noindex,follow">/gi;
    if (!marker.test(html) || !robots.test(html) || !html.includes('href="' + origin + route + '"')) {
      throw new Error('Unexpected local guide markup at ' + route);
    }
    const section = '<section class="service-guide-panel" data-acs-local><h2>' + escape(question) + '</h2>' + body +
      '<p class="service-guide-note"><a href="' + source + '">U.S. Census Bureau, 2020–2024 American Community Survey</a>. Percentages are survey estimates rounded to one decimal place.</p></section>';
    const heading = html.match(/<h1>([^<]+)<\/h1>/)?.[1];
    if (!heading) throw new Error('Missing local guide heading at ' + route);
    const description = heading + '. ' + escape(question + ' See local Census estimates and questions to ask before comparing written quotes.');
    fs.writeFileSync(file, html.replace(robots, '').replace(marker, () => section + '<article class="service-guide-panel">')
      .replace(/(<meta name="description" content=")[^"]*"/, (_, prefix) => prefix + description + '"'));
    entries.push('  <url><loc>' + origin + route + '</loc><lastmod>2026-12-11</lastmod></url>');
  }
}
fs.writeFileSync(sitemapFile, sitemap.replace('</urlset>', entries.join('\n') + '\n</urlset>'));
console.log('Validated ' + entries.length + ' housing guides with local Census data.');
