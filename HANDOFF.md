# 开发交接

更新于 2026-12-12（Asia/Shanghai）。稳定约定见 `AGENTS.md`，使用和测试见 `README.md`，安装路径及备份仅记在本机 `LOCAL_SETUP.md`。

## 当前基线

- 仓库 [Alpaca-Node](https://github.com/a-dreaming-alpaca/Alpaca-Node)。源码位于仓库根目录。功能提交 `f3f2d97`、`8ac52f9`、`2e8858c` 已推送至 `origin/master` 并核对远端。已同步本机 Wallpaper Engine 导入副本，未打包。旧 ZIP 不能覆盖当前源码。
- `f3f2d97` 在启动时核对监听端口的进程归属，启动失败时只清理本次创建的子进程。`8ac52f9` 把网速差分移入 `telemetry-extra.ps1`。首个样本、网卡切换、计数器回退或无有效时间间隔时返回 null，真实空闲仍为零。
- `2e8858c` 分离网页采样、监控展示、动画和汇报视图。宿主暂停与页面挂起独立处理，恢复后重新采样。过期请求不能写入读数、记忆、连接状态或定时器。新汇报随旧消息下移逐渐显示，避免切换瞬间叠字。保留原布局、薄荷配色、正脸 0/1 留白轮廓与英文文案。

## 代码入口

| 文件 | 职责 |
| --- | --- |
| `wallpaper/app.js` | 模块接入、缩放、宿主属性、暂停恢复和记忆时机 |
| `wallpaper/telemetry.js`、`dashboard.js` | 监控请求与超时、实时读数和排行 |
| `wallpaper/renderer.js` | 角色缓存、眨眼、注视和背景，最高 15 FPS |
| `wallpaper/report-view.js`、`reports.js`、`memory.js` | 汇报展示和交互、行为决策、存储校验及降级 |
| `wallpaper/music.js`、`music-*.ps1`、`music-window.cs` | 可选的配对音乐服务及 PotPlayer 控制 |
| `collector.ps1`、`telemetry-*.ps1`、`gpu-adapters.cs`、`campus-status.py` | 本机只读服务、Windows 采样、NVIDIA 优先与 WDDM 回退、校园网只读联动 |

脚本加载顺序以 `wallpaper/index.html` 为准。新增脚本同步检查 `collector.ps1` 固定资源和 `tools/package_release.py` 的 `WEB_ASSETS`。记忆键仍是 `alpaca-node.memory.v1`，上限 32 KiB、有效期 30 天。浏览器与壁纸宿主各自存储。手动发言与自动闲聊共用开关及去重记录，真实事件和负载汇报优先。

## 验证与部署

- Node 三组回归通过，含跨暂停和页面挂起的八种响应顺序、重叠暂停、超时恢复、帧率与缓存、手动发言、记忆和音乐交互。Windows PowerShell 5.1 六组检查通过，覆盖启动、网速、GPU、校园网、模拟播放器与本机音乐桥。发布清单 `--check` 通过。
- 本机重启采集器与音乐服务，连续采样正常，实机 GPU 为 NVIDIA SMI。HTTP 与已导入副本的 10 个公共网页文件均和源码一致。HTTP 不提供本机配对文件。已备份，项目元数据、预览和引擎配置哈希未变，保留原 19 项轮换。
- 浏览器预览实测 720p、1080p、1440p 布局，手动发言、过渡和刷新后原文及时间保留。Wallpaper Engine 独立原生预览实测实时读数、角色、音乐入口及手动发言。关闭并重开后原汇报、署名和时间保留，测试窗口已关闭。
- 未强制切换真实桌面轮换、未改属性面板或控制实际播放。跨轮换时序以 Node 模拟覆盖，真实轮换、其他显卡实机和真实视频替换确认仍待按需核验。常用目录、专注计时等仍是讨论中的想法。
