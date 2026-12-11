'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');

const origin = 'https://consumersupporthelp.com';
const key = 'f7af8f612e05405fa52b8180568a5874';
const keyLocation = origin + '/' + key + '.txt';
const endpoint = 'https://api.indexnow.org/indexnow';
const checkpoint = '.netlify/csh-indexnow-checkpoint.json';
const batchSize = 10000;

async function sitemapHashes(root) {
  const xml = await fs.readFile(path.join(root, 'sitemap.xml'), 'utf8');
  const hashes = {};
  const urls = [...new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]))];
  // Read in bounded groups so the full directory does not exhaust file descriptors.
  for (let i = 0; i < urls.length; i += 100) {
    await Promise.all(urls.slice(i, i + 100).map(async url => {
      const parsed = new URL(url);
      if (parsed.origin !== origin || parsed.search || parsed.hash) return;
      const route = decodeURIComponent(parsed.pathname).slice(1);
      const file = path.resolve(root, route.endsWith('/') || !route ? route + 'index.html' : route + '.html');
      if (!file.startsWith(path.resolve(root) + path.sep)) return;
      try {
        hashes[url] = createHash('sha256').update(await fs.readFile(file)).digest('hex');
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }));
  }
  if (!Object.keys(hashes).length) throw new Error('Sitemap has no publishable HTML routes');
  return hashes;
}

async function submit(urlList) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(origin).hostname, key, keyLocation, urlList }),
    signal: AbortSignal.timeout(25000),
  });
  if (![200, 202].includes(response.status)) throw new Error('IndexNow returned HTTP ' + response.status);
  return response.status;
}

exports.onSuccess = async ({ constants, utils }) => {
  if (process.env.CONTEXT !== 'production') return;
  try {
    const restored = await utils.cache.restore(checkpoint);
    const previous = restored ? JSON.parse(await fs.readFile(checkpoint, 'utf8')) : {};
    const current = await sitemapHashes(constants.PUBLISH_DIR);
    const changed = [...new Set([...Object.keys(current), ...Object.keys(previous)])]
      .filter(url => current[url] !== previous[url]);
    if (!changed.length) {
      console.log('IndexNow: no changed sitemap URLs.');
      return;
    }
    const verification = await fetch(keyLocation, { signal: AbortSignal.timeout(10000) });
    if (!verification.ok || (await verification.text()).trim() !== key) throw new Error('Live verification key did not match');
    const acknowledged = { ...previous };
    for (let i = 0; i < changed.length; i += batchSize) {
      const batch = changed.slice(i, i + batchSize);
      const status = await submit(batch);
      console.log('IndexNow: submitted ' + batch.length + ' URLs, HTTP ' + status + '.');
      for (const url of batch) {
        if (Object.hasOwn(current, url)) acknowledged[url] = current[url];
        else delete acknowledged[url];
      }
      await fs.mkdir(path.dirname(checkpoint), { recursive: true });
      await fs.writeFile(checkpoint, JSON.stringify(acknowledged));
      await utils.cache.save(checkpoint);
    }
  } catch (error) {
    console.warn('IndexNow: ' + error.message + '. Unacknowledged URLs will be retried on a later deploy.');
  }
};
