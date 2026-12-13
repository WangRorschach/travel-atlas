const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Core = require('../atlas-core.js');
const raw = JSON.parse(fs.readFileSync(require.resolve('../data.json'), 'utf8'));
const fresh = Core.normalize(raw);
const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
const old = Core.normalize(vm.runInNewContext(html.match(/const LEGACY_SAMPLE = (\[[\s\S]*?\n\]);/)[1]));
const items = d => d.flatMap(x => x.items);

test('D1 stays in Haikou in the morning and sleeps in Wenchang; D2 drives the coast to Wanning', () => {
  const on = day => fresh.flatMap(d => d.items.map(it => ({...it,city:d.id}))).filter(x => x.day === day).sort((a,b) => a.time.localeCompare(b.time));
  const d1 = on('12-31'), d2 = on('01-01');
  assert.deepEqual([...new Set(d1.map(x => x.city))], ['hak','wc']);
  assert(d1.filter(x => x.time < '12:00').every(x => x.city === 'hak'));
  assert(d1.some(x => x.city === 'wc' && x.type === 'food' && x.time === '13:00' && x.name.includes('椰子鸡')));
  assert.equal(d1.at(-1).id,'wc3');
  assert.equal(d1.at(-1).type,'hotel');
  assert.deepEqual([...new Set(d2.map(x => x.city))], ['wc','qh','wn']);
  assert.deepEqual(d2.filter(x => x.type === 'play').map(x => x.id), ['qh1','qh2']);
  assert(d2.some(x => x.id === 'w2' && x.type === 'hotel'));
  assert(!d1.concat(d2).some(x => /G98|SUP|浮潜/.test(x.name) && x.time));
  assert.equal(on('01-03').find(x => x.type === 'hotel').city,'lsh');
  assert(!on('01-04').some(x => x.type === 'hotel' && x.id !== 'y7'));
});

test('POI coordinates convert exactly once, unknown locations search instead of precise navigation', () => {
  for (const p of items(raw).filter(x => x.coordinateSystem === 'GCJ-02')) {
    const converted = items(fresh).find(x => x.id === p.id);
    const roundtrip = Core.wgs2gcj(converted.lng, converted.lat);
    assert(Math.abs(roundtrip[0] - p.lng) < 0.000001);
    assert(Math.abs(roundtrip[1] - p.lat) < 0.000001);
  }
  assert.deepEqual(Core.normalize(fresh), fresh);
  assert(Core.navUrl(items(fresh).find(x => x.id === 'y4')).includes('109.752112,18.371266'));
  assert(Core.navUrl(items(fresh).find(x => x.id === 'wc1')).includes('/search?'));
  assert(Core.navUrl(items(fresh).find(x => x.id === 'w2')).includes('position='));
  assert.deepEqual(Core.wgs2gcj(-0.12,51.5), [-0.12,51.5]);
});

test('migration upgrades old default data and inserts coastal destinations in order', () => {
  const next = Core.migrate(old,old,fresh);
  assert.deepEqual(next.map(d => d.id), fresh.map(d => d.id));
  assert.equal(items(next).find(it => it.id === 'w2').time, '16:15');
  assert(!items(next).some(it => it.id === 'w5'));
  assert.equal(items(next).find(it => it.id === 'k5').name, items(fresh).find(it => it.id === 'k5').name);
});

test('migration preserves edits, custom points and user deletions without claiming verified locations', () => {
  const local = structuredClone(old);
  local[1].items = local[1].items.filter(it => it.id !== 'k3');
  local[1].items.find(it => it.id === 'k5').lat = 20.1;
  local[1].items.push({id:'my-stop',type:'food',name:'My cafe',lat:20,lng:110});
  items(local).find(it => it.id === 'w2').time = '22:00';
  const next = Core.migrate(local,old,fresh);
  assert(!items(next).some(it => it.id === 'k3'));
  assert(items(next).some(it => it.id === 'my-stop'));
  const changed = items(next).find(it => it.id === 'k5');
  assert.equal(changed.lat,20.1);
  assert.equal(changed.locationAccuracy,'unverified');
  assert.equal(changed.locationSource,undefined);
  assert.equal(items(next).find(it => it.id === 'w2').time,'22:00');
});

test('rejects invalid imports rather than creating unusable maps or unsafe inline identifiers', () => {
  const invalid = structuredClone(fresh);
  invalid[0].items[0].id = "' onclick='bad";
  assert.throws(() => Core.normalize(invalid), /编号/);
  invalid[0].items[0] = {...fresh[0].items[0],lng:181};
  assert.throws(() => Core.normalize(invalid), /经纬度/);
});

test('reference areas follow verified hotels without overriding manually confirmed coordinates', () => {
  const hotel = items(fresh).find(it => it.id === 'w2'), breakfast = items(fresh).find(it => it.id === 'w3');
  assert.equal(breakfast.lat,hotel.lat);
  assert.equal(breakfast.lng,hotel.lng);
  assert.equal(breakfast.locationAccuracy,'area');
  const local = structuredClone(fresh);
  Object.assign(items(local).find(it => it.id === 'w3'),{locationAccuracy:'manual',lat:18.5,lng:109.8});
  const normalized = Core.normalize(local);
  assert.equal(items(normalized).find(it => it.id === 'w3').lat,18.5);
  const migrated = Core.migrate(local,fresh,fresh);
  assert.equal(items(migrated).find(it => it.id === 'w3').locationRef,undefined);
  const cyclic = structuredClone(raw);
  items(cyclic).find(it => it.id === 'w2').locationRef = 'w3';
  assert.throws(() => Core.normalize(cyclic),/循环引用/);
});
