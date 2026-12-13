const {test,expect} = require('@playwright/test');
const fs = require('node:fs');
const vm = require('node:vm');

const testStyle = {version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#e2eeeb'}}]};
test.beforeEach(async ({page}) => {
  await page.route('https://**/*', route => {
    const url = route.request().url();
    if (url.includes('/styles/bright')) return route.fulfill({json:testStyle});
    if (/appmaptile|cartocdn/.test(url)) return route.fulfill({path:require.resolve('../icons/icon-192.png'),contentType:'image/png'});
    return route.abort();
  });
});
async function ready(page) {
  await page.goto('/');
  await page.waitForFunction(() => typeof map !== 'undefined' && map?.getSource('route'));
  await expect(page.locator('#routeSummary')).toContainText('km');
}

test('existing devices receive new points and roads without losing local edits', async ({page}) => {
  const html = fs.readFileSync(require.resolve('../index.html'),'utf8');
  const old = vm.runInNewContext(html.match(/const LEGACY_SAMPLE = (\[[\s\S]*?\n\]);/)[1]);
  old.find(d => d.id === 'wn').items.find(it => it.id === 'w2').tips = '我的入住备注';
  await page.addInitScript(data => localStorage.setItem('travel-atlas-v3',JSON.stringify(data)),old);
  await ready(page);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('travel-atlas-v3')));
  const hotel = stored.find(d => d.id === 'wn').items.find(it => it.id === 'w2');
  expect(hotel.time).toBe('16:15');
  expect(hotel.tips).toBe('我的入住备注');
  expect(hotel.lng).toBeCloseTo(110.283464,5);
  expect(stored.map(d => d.id)).toEqual(['hgh','hak','wc','qh','wn','lsh','syx']);
  expect(await page.evaluate(() => !!localStorage.getItem('travel-atlas-before-coastal-v2'))).toBe(true);
});

test('itinerary opens with actual roads and exact matching totals, without a globe or live routing request', async ({page}) => {
  const errors = [], requests = [];
  page.on('pageerror',e => errors.push(e.message));
  page.on('request',r => requests.push(r.url()));
  await ready(page);
  const route = await page.evaluate(() => ({
    style:styleKey,
    shapes:map.getSource('route')._data.features.filter(f => f.properties.k === 'drive'),
    total:routeLegs.filter(l => l.kind === 'drive' && !l.local).reduce((n,l) => n + routeData(l).km,0)
  }));
  expect(route.style).toBe('street');
  expect(route.shapes.length).toBeGreaterThan(3);
  expect(route.shapes.every(f => f.geometry.coordinates.length > 3)).toBe(true);
  expect(route.shapes.reduce((n,f) => n + f.properties.km,0)).toBeCloseTo(route.total,5);
  await expect(page.locator('#routeSummary')).toContainText(`${route.total.toFixed(1)} km`);
  expect(requests.some(url => /globe\.gl|valhalla|project-osrm|earth-blue/.test(url))).toBe(false);
  await page.locator('#btnInstall').click();
  await expect(page.locator('#installDialog')).toContainText('添加到主屏幕');
  await expect(page.locator('#installDialog')).toContainText('不是 App Store');
  expect(errors).toEqual([]);
});

test('day selection, stop buttons, route buttons and map pins stay in sync', async ({page}) => {
  const errors = [];
  page.on('pageerror',e => errors.push(e.message));
  await ready(page);
  await page.locator('.icard[data-id="wc1"] .stop-select').click();
  await expect(page.locator('.icard[data-id="wc1"]')).toHaveClass(/active/);
  await page.waitForFunction(() => !map.isMoving());
  expect(await page.evaluate(() => AtlasRoutes.distance({lat:map.getCenter().lat,lng:map.getCenter().lng},allItems().find(it => it.id === 'wc1')))).toBeLessThan(.05);
  await expect(page.locator('.route-leg[data-leg="k6--wc1"]')).toHaveClass(/active/);
  await expect(page.locator('.icard[data-id="wc1"] .selected-route-info')).toContainText('37.0 km');
  await page.locator('.route-leg[data-leg="wc1--wc2"]').click();
  expect(await page.evaluate(() => selectedRoute())).toBe('wc1--wc2');
  await page.locator('#days [data-day="01-02"]').click();
  await expect(page.locator('#days [data-day="01-02"]')).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(() => map.getSource('route')._data.features.some(f => f.properties.k === 'cycle'))).toBe(true);
  await page.locator('#days [data-day="01-01"]').click();
  await page.evaluate(() => map.jumpTo({center:toMap(allItems().find(it => it.id === 'qh2')),zoom:13}));
  await page.evaluate(() => markers.find(m => m._ids.includes('qh2')).getElement().click());
  await expect(page.locator('.icard[data-id="qh2"] .stop-select')).toHaveAttribute('aria-expanded','true');
  await expect(page.locator('.route-leg[data-leg="qh1--qh2"]')).toHaveClass(/active/);
  await page.locator('#dock button[onclick="toggleSide()"]').click();
  await page.locator('.trip-stop[data-id="wc1"] summary').click();
  await expect(page.locator('.icard[data-id="wc1"] .stop-select')).toHaveAttribute('aria-expanded','true');
  await page.waitForFunction(() => !map.isMoving());
  expect(await page.evaluate(() => AtlasRoutes.distance(fromMap(map.getCenter()).reduce((p,v,i) => ({...p,[i ? 'lat' : 'lng']:v}),{}),allItems().find(it => it.id === 'wc1')))).toBeLessThan(.05);
  expect(errors).toEqual([]);
});

test('phone portrait and landscape keep readable cards below or beside the map, never beneath it', async ({page}) => {
  await ready(page);
  for (const size of [{width:375,height:667},{width:390,height:844},{width:740,height:390}]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const mapBox = await page.locator('#map').boundingBox(), list = await page.locator('#items').boundingBox();
    expect(list.height).toBeGreaterThan(110);
    expect(list.y >= mapBox.y + mapBox.height - 1 || list.x >= mapBox.x + mapBox.width - 1).toBe(true);
    expect((await page.locator('.stop-select').first().boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
});

test('editing notes preserves verified position and route; editing position invalidates old geometry', async ({page}) => {
  // WebKit service-worker requests can bypass Playwright's network interception.
  await page.addInitScript(() => {
    const original = window.fetch;
    window.fetch = (input, init) => String(input).startsWith('https://valhalla1.openstreetmap.de/')
      ? Promise.resolve(new Response('{"error":"temporarily unavailable"}',{status:503,headers:{'Content-Type':'application/json'}}))
      : original(input,init);
  });
  await ready(page);
  await page.locator('#days [data-day="01-01"]').click();
  const stop = page.locator('.icard[data-id="w2"]');
  const oldKey = await page.evaluate(() => AtlasRoutes.key(routeLegs.find(l => l.to.id === 'w2')));
  await stop.locator('.stop-select').click();
  await stop.getByRole('button',{name:'编辑地点',exact:true}).click();
  await page.locator('#fTips').fill('我的入住备注');
  await page.getByRole('button',{name:'保存',exact:true}).click();
  await expect(page.locator('#modalWrap')).not.toHaveClass('show');
  expect(await page.evaluate(() => allItems().find(it => it.id === 'w2').locationAccuracy)).toBe('poi');
  expect(await page.evaluate(() => AtlasRoutes.key(routeLegs.find(l => l.to.id === 'w2')))).toBe(oldKey);
  await page.reload();
  await page.waitForFunction(() => typeof map !== 'undefined' && map?.getSource('route'));
  await stop.locator('.stop-select').click();
  await expect(stop).toContainText('我的入住备注');
  await stop.getByRole('button',{name:'编辑地点',exact:true}).click();
  await page.locator('#fLat').fill('18.69');
  await page.getByRole('button',{name:'保存',exact:true}).click();
  await expect(page.locator('.route-leg[data-leg="w-arrive--w2"]')).toHaveClass(/warning/);
  await expect(page.locator('#routeSummary')).toContainText('未计入');
  expect(await page.evaluate(() => map.getSource('route')._data.features.some(f => f.properties.id === 'w-arrive--w2' && f.properties.k === 'drive'))).toBe(false);
  await expect(page.getByRole('button',{name:'重试道路计算'})).toBeVisible();
});

test('cached itinerary reloads offline with the same stored roads and distances', async ({page,context}) => {
  await ready(page);
  const before = await page.locator('#routeSummary').textContent();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => typeof map !== 'undefined' && map?.getSource('route'));
  await expect(page.locator('#routeSummary')).toHaveText(before);
  await expect(page.locator('#networkStatus')).toContainText('当前离线');
  expect(await page.evaluate(() => map.getSource('route')._data.features.some(f => f.properties.k === 'drive'))).toBe(true);
});

test('GPS button and map source changes preserve WGS84 position and road distances', async ({page,context}) => {
  await ready(page);
  await page.locator('.icard[data-id="k5"] .stop-select').click();
  await page.waitForFunction(() => !map.isMoving());
  const before = await page.evaluate(() => fromMap(map.getCenter()));
  const summary = await page.locator('#routeSummary').textContent();
  await page.locator('#styleSw [data-s="amap"]').click();
  await page.waitForFunction(() => map.getSource('route'));
  const after = await page.evaluate(() => fromMap(map.getCenter()));
  expect(after[0]).toBeCloseTo(before[0],5);
  expect(after[1]).toBeCloseTo(before[1],5);
  expect((await page.evaluate(() => toMap(allItems().find(it => it.id === 'k5'))))[0]).toBeCloseTo(110.341690,5);
  await expect(page.locator('#routeSummary')).toHaveText(summary);
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({latitude:20.04,longitude:110.34,accuracy:10});
  await page.getByRole('button',{name:'定位到我'}).click();
  await page.waitForFunction(() => locationMarker !== null);
  const gps = await page.evaluate(() => ({actual:locationMarker.getLngLat(),expected:toMap({lat:20.04,lng:110.34})}));
  expect(gps.actual.lng).toBeCloseTo(gps.expected[0],5);
  expect(gps.actual.lat).toBeCloseTo(gps.expected[1],5);
});
