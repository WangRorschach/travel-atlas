# 环球旅行图鉴 · Travel Atlas

单文件旅行地图应用：3D 地球 + 城市地图（高德底图）、按天日程时间线、自驾路线沿真实道路（OSRM）。当前内容为海南自驾行程（12-30 ~ 01-04，海口 → 万宁 → 陵水/五指山 → 三亚）。

## 运行
```bash
python3 -m http.server 8931
```
打开 http://localhost:8931/

依赖已放在 `vendor/`（maplibre-gl 4.7.1、globe.gl 2.46.2 及地球贴图）。

## 多设备同步
行程数据保存在 `data.json`。网页打开时从 GitHub 读取最新版本；在网页里添加/编辑后自动提交回本仓库。
- 只读：无需任何设置，任何设备打开 https://wangrorschach.github.io/travel-atlas/ 即可查看。
- 编辑同步：长按（电脑可右键）底栏「☁ 同步」按钮，粘贴 Fine-grained 令牌（仅选 travel-atlas 仓库，Contents: Read and write）。令牌只保存在该设备浏览器中。
