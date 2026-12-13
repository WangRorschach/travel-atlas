(function (root) {
  'use strict';
  const types = new Set(['play', 'food', 'hotel', 'sport', 'trans']);
  const same = (a, b) => {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => same(a[k], b[k]));
  };
  function validate(data) {
    if (!Array.isArray(data) || !data.length || data.length > 200) throw new Error('需要非空目的地列表（最多 200 个）');
    const ids = new Set();
    function point(p) {
      if (!p || !/^[a-zA-Z0-9_-]+$/.test(p.id) || ids.has(p.id)) throw new Error('地点编号无效或重复');
      ids.add(p.id);
      if (typeof p.name !== 'string' || !p.name.trim()) throw new Error('地点名称不能为空');
      if (!Number.isFinite(p.lat) || Math.abs(p.lat) > 90 || !Number.isFinite(p.lng) || Math.abs(p.lng) > 180) throw new Error('经纬度超出范围');
      if (p.color && !/^#[\da-f]{6}$/i.test(p.color)) throw new Error('主题色格式无效');
    }
    data.forEach(d => {
      point(d);
      if (!Array.isArray(d.items) || d.items.length > 2000) throw new Error('地点列表格式无效');
      if (d.via && !['flight', 'drive', 'rail'].includes(d.via)) throw new Error('交通方式无效');
      d.items.forEach(it => {
        point(it);
        for (const p of [...(it.routeVia || []), ...(it.routeAnchor ? [it.routeAnchor] : [])]) {
          if (!Number.isFinite(p.lat) || Math.abs(p.lat) > 90 || !Number.isFinite(p.lng) || Math.abs(p.lng) > 180) throw new Error('途经点经纬度无效');
        }
        if (!types.has(it.type)) throw new Error('地点分类无效');
        if (it.day && !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(it.day)) throw new Error('日期请使用 MM-DD');
        if (it.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(it.time)) throw new Error('时间请使用 HH:mm');
        if (it.rating && (!Number.isFinite(+it.rating) || +it.rating < 1 || +it.rating > 5)) throw new Error('评分应为 1–5');
      });
    });
    return data;
  }
  function wgs2gcj(lng, lat) {
    if (lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271) return [lng, lat];
    const a = 6378245, ee = 0.00669342162296594323, x = lng - 105, y = lat - 35;
    let dLat = -100 + 2*x + 3*y + .2*y*y + .1*x*y + .2*Math.sqrt(Math.abs(x));
    dLat += (20*Math.sin(6*x*Math.PI) + 20*Math.sin(2*x*Math.PI))*2/3 + (20*Math.sin(y*Math.PI) + 40*Math.sin(y/3*Math.PI))*2/3 + (160*Math.sin(y/12*Math.PI) + 320*Math.sin(y*Math.PI/30))*2/3;
    let dLng = 300 + x + 2*y + .1*x*x + .1*x*y + .1*Math.sqrt(Math.abs(x));
    dLng += (20*Math.sin(6*x*Math.PI) + 20*Math.sin(2*x*Math.PI))*2/3 + (20*Math.sin(x*Math.PI) + 40*Math.sin(x/3*Math.PI))*2/3 + (150*Math.sin(x/12*Math.PI) + 300*Math.sin(x/30*Math.PI))*2/3;
    const rl = lat / 180 * Math.PI, m = 1 - ee*Math.sin(rl)**2, sm = Math.sqrt(m);
    return [lng + dLng*180/(a/sm*Math.cos(rl)*Math.PI), lat + dLat*180/((a*(1-ee))/(m*sm)*Math.PI)];
  }
  function gcj2wgs(lng, lat) {
    let w = [lng, lat];
    for (let i = 0; i < 5; i++) {
      const g = wgs2gcj(...w);
      w = [w[0] - (g[0] - lng), w[1] - (g[1] - lat)];
    }
    return w;
  }
  function normalize(data) {
    const copy = structuredClone(validate(data));
    copy.forEach(d => [d, ...d.items.flatMap(it => [it, ...(it.routeVia || []), ...(it.routeAnchor ? [it.routeAnchor] : [])])].forEach(p => {
      if (p.coordinateSystem === 'GCJ-02') [p.lng, p.lat] = gcj2wgs(p.lng, p.lat);
      else if (p.coordinateSystem && p.coordinateSystem !== 'WGS84') throw new Error('不支持的坐标体系');
      p.coordinateSystem = 'WGS84';
    }));
    const items = copy.flatMap(d => d.items);
    function resolve(p, seen = new Set()) {
      if (!p.locationRef || p.locationAccuracy === 'manual') return;
      if (seen.has(p.id)) throw new Error('区域参考不能循环引用');
      const ref = items.find(it => it.id === p.locationRef);
      if (!ref) return;
      seen.add(p.id); resolve(ref, seen);
      p.lat = ref.lat; p.lng = ref.lng;
      p.locationAccuracy = 'area';
      p.locationSource = ref.locationSource;
    }
    items.forEach(it => resolve(it));
    return copy;
  }
  // Three-way migration updates unchanged defaults, preserving edits, additions and deletions.
  function migrate(local, oldData, fresh) {
    if (!local) return structuredClone(fresh);
    function fields(value, old, next) {
      const merged = structuredClone(value);
      Object.keys(next).filter(k => k !== 'items').forEach(k => {
        if (same(value[k], old[k])) merged[k] = structuredClone(next[k]);
      });
      if (value.lat !== old.lat || value.lng !== old.lng || value.name !== old.name) {
        merged.locationAccuracy = value.locationAccuracy || 'unverified';
        delete merged.locationSource;
        delete merged.address;
        delete merged.locationRef;
        delete merged.routeVia;
        delete merged.routeAnchor;
      }
      return merged;
    }
    function entities(values, olds, nexts, destinations) {
      const result = values.flatMap(value => {
        const old = olds.find(x => x.id === value.id), next = nexts.find(x => x.id === value.id);
        if (!old) return [structuredClone(value)];
        if (!next) return same(value, old) ? [] : [structuredClone(value)];
        const merged = fields(value, old, next);
        if (destinations) merged.items = entities(value.items, old.items, next.items, false);
        return [merged];
      });
      nexts.filter(n => !olds.some(o => o.id === n.id) && !values.some(v => v.id === n.id))
        .forEach(n => {
          const following = nexts.slice(nexts.indexOf(n) + 1).find(x => result.some(v => v.id === x.id));
          const index = following ? result.findIndex(v => v.id === following.id) : result.length;
          result.splice(index, 0, structuredClone(n));
        });
      return result;
    }
    return validate(entities(local, oldData, fresh, true));
  }
  const accuracy = p => p.locationAccuracy || 'unverified';
  const isLocated = p => ['poi', 'manual', 'area'].includes(accuracy(p));
  function navUrl(p, city = '') {
    if (accuracy(p) === 'poi' || accuracy(p) === 'manual') {
      const g = wgs2gcj(p.lng, p.lat);
      return `https://uri.amap.com/marker?position=${g.map(n => n.toFixed(6)).join(',')}&name=${encodeURIComponent(p.name)}&coordinate=gaode&callnative=1`;
    }
    return `https://uri.amap.com/search?keyword=${encodeURIComponent(p.navigationQuery || `${city} ${p.name}`)}&callnative=1`;
  }
  root.AtlasCore = { validate, normalize, migrate, wgs2gcj, gcj2wgs, accuracy, isLocated, navUrl };
  if (typeof module !== 'undefined') module.exports = root.AtlasCore;
})(globalThis);
