# 环球旅行图鉴 · Travel Atlas

单文件旅行地图应用：3D 地球 + 城市地图（高德底图）、按天日程时间线、自驾路线沿真实道路（OSRM）。当前内容为海南自驾行程（12-30 ~ 01-04，海口 → 万宁 → 陵水/五指山 → 三亚）。

## 运行
```bash
python3 -m http.server 8931
```
打开 http://localhost:8931/

依赖已放在 `vendor/`（maplibre-gl 4.7.1、globe.gl 2.46.2 及地球贴图）。
