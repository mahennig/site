#!/usr/bin/env node
/*
Builds the travel map on the home page from tools/travel.json.

Writes assets/img/world.svg (all countries, visited ones marked) and the
stats, continent bars and country list in index.html between the
<!-- travel:start --> and <!-- travel:end --> markers.

Dependencies are not part of this repository. Install them once anywhere:
  npm i --prefix <dir> --ignore-scripts world-atlas@2.0.2 d3-geo@3 topojson-client@3
Then run:
  MAP_DEPS=<dir>/node_modules node tools/worldmap.mjs

Map data: Natural Earth 1:50m (public domain) via world-atlas 2.0.2 (ISC).
*/
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const deps = process.env.MAP_DEPS;
if (!deps) {
  console.error('Set MAP_DEPS to the node_modules folder that holds world-atlas, d3-geo and topojson-client.');
  process.exit(1);
}
const require = createRequire(join(deps, 'noop.js'));
const { geoMercator, geoPath } = await import(pathToFileURL(require.resolve('d3-geo')).href);
const { feature } = await import(pathToFileURL(require.resolve('topojson-client')).href);
const topo = require('world-atlas/countries-50m.json');

const travel = JSON.parse(readFileSync(join(ROOT, 'tools/travel.json'), 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const features = feature(topo, topo.objects.countries).features
  .filter((f) => f.properties.name !== 'Antarctica');
const known = new Set(features.map((f) => f.properties.name));

const visited = new Map(travel.visited.map((v) => [v.name, v]));
// "shapes" lists the map areas to colour when they differ from the country itself,
// e.g. the United Kingdom visited only via the Cayman Islands.
const marked = new Set(travel.visited.flatMap((v) => v.shapes || [v.name]));
const unknown = [...visited.keys(), ...marked].filter((n) => !known.has(n));
if (unknown.length) {
  console.error(`Unknown country names: ${unknown.join(', ')}`);
  process.exit(1);
}
const badContinent = travel.visited.filter((v) => !(v.continent in travel.continents));
if (badContinent.length) {
  console.error(`Unknown continent for: ${badContinent.map((v) => v.name).join(', ')}`);
  process.exit(1);
}

// Mercator cropped to 78°N … 56°S: no empty Arctic. If you change it, update the
// aspect-ratio of .travel-map-view in style.css to the printed width/height.
const W = 1000;
const projection = geoMercator().fitWidth(W, { type: 'MultiPoint', coordinates: [[-180, 78], [180, -56]] });
const H = Math.round(projection([0, -56])[1]);
projection.clipExtent([[0, 0], [W, H]]);

// Drop points closer than 0.5 px to the last kept one: a much smaller file, no visible change.
const MIN = 0.8;
const thin = {
  stream(out) {
    let last = null;
    let first = true;
    const filter = {
      point(x, y) {
        if (first || !last || Math.hypot(x - last[0], y - last[1]) >= MIN) {
          out.point(x, y);
          last = [x, y];
          first = false;
        }
      },
      lineStart() { first = true; last = null; out.lineStart(); },
      lineEnd() { out.lineEnd(); },
      polygonStart() { out.polygonStart(); },
      polygonEnd() { out.polygonEnd(); },
      sphere() { out.sphere?.(); },
    };
    return projection.stream(filter);
  },
};
const path = geoPath(thin).digits(1);
const area = geoPath(projection);

// Absolute "M x,y L x,y … Z" to relative commands on a 0.1 px grid: about half the size.
// Rings that thinned down to fewer than three points are dropped.
const fmt = (v) => (v / 10).toFixed(1).replace(/\.0$/, '').replace(/^(-?)0\./, '$1.');
function compact(d) {
  const rings = d.split(/(?=M)/).map((ring) =>
    [...ring.matchAll(/[ML]([-\d.e]+),([-\d.e]+)/g)].map(([, x, y]) => [Math.round(x * 10), Math.round(y * 10)]));
  let out = '';
  let cx = 0;
  let cy = 0;
  for (const pts of rings) {
    const uniq = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
    if (uniq.length < 3) continue;
    const [sx, sy] = uniq[0];
    out += `m${fmt(sx - cx)} ${fmt(sy - cy)}`;
    let px = sx;
    let py = sy;
    for (const [x, y] of uniq.slice(1)) {
      out += ` ${fmt(x - px)} ${fmt(y - py)}`;
      px = x;
      py = y;
    }
    out += 'z';
    cx = sx; // after z the current point is the start of the ring
    cy = sy;
  }
  return out;
}

// Which visited entry a map area belongs to (usually the country itself).
const entryOf = new Map(travel.visited.flatMap((v) => (v.shapes || [v.name]).map((shape) => [shape, v])));
const flagDir = join(ROOT, 'assets/img/flags');
const attrs = (name) => {
  const v = entryOf.get(name);
  if (!v) return ` data-name="${esc(name)}"`;
  const code = (v.code || '').toLowerCase();
  const flag = code && existsSync(join(flagDir, `${code}.svg`)) ? ` data-flag="${code}"` : '';
  const year = v.year ? ` data-year="${esc(v.year)}"` : '';
  return ` data-name="${esc(v.label || v.name)}"${flag}${year}`;
};

const shapes = [];
const dots = [];
for (const f of features.sort((a, b) => a.properties.name.localeCompare(b.properties.name))) {
  const raw = path(f);
  const d = raw ? compact(raw) : '';
  const name = f.properties.name;
  const isVisited = marked.has(name);
  if (d) shapes.push(`<path class="country${isVisited ? ' is-visited' : ''}"${attrs(name)} d="${d}"/>`);
  // Tiny visited countries (Vatican, Cayman Islands …) also get a dot so they can be seen.
  if (isVisited && area.area(f) < 12) {
    const [x, y] = area.centroid(f);
    if (Number.isFinite(x)) dots.push(`<circle class="country-dot"${attrs(name)} cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5"/>`);
  }
}
const missingFlags = travel.visited.filter((v) => !v.code || !existsSync(join(flagDir, `${v.code.toLowerCase()}.svg`)));
if (missingFlags.length) console.warn(`No flag file for: ${missingFlags.map((v) => v.label || v.name).join(', ')}`);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="world-map" role="img" aria-label="World map, ${visited.size} visited countries highlighted">
<g class="countries">
${shapes.join('\n')}
</g>
<g class="dots">
${dots.join('\n')}
</g>
</svg>
`;
writeFileSync(join(ROOT, 'assets/img/world.svg'), svg);

// Count for the page, plus the list for screen readers (the map tooltip needs a pointer).
const count = visited.size;
const pct = Math.round((count / travel.total) * 100);
const list = [...travel.visited].sort((a, b) => (a.label || a.name).localeCompare(b.label || b.name));
const block = `<!-- travel:start -->
            <p class="travel-count"><strong>${count}</strong> <span class="mono">of ${travel.total} countries · ${pct}%</span></p>
            <ul class="visually-hidden" aria-label="Countries I’ve visited">
${list.map((v) => `              <li>${esc(v.label || v.name)}${v.year ? `, first visit ${esc(v.year)}` : ''}</li>`).join('\n')}
            </ul>
            <!-- travel:end -->`;

const indexPath = join(ROOT, 'index.html');
const html = readFileSync(indexPath, 'utf8');
const re = /<!-- travel:start -->[\s\S]*?<!-- travel:end -->/;
if (!re.test(html)) {
  console.error('Markers <!-- travel:start --> / <!-- travel:end --> not found in index.html');
  process.exit(1);
}
const eol = html.includes('\r\n') ? '\r\n' : '\n';
writeFileSync(indexPath, html.replace(re, block.replace(/\n/g, eol)));
console.log(`world.svg ${W}x${H}: ${shapes.length} shapes, ${dots.length} dots, ${(svg.length / 1024).toFixed(0)} KB; ${count} visited`);
