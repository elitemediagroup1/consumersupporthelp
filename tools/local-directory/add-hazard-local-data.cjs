'use strict';

const fs = require('node:fs');
const path = require('node:path');
const [states, places, counties] = require('./nri-hazards.json');
const root = path.resolve(__dirname, '../..');
const origin = 'https://consumersupporthelp.com';
const source = 'https://services.arcgis.com/XG15cJAlne2vxtgt/arcgis/rest/services/National_Risk_Index_Counties/FeatureServer/0';
const sitemapFile = path.join(root, 'sitemap.xml');
const sitemap = fs.readFileSync(sitemapFile, 'utf8');
const current = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]));
const entries = [];
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const labels = ['Hail', 'Strong wind', 'Inland flooding', 'Coastal flooding', 'Hurricanes', 'Wildfire', 'Winter weather'];
const ratings = ['Not applicable', 'Insufficient data', 'No expected annual losses', 'Very low', 'Relatively low', 'Relatively moderate', 'Relatively high', 'Very high'];
const topics = {
  roofing: [[0, 1, 4], 'Which local storm risks should I discuss with a roofer?', {
    0: 'Ask which impact rating the quoted roof product carries and how the warranty addresses hail damage.',
    1: 'Compare the fastening, flashing and edge details included in the written roof scope.',
    4: 'Ask how the quote addresses wind-driven rain at edges, penetrations and roof-to-wall connections.'
  }],
  gutters: [[2, 6], 'What local conditions should my gutter estimate account for?', {
    2: 'Ask the installer to mark every downspout outlet and show where each runs during heavy rain. If water backs up at ground level, have them identify the drainage problem separately from the gutter work.',
    6: 'Ask how the estimate accounts for maintenance access, ice buildup and how outlets discharge in freezing weather.'
  }],
  siding: [[0, 1, 4, 5], 'Which local hazards should I discuss when comparing siding bids?', {
    0: 'Ask about impact damage exclusions and whether individual sections can be replaced if matching material is available.',
    1: 'Have the bidder identify fastening specifications and detail how corners and openings will be finished.',
    4: 'Ask for the scope around windows, door openings and wall penetrations so you can compare how the bids handle wind-driven rain.',
    5: 'Ask the local building authority which exterior materials and details apply to your property before finalizing the scope.'
  }],
  'water-damage': [[2, 3, 4], 'Can the local flooding profile help me explain a water damage claim?', {
    2: 'Describe where water first appeared and whether it entered from outside. Document the observed source separately from the areas that need drying.',
    3: 'If coastal flooding reached the building, tell the restoration company where water entered and ask how it will document affected materials and moisture readings.',
    4: 'Give the restoration company the timeline and note whether wind damage opened an entry point before water appeared.'
  }],
  'home-insurance': [[0, 1, 2, 3, 4, 5], 'Which local hazards should I ask a home insurer about?', {
    0: 'Ask how the quote values roof damage after hail and whether a separate deductible or cosmetic damage exclusion applies.',
    1: 'Request the wind deductible in dollars and ask how roof damage is valued under the proposed policy.',
    2: 'Ask the insurer to distinguish outside flooding from water backup and explain which options, if any, apply to the address.',
    3: 'Compare the wind and flood terms separately and use the official flood map to check the property address.',
    4: 'Ask which deductible applies after a named storm and clarify when it is triggered.',
    5: 'Ask whether the carrier has address-specific requirements, exclusions or documentation requests related to wildfire.'
  }]
};

for (const [vertical, [hazards, question, advice]] of Object.entries(topics)) {
  for (const geo of [...Object.keys(states), ...Object.keys(places)]) {
    const route = '/' + vertical + '/' + geo + '/';
    if (current.has(origin + route)) continue;
    const area = places[geo];
    const stats = states[geo.split('/')[0]];
    const ranks = i => area ? Math.max(...area.map(fips => Number(counties[fips][1][i]))) : stats[i][0];
    const focus = [...hazards].sort((a, b) => ranks(b) - ranks(a))[0];
    if (area && ranks(focus) < 2) continue;
    const items = area ? area.map(fips => {
      const [county, values] = counties[fips];
      return '<li><strong>' + escape(county) + '</strong> · ' + hazards.map(i => labels[i] + ' (' + ratings[values[i]] + ')').join(', ') + '</li>';
    }) : hazards.filter(i => stats[i][1]).map(i => '<li><strong>' + labels[i] + '</strong> · ' + stats[i][0] + ' of ' + stats[i][1] +
      ' county or equivalent records with a rating were relatively high or very high.</li>');
    if (!items.length) continue;
    const file = path.join(root, route, 'index.html');
    const html = fs.readFileSync(file, 'utf8');
    const marker = /<article class="service-guide-panel">/;
    const robots = /<meta name="robots" content="noindex,follow">/gi;
    const heading = html.match(/<h1>([^<]+)<\/h1>/)?.[1];
    if (!heading || !marker.test(html) || !robots.test(html) || !html.includes('href="' + origin + route + '"')) {
      throw new Error('Unexpected hazard guide markup at ' + route);
    }
    const scope = area ? 'These are the FEMA county ratings for the county or counties associated with this Census place.' :
      'These counts show how many of the state’s rated counties or county equivalents fall in FEMA’s two highest categories for the listed hazard.';
    const address = (vertical === 'water-damage' || vertical === 'home-insurance') ?
      ' For flooding at a specific address, use <a href="https://msc.fema.gov/portal/home">FEMA’s Flood Map Service Center</a>.' : '';
    const guide = '<section class="service-guide-panel" data-nri-local><h2>' + escape(question) + '</h2><p>' + scope +
      ' These area ratings describe community risk and cannot determine exposure at an individual property.' + address + '</p><ul>' + items.join('') +
      '</ul><h3>What to ask about ' + labels[focus].toLowerCase() + '</h3><p>' + advice[focus] + '</p><p class="service-guide-note"><a href="' +
      source + '">FEMA National Risk Index, December 2025 county dataset</a>.</p></section>';
    fs.writeFileSync(file, html.replace(robots, '').replace(marker, () => guide + '<article class="service-guide-panel">')
      .replace(/(<meta name="description" content=")[^"]*"/, (_, prefix) => prefix + heading + '. See FEMA hazard ratings for the area and questions to ask before making a decision."'));
    entries.push('  <url><loc>' + origin + route + '</loc><lastmod>2026-12-11</lastmod></url>');
  }
}
fs.writeFileSync(sitemapFile, sitemap.replace('</urlset>', entries.join('\n') + '\n</urlset>'));
console.log('Validated ' + entries.length + ' guides with FEMA hazard data.');
