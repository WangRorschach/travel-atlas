const fs = require('node:fs');
const path = require('node:path');
const Core = require('../atlas-core.js');
const Routes = require('../routes.js');
const file = path.join(__dirname, '..', 'route-snapshots.json');
const data = Core.normalize(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data.json'), 'utf8')));
const items = data.flatMap(d => d.items);
const previous = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).routes : {};
const routes = {};

(async () => {
  for (const day of [...new Set(items.map(it => it.day))]) {
    const legs = Routes.plan(items.filter(it => it.day === day).sort((a,b) => (a.time || '99').localeCompare(b.time || '99')));
    for (const leg of legs) {
      if (!['drive', 'cycle'].includes(leg.kind) || leg.local) continue;
      const key = Routes.key(leg);
      let route = routes[key] || previous[key];
      if (!Routes.valid(route)) {
        const response = await fetch(Routes.url(leg), {
          headers: {'User-Agent':'TravelAtlas/3.0 (+https://github.com/WangRorschach/travel-atlas)'},
          signal: AbortSignal.timeout(30000)
        });
        if (!response.ok) throw new Error(`${leg.id}: HTTP ${response.status}`);
        route = Routes.parse(leg, await response.json());
        await new Promise(resolve => setTimeout(resolve, 1100));
      }
      routes[key] = route;
      console.log(`${day} ${leg.id}: ${route.km.toFixed(1)} km / ${Math.round(route.min)} min / highway=${route.highway} / shortfall=${Routes.shortfall(leg, route)} min`);
    }
  }
  fs.writeFileSync(file, JSON.stringify({version:1, generatedAt:new Date().toISOString(), routes}) + '\n');
})().catch(error => { console.error(error); process.exitCode = 1; });
