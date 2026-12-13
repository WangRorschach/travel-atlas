(function (root) {
  'use strict';
  const Core = typeof module === 'undefined' ? root.AtlasCore : require('./atlas-core.js');
  const point = p => p.routeAnchor || p;
  const radians = n => n * Math.PI / 180;
  function distance(a, b) {
    const h = Math.sin(radians(b.lat - a.lat) / 2) ** 2 +
      Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(b.lng - a.lng) / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function plan(items) {
    const stops = items.filter(it => it.time);
    return stops.slice(1).map((to, i) => {
      const from = stops[i];
      const kind = to.leg === 'flight' ? 'flight' : from.leg === 'hike' || to.leg === 'hike' ? 'hike' :
        !Core.isLocated(from) || !Core.isLocated(to) ? 'unknown' : to.leg === 'cycle' ? 'cycle' : 'drive';
      const via = to.routeFrom === from.id ? to.routeVia || [] : [];
      const pts = [point(from), ...via, point(to)];
      return {
        id: `${from.id}--${to.id}`, from, to, kind, pts,
        coastal: !!to.coastal, approximate: [from, to].some(p => Core.accuracy(p) === 'area'),
        local: ['drive', 'cycle'].includes(kind) && pts.length === 2 && distance(pts[0], pts[1]) < .02
      };
    });
  }
  function key(leg) {
    return `v1:${leg.kind}:${leg.coastal ? 'coast' : 'normal'}:` +
      leg.pts.map(p => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  }
  function url(leg) {
    const costing = leg.kind === 'cycle' ? 'bicycle' : 'auto';
    const query = {
      locations: leg.pts.map((p, i) => ({lon:p.lng, lat:p.lat, type:i === 0 || i === leg.pts.length - 1 ? 'break' : 'through'})),
      costing, units:'kilometers',
      costing_options: {auto: {use_highways:leg.coastal ? 0 : 1, use_tolls:leg.coastal ? 0 : .5}},
      directions_options: {units:'kilometers'}
    };
    return 'https://valhalla1.openstreetmap.de/route?json=' + encodeURIComponent(JSON.stringify(query));
  }
  function decode(shape) {
    let index = 0, lat = 0, lng = 0;
    const result = [];
    function value() {
      let shift = 0, n = 0, b;
      do {
        if (index >= shape.length || shift > 30) throw new Error('道路轨迹编码不完整');
        b = shape.charCodeAt(index++) - 63;
        if (b < 0 || b > 63) throw new Error('道路轨迹编码无效');
        n |= (b & 31) << shift; shift += 5;
      } while (b >= 32);
      return n & 1 ? ~(n >> 1) : n >> 1;
    }
    while (index < shape.length) {
      lat += value(); lng += value();
      result.push([lng / 1e6, lat / 1e6]);
    }
    return result;
  }
  function valid(route) {
    return route && Number.isFinite(route.km) && route.km >= 0 && Number.isFinite(route.min) && route.min >= 0 &&
      Array.isArray(route.c) && route.c.length >= 2 &&
      route.c.every(p => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Math.abs(p[0]) <= 180 && Number.isFinite(p[1]) && Math.abs(p[1]) <= 90);
  }
  function parse(leg, response) {
    const trip = response.trip;
    if (trip?.status !== 0 || !trip.legs?.length || trip.units !== 'kilometers') throw new Error(response.error || '未找到可通行道路');
    if (trip.summary.has_ferry) throw new Error('道路方案包含渡轮，请先确认陆侧码头，不能计作纯驾驶');
    const route = {
      c: trip.legs.flatMap(l => decode(l.shape)),
      km: trip.summary.length, min: trip.summary.time / 60,
      highway: !!trip.summary.has_highway,
      roads: [...new Set(trip.legs.flatMap(l => l.maneuvers.flatMap(m => m.street_names || [])))],
      provider: 'Valhalla / OpenStreetMap'
    };
    if (!valid(route)) throw new Error('道路服务返回无效轨迹或里程');
    const endpoints = [route.c[0], route.c.at(-1)].map(([lng, lat]) => ({lng,lat}));
    route.accessKm = endpoints.map((p, i) => distance(p, i ? leg.pts.at(-1) : leg.pts[0]));
    if (route.accessKm.some(km => km > 1.5)) throw new Error('地点距离可通行道路超过 1.5 km，请确认入口');
    return route;
  }
  function connectors(leg, route) {
    if (!route) return [];
    const result = [];
    for (const [stop, roadPoint] of [[leg.from, route.c[0]], [leg.to, route.c.at(-1)]]) {
      const access = point(stop);
      const road = {lng:roadPoint[0],lat:roadPoint[1]};
      if (distance(access, road) > .025) result.push({kind:'access', c:[[access.lng,access.lat],roadPoint]});
      if (stop.routeAnchor) result.push({kind:stop.routeAnchor.mode || 'ferry', c:[[stop.lng,stop.lat],[access.lng,access.lat]]});
    }
    return result;
  }
  function minutes(time) { const [h, m] = time.split(':').map(Number); return h * 60 + m; }
  function shortfall(leg, route) {
    return Math.max(0, Math.ceil(route.min - (minutes(leg.to.time) - minutes(leg.from.time))));
  }
  root.AtlasRoutes = {plan, key, url, parse, valid, distance, connectors, shortfall};
  if (typeof module !== 'undefined') module.exports = root.AtlasRoutes;
})(globalThis);
