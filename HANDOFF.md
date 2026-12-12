# 开发交接

更新于 2026-12-13（Asia/Shanghai）。稳定约定见 `AGENTS.md`，使用和测试见 `README.md`，安装路径及备份仅记在本机 `LOCAL_SETUP.md`。

## 当前基线

- 2026-12-13 界面字符动效提交 `d1251f4` 已同步本机 Wallpaper Engine 副本并推送至 `origin/master`，未打包。首次取得主机名、名称变更及在线每 60–90 秒解码，负载状态词变化时切片，三个榜单分别对新入前四的进程名重组。首次、暂停恢复及数据中断后的首个有效榜只建立基线。读数、计数、名次和汇报正文不加动效。
- 2026-12-13 羊驼动效提交 `c29d232` 已同步本机 Wallpaper Engine 副本并推送至 `origin/master`，未打包。启动时完整归位，日常间隔 12–16 秒交替切片和归位，发言时从左向右归位。本次加载内的采集器连接经历成功、失败、恢复才触发加强切片接归位。发言和重连重置等待，保留下一个日常动效。
- 2026-12-13 字节雨功能提交 `ee7b0a5` 已同步到本机 Wallpaper Engine 导入副本并推送至 `origin/master`，未打包。原背景纹理开关控制全屏低亮度 0/1 字节雨，保留石墨底、羊驼和排版。远近两层字符连续下移，固定遮罩为文字和羊驼留白。每 3 秒更新半分辨率缓存，暂停后从原位置继续。
- 仓库 [Alpaca-Node](https://github.com/a-dreaming-alpaca/Alpaca-Node)。源码位于仓库根目录。功能提交 `f3f2d97`、`8ac52f9`、`2e8858c` 已推送至 `origin/master` 并核对远端。已同步本机 Wallpaper Engine 导入副本，未打包。旧 ZIP 不能覆盖当前源码。
- `f3f2d97` 在启动时核对监听端口的进程归属，启动失败时只清理本次创建的子进程。`8ac52f9` 把网速差分移入 `telemetry-extra.ps1`。首个样本、网卡切换、计数器回退或无有效时间间隔时返回 null，真实空闲仍为零。
- `2e8858c` 分离网页采样、监控展示、动画和汇报视图。宿主暂停与页面挂起独立处理，恢复后重新采样。过期请求不能写入读数、记忆、连接状态或定时器。新汇报随旧消息下移逐渐显示，避免切换瞬间叠字。保留原布局、薄荷配色、正脸 0/1 留白轮廓与英文文案。

## 代码入口

| 文件 | 职责 |
| --- | --- |
| `wallpaper/app.js` | 模块接入、缩放、宿主属性、暂停恢复和记忆时机 |
| `wallpaper/telemetry.js`、`dashboard.js` | 监控请求与超时、实时读数、排行及界面字符动效 |
| `wallpaper/renderer.js` | 角色缓存、日常轮换、事件动效、眨眼、注视和字节雨，最高 15 FPS |
| `wallpaper/report-view.js`、`reports.js`、`memory.js` | 汇报展示和交互、行为决策、存储校验及降级 |
| `wallpaper/music.js`、`music-*.ps1`、`music-window.cs` | 可选的配对音乐服务及 PotPlayer 控制 |
| `collector.ps1`、`telemetry-*.ps1`、`gpu-adapters.cs`、`campus-status.py` | 本机只读服务、Windows 采样、NVIDIA 优先与 WDDM 回退、校园网只读联动 |

脚本加载顺序以 `wallpaper/index.html` 为准。新增脚本同步检查 `collector.ps1` 固定资源和 `tools/package_release.py` 的 `WEB_ASSETS`。记忆键仍是 `alpaca-node.memory.v1`，上限 32 KiB、有效期 30 天。浏览器与壁纸宿主各自存储。手动发言与自动闲聊共用开关及去重记录，真实事件和负载汇报优先。

## 验证与部署

- Node 三组回归与发布清单 `--check` 通过。新增模拟覆盖主机名定时、状态切片、逐榜判定、实际位移、长名称、低帧率、关闭动画及暂停和重连后的基线。后端未改，未重跑 PowerShell 检查。
- 已备份并同步 `style.css`、`renderer.js`、`dashboard.js`、`app.js`。HTTP 四个文件和导入副本全部 10 个公共网页文件均与源码哈希一致。项目元数据、预览图、引擎配置哈希未变，保留 19 项轮换。
- 浏览器实测 720p、1080p、1440p，三组满排行无页面溢出，观察到三类动效。Wallpaper Engine 独立预览确认实时更新、新上榜进程名重组和原有羊驼动画，测试窗口已关闭。主机名周期和状态切片未在宿主单独核验。音乐入口仍显示 `Music unavailable.`，原因待核验。
- 未强制切换真实桌面轮换、未改属性面板或控制实际播放。跨轮换时序以 Node 模拟覆盖，真实轮换、其他显卡实机和真实视频替换确认仍待按需核验。常用目录、专注计时等仍是讨论中的想法。
