const {test} = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../atlas-core.js');
const Routes = require('../routes.js');
const data = Core.normalize(require('../data.json'));
const snapshots = require('../route-snapshots.json').routes;
const items = data.flatMap(d => d.items);
const day = value => items.filter(it => it.day === value).sort((a,b) => (a.time || '99').localeCompare(b.time || '99'));
const legs = value => Routes.plan(day(value));

test('route order follows timed itinerary, distinguishing cycling, flights and unknown addresses', () => {
  const stops = day('12-31').filter(it => it.time);
  assert.deepEqual(legs('12-31').map(l => [l.from.id,l.to.id]), stops.slice(1).map((it,i) => [stops[i].id,it.id]));
  assert(!legs('01-02').some(l => ['w4','w6','w15'].includes(l.to.id)));
  assert.equal(legs('01-02').find(l => l.to.id === 'w12').kind,'cycle');
  assert.equal(legs('12-30').find(l => l.to.id === 'k1').kind,'flight');
  assert.equal(legs('12-30')[0].kind,'unknown');
});

test('every scheduled road has a real bundled geometry and distance matching that geometry', () => {
  for (const value of new Set(items.map(it => it.day))) {
    for (const leg of legs(value).filter(l => ['drive','cycle'].includes(l.kind) && !l.local)) {
      const route = snapshots[Routes.key(leg)];
      assert(Routes.valid(route), `Missing road: ${leg.id}`);
      assert(route.c.length > 3, `${leg.id} must follow roads, not join stops`);
      const length = route.c.slice(1).reduce((n,p,i) => n + Routes.distance(
        {lng:route.c[i][0],lat:route.c[i][1]}, {lng:p[0],lat:p[1]}),0);
      assert(Math.abs(length - route.km) < Math.max(.02, route.km * .02), `${leg.id}: geometry ${length}, shown ${route.km}`);
      for (const point of leg.pts) {
        const nearest = Math.min(...route.c.map(([lng,lat]) => Routes.distance(point,{lng,lat})));
        assert(nearest < 1.5, `${leg.id} misses itinerary/via point by ${nearest} km`);
      }
    }
  }
});

test('coastal roads pass their via points without substituting a motorway route', () => {
  for (const leg of [...legs('12-31'),...legs('01-01')].filter(l => l.coastal && !l.local)) {
    const request = JSON.parse(new URL(Routes.url(leg)).searchParams.get('json'));
    assert.equal(request.costing_options.auto.use_highways,0);
    assert.equal(snapshots[Routes.key(leg)].highway,false,leg.id);
  }
  const bridge = legs('12-31').find(l => l.to.id === 'wc1');
  assert.equal(bridge.pts[1].name,'海文大桥');
  const changed = {...bridge,pts:[bridge.pts[0],bridge.pts.at(-1)]};
  assert.notEqual(Routes.key(changed),Routes.key(bridge),'Changing a via point must invalidate road metrics and geometry together');
});

test('island visit routes to the mainland pier, with ferry connectors outside the driving distance', () => {
  const y8 = items.find(it => it.id === 'y8'), y3 = {...items.find(it => it.id === 'y3'),time:'14:30'};
  const leg = Routes.plan([y8,y3]).find(l => l.to.id === 'y3');
  assert.equal(leg.pts.at(-1),leg.to.routeAnchor);
  assert(Routes.distance(leg.to,leg.pts.at(-1)) > 3);
  const pier = leg.pts.at(-1), route = {c:[[y8.lng,y8.lat],[pier.lng,pier.lat]],km:1,min:1};
  assert(Routes.connectors(leg,route).some(c => c.kind === 'ferry'));
});

test('edited stop order cannot silently apply another leg’s coastal detour', () => {
  const list = day('12-31');
  const lunchIndex = list.findIndex(it => it.id === 'wc1');
  list.splice(lunchIndex,0,{...list[lunchIndex - 1],id:'custom-stop',time:'12:00'});
  const leg = Routes.plan(list).find(l => l.to.id === 'wc1');
  assert.equal(leg.from.id,'custom-stop');
  assert.equal(leg.pts.length,2);
  assert.equal(Routes.shortfall({from:{time:'12:00'},to:{time:'13:00'}},{min:80}),20);
});

test('invalid road responses fail explicitly rather than producing fake distances', () => {
  const leg = legs('12-31').find(l => l.to.id === 'wc1');
  assert.throws(() => Routes.parse(leg,{error:'No path'}),/No path/);
  assert.throws(() => Routes.parse(leg,{trip:{status:0,units:'miles',legs:[{}]}}),/未找到/);
  assert.equal(Routes.valid({c:[[110,20],[110.1,20.1]],km:-1,min:1}),false);
});
