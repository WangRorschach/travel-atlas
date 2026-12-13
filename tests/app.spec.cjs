const {test,expect} = require('@playwright/test');
const fs = require('node:fs');
const vm = require('node:vm');

test('existing devices receive the coastal update without losing local edits', async ({page}) => {
  const html = fs.readFileSync(require.resolve('../index.html'),'utf8');
  const old = vm.runInNewContext(html.match(/const LEGACY_SAMPLE = (\[[\s\S]*?\n\]);/)[1]);
  old.find(d => d.id === 'wn').items.find(it => it.id === 'w2').tips = '我的入住备注';
  await page.addInitScript(data => localStorage.setItem('travel-atlas-v3',JSON.stringify(data)),old);
  await page.goto('/');
  await expect(page.locator('#loader')).toHaveClass('done');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('travel-atlas-v3')));
  const hotel = stored.find(d => d.id === 'wn').items.find(it => it.id === 'w2');
  expect(hotel.time).toBe('20:00');
  expect(hotel.tips).toBe('我的入住备注');
  expect(stored.map(d => d.id)).toEqual(['hgh','hak','wc','qh','wn','lsh','syx']);
  expect(await page.evaluate(() => !!localStorage.getItem('travel-atlas-before-coastal-v2'))).toBe(true);
});

test('itinerary starts without WebGL or routing and exposes the iPhone install guide', async ({page}) => {
  const errors = [], requests = [];
  page.on('pageerror',e => errors.push(e.message));
  page.on('request',r => requests.push(r.url()));
  await page.goto('/');
  await expect(page.locator('#loader')).toHaveClass('done');
  await expect(page.locator('.tday')).toHaveCount(6);
  expect(requests.some(url => /globe\.gl|maplibre-gl\.js|project-osrm|earth-blue/.test(url))).toBe(false);
  expect(await page.locator('canvas').count()).toBe(0);
  const stop = page.locator('details[data-id="wc1"]');
  await stop.locator('summary').click();
  await expect(stop.locator('.location-info')).toContainText('区域参考');
  await expect(stop.getByRole('link',{name:'搜索地点'})).toHaveAttribute('href',/\/search\?/);
  await page.evaluate(() => renderTrip());
  await expect(stop).toHaveAttribute('open','');
  await page.locator('#btnInstall').click();
  await expect(page.locator('#installDialog')).toBeVisible();
  await expect(page.locator('#installDialog')).toContainText('添加到主屏幕');
  await expect(page.locator('#installDialog')).toContainText('不是 App Store');
  expect(errors).toEqual([]);
});

test('touch layouts have no horizontal overflow at narrow and landscape sizes', async ({page}) => {
  for (const size of [{width:375,height:667},{width:390,height:844},{width:740,height:390}]) {
    await page.setViewportSize(size);
    await page.goto('/');
    await expect(page.locator('#loader')).toHaveClass('done');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const box = await page.locator('#tripList').boundingBox();
    expect(box.height).toBeGreaterThan(120);
    const target = await page.locator('.td-it').first().boundingBox();
    expect(target.height).toBeGreaterThanOrEqual(44);
  }
});

test('editing persists and does not initialize a map', async ({page}) => {
  await page.goto('/');
  await expect(page.locator('#loader')).toHaveClass('done');
  const stop = page.locator('details[data-id="wc1"]');
  await stop.locator('summary').click();
  await stop.getByRole('button',{name:'编辑',exact:true}).click();
  await page.locator('#fName').fill('文昌午餐 · 我的椰子鸡');
  await page.getByRole('button',{name:'保存',exact:true}).click();
  await expect(page.locator('#modalWrap')).not.toHaveClass('show');
  await page.reload();
  await expect(page.locator('#loader')).toHaveClass('done');
  await expect(page.locator('details[data-id="wc1"]')).toContainText('我的椰子鸡');
  expect(await page.locator('canvas').count()).toBe(0);
});

test('cached home screen reloads offline', async ({page,context}) => {
  await page.goto('/');
  await expect(page.locator('#loader')).toHaveClass('done');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#loader')).toHaveClass('done');
  await expect(page.locator('.tday')).toHaveCount(6);
  await expect(page.locator('#networkStatus')).toContainText('当前离线');
});

test('lazy map uses GCJ coordinates, flat pitch, and a schematic coastal route', async ({page,context}) => {
  const errors = [];
  page.on('pageerror',e => errors.push(e.message));
  await page.route('https://**/*',route => {
    if (/\.png|appmaptile/.test(route.request().url())) return route.fulfill({path:require.resolve('../icons/icon-192.png'),contentType:'image/png'});
    return route.abort();
  });
  await page.goto('/');
  await expect(page.locator('#loader')).toHaveClass('done');
  await page.evaluate(() => openDay('12-31'));
  await expect(page.locator('#map')).toHaveClass(/show/);
  await page.waitForFunction(() => map && map.getSource('route'));
  const mapState = await page.evaluate(() => ({
    pitch:map.getPitch(), source:map.getSource('route')._data,
    point:toMap(allItems().find(it => it.id === 'k5')),
    pins:markers.map(m => m._id), groups:markers.map(m => m._ids)
  }));
  expect(mapState.pitch).toBe(0);
  expect(mapState.point[0]).toBeCloseTo(110.341690,5);
  expect(mapState.source.features.every(x => x.properties.k === 'coastal')).toBe(true);
  expect(mapState.pins).not.toContain('w2');
  expect(mapState.pins).toContain('w-arrive');
  expect(mapState.groups).toContainEqual(['k5','k6']);
  expect(mapState.groups).toContainEqual(['wc1','wc2']);
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({latitude:20.04,longitude:110.34,accuracy:10});
  await page.evaluate(() => locateMe());
  await page.waitForFunction(() => locationMarker !== null);
  const gps = await page.evaluate(() => ({actual:locationMarker.getLngLat(),expected:toMap({lat:20.04,lng:110.34})}));
  expect(gps.actual.lng).toBeCloseTo(gps.expected[0],5);
  expect(gps.actual.lat).toBeCloseTo(gps.expected[1],5);
  await page.waitForFunction(() => !map.isMoving());
  const before = await page.evaluate(() => fromMap(map.getCenter()));
  await page.evaluate(() => setStyle('dark'));
  const after = await page.evaluate(() => fromMap(map.getCenter()));
  expect(after[0]).toBeCloseTo(before[0],5);
  expect(after[1]).toBeCloseTo(before[1],5);
  await page.setViewportSize({width:740,height:390});
  const list = await page.locator('#items').boundingBox();
  expect(list.height).toBeGreaterThan(80);
  await page.evaluate(() => exitCity());
  await expect(page.locator('body')).not.toHaveClass(/city/);
  expect(errors).toEqual([]);
});
