# 沿海慢游 · Travel Atlas

手机优先的海南旅行手册，行程日期为 2026-12-30 至 2027-01-04。首页不创建 WebGL、不请求路线；地图和可选的 3D 地球按需加载。展开卡片即可看详情、编辑和打开高德，不必先等待地图。

## 安装到 iPhone / iPad

这是 **PWA 网页 App，不是 App Store / TestFlight 原生应用**，没有 `.ipa`，无需描述文件或 Apple ID。建议 iOS / iPadOS 16.4 及以上。

1. 先将本版本发布到 HTTPS 静态网站。仓库既有 GitHub Pages 地址是 https://wangrorschach.github.io/travel-atlas/ ，只有变更发布到 Pages 的源分支后才会显示新版；在工作分支修改不会自动更新网站。
2. 在 iPhone **Safari** 打开网站，点底部「安装」，等提示“离线行程已就绪”。
3. 点 Safari 的「分享」→「添加到主屏幕」→「添加」；如果出现「作为网页 App 打开」选项，请开启。
4. 从桌面「沿海慢游」图标联网打开一次，再离线使用。将同一个 HTTPS 链接分享给朋友，他们也可添加到主屏幕。

本地 ZIP 只是网站部署包，不能像 APK 那样直接安装到 iPhone。原生 App Store / TestFlight 分发需要另外准备 Apple 开发者账号、签名和 Xcode 构建。

离线可阅读行程和本机编辑；**地图瓦片、地点搜索、GPS 辅助地图和外部导航需要联网**，不缓存离线地图。Safari 与主屏幕 App 的数据容器可能不共享，用「安装」面板内的 JSON 导出/导入转移编辑。系统可能清理长期未用的网页缓存，请保留 JSON 备份。

## 第二天：海口 → 文昌 → 琼海 → 万宁

07:45 早餐、08:30 取车、09:30 骑楼老街；11:30 左右离开海口，13:15 文昌椰子鸡，14:15 东郊椰林；沿海向南，经潭门、博鳌，约 20:00 到万宁入住，20:30 晚餐。原第二天下午水上活动移为次日备选。

以上均为**计划时刻，不是实测车程**。景点主要是沿途短停；拥堵时缩短或跳过停留，不赶路。应用展示沿海停靠顺序虚线，不把 OSRM 最快路线冒称“贴海路线”。请逐段核对高德和环岛旅游公路路标，最终以实际道路、开放及天气情况为准。

## 坐标与准确性

- `data.json` 是当前默认行程的唯一来源。注明 `coordinateSystem: "GCJ-02"` 的高德 POI 在加载时转换成 WGS84；本机保存、GPS、导出统一为 WGS84。切高德底图或跳转高德导航时只转换一次，切回 WGS84 底图也转换相机中心。
- `locationAccuracy: "poi"` 表示核对过公开地图 POI；来源在 `locationSource`，界面可打开。**不是实地测量或停车入口保证**。所用资料核对日期：2026-12-13。
- `area` 表示海湾、村镇等区域参考，空心虚线标记，只提供名称搜索。没有选定的椰子鸡餐厅、冲浪俱乐部等不能假装有精确店址。
- 无 `locationAccuracy` 或 `unverified` 的旧点不显示误导性地图标记，也不用于导航坐标，改为高德名称搜索。酒店以订单地址及店家入口定位为准。
- 编辑可选 WGS84 / GCJ-02。只有勾选“已核对具体地点”才启用点位导航；名称或坐标改动后会清除旧来源。
- 其他日期的实线仅表示已确认点间的 OSRM 估算，不是整天总路程；虚线不是可驾驶/徒步轨迹。

已修正/标注的关键资料包含：骑楼老街、东郊椰林、潭门、博鳌海的故事、石梅湾、日月湾、神州半岛灯塔、海棠湾免税城、后海、美兰机场。具体源链接随地点保存在 `data.json`。

## 本地运行与验证

```powershell
npm start
```

打开 http://127.0.0.1:8931/ 。运行服务器无需安装依赖；或者使用 `python -m http.server 8931`。不要直接双击 HTML（`file://` 无法安装 Service Worker）。

```powershell
npm ci
npx playwright install chromium webkit
npm test
npm run test:browser
```

已有 Chrome 时可设置 `$env:PLAYWRIGHT_CHROMIUM_CHANNEL = 'chrome'`，只需安装 WebKit。浏览器测试在 iPhone 尺寸 WebKit 和 Chromium 中覆盖卡片、持久化、离线、触控布局、地图坐标/GPS 和底图切换。自动化不是实机 iPhone 安装测试。`npm run icons` 从 `icons\icon.svg` 生成 PNG 图标。

静态部署需包含 `index.html`、`data.json`、`atlas-core.js`、`mobile.css`、`install.js`、`manifest.webmanifest`、`sw.js`、`icons`、`vendor`。无需后端、构建或第三方托管。修改应用壳时须更新 `sw.js` 的 `CACHE` 名称；数据采用网络优先、离线回退。新 Service Worker 在旧窗口关闭后激活，更新时关闭旧网页/主屏幕 App 后重新打开。

## 本机数据与可选同步

已有设备首次升级会三方合并：更新未修改的默认字段、保留自定义编辑/新增/删除，旧数据备份在本机 `travel-atlas-before-coastal-v2`。HTML 中 `LEGACY_SAMPLE` 只用于旧版迁移，不是第二份当前行程；后续默认更新用保存的 `travel-atlas-seed` 合并。用户修改的旧日程可能与新版冲突，请自行检查，或先导出再恢复新版默认。

默认从当前网站读取 `data.json`，不向 GitHub 自动发送数据，也不会用 `main` 的旧行程覆盖本地测试。编辑保存在当前设备，可通过 JSON 分享。

原有 GitHub 同步仍可手动开启：长按底栏「同步」，设置仅限本仓库 Contents 读写的 Fine-grained token；令牌只保存在本机。**开启后编辑会提交到 `main`，从而更新公开行程**，不要存放隐私行程或分享令牌。出现并发修改会保留本机数据、提示核对，不自动覆盖远程。旧版远程数据不会覆盖新版。
