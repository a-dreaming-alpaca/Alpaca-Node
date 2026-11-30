# 开发交接

更新日期：2026-11-30（Asia/Shanghai）。本文件记录项目进度，稳定约定见 `AGENTS.md`，完整使用说明见 `README.md`。

## 当前基线

- 仓库：<https://github.com/a-dreaming-alpaca/Alpaca-Node>，SSH remote 为 `git@github.com:a-dreaming-alpaca/Alpaca-Node.git`。
- 2026-11-30 的功能提交 `Add paired PotPlayer music controls to the wallpaper` 以 `0b6eb3b` 为父提交，包含音乐控制和两个带句号的文字入口。本机 Wallpaper Engine 已同步。本次发布目标为 `origin/master`，无新 ZIP。
- 源码直接放在仓库根目录，已从旧 `Alpaca-Node-v12/` 子目录归并。旧 ZIP 是历史发布内容，不包含之后所有更新，不能用来覆盖当前源码。

## 已完成

- 原薄荷主导配色、浅紫正脸 0/1 留白轮廓。白填充已经撤回；`alpaca-outline/` 是独立静态研究，正式动效在 `wallpaper/app.js`。
- 左羊驼／中汇报／右监控，底部 CPU、内存、I/O 前四名；最新消息常驻，旧消息淡出，汇报正文与监控首行对齐。
- GPU：NVIDIA SMI 优先，缺失时使用 Windows WDDM；专用与共享内存分开显示，不因核显小专用池接近满额误报。
- 本机 CPU、内存、GPU、网络、磁盘、进程排行、CPU 趋势、开机流量估计及真实系统事件；可选只读校园网状态/重连日志联动。
- 51 条课件英文引用及羊驼短句；真实事件和高负载优先，最近 10 条引用、5 条短句暂不重复。
- 中栏下方 `Say something.` 文字按钮主动请求文案，外观仅一行文字，保留原大小写和空格，无箭头、下划线或可见提示短句。复用开关、70% / 30% 选择、近期去重与现有记忆。绕过自动闲聊等待，支持采集器离线和机器忙碌时主动请求；成功后 8 秒防连点，刚出现的汇报与未过期待播事件优先。手动发言不延迟之后的真实事件/负载提醒；暂停时不可点击，离线请求不启动自动闲聊。仅改已有网页脚本，没有新增命令接口或持久化 schema。
- 状态记忆保存最新一条汇报及原时间、闲聊剩余等待、重复规避记录与提醒冷却。切走期间冻结闲聊余量，提醒冷却按真实时间流逝；恢复不重播历史事件或沿用旧负载证据。
- Wallpaper Engine 属性：`personality`、`quotes`、`smalltalk`、`memory`。默认标准、两个文案开关和记忆开启；关闭记忆会清除专属记录，真实状态提醒仍保留。

| 性格 | 首次／安静后等待 | 后续随机闲聊间隔 |
| --- | --- | --- |
| 安静 `quiet` | 6 分钟 | 8–12 分钟 |
| 标准 `standard` | 3 分钟 | 3–6 分钟 |
| 健谈 `chatty` | 1 分钟 | 1–3 分钟 |

两个文案开关均开启时，70% 为引用、30% 为短句；只开启一种时只使用该类型。CPU ≥65%、GPU ≥75% 或内存 ≥85% 会推迟闲聊。事件/负载汇报、实际断线及采样间断也会影响等待；正常记忆恢复保留剩余时间。

## 源码定位

| 入口 | 职责 |
| --- | --- |
| `wallpaper/index.html` / `style.css` | 信息结构、三栏布局与颜色 |
| `wallpaper/app.js` | 实时读数、Canvas 动效、属性回调及记忆接入 |
| `wallpaper/reports.js` | 汇报/闲聊决策、性格、核心快照与恢复 |
| `wallpaper/memory.js` | localStorage 适配器、记录校验、异常降级 |
| `wallpaper/project.json` | Wallpaper Engine 属性定义 |
| `collector.ps1` | 只读监控 HTTP 服务与采样协调 |
| `wallpaper/music.js`、`music-bridge.ps1`、`music-player.ps1`、`music-window.cs` | 音乐 UI、配对服务与 PotPlayer 定向窗口控制。歌曲标题使用曲库文件名 |
| `telemetry-gpu.ps1` / `gpu-adapters.cs` | GPU 采集与 DXGI 映射 |
| `telemetry-extra.ps1` / `campus-status.py` | 系统事件、流量与可选校园网联动 |
| `tools/` | 引用提取/同步、发布清单及 GPU 检查 |

脚本加载顺序为 `reports.js` → `memory.js` → `music.js` → `app.js`。记忆键是 `alpaca-node.memory.v1`，上限 32 KiB，记录有效期 30 天；浏览器与 Wallpaper Engine 各自存储，不能假定共享记忆。

## 验证与部署状态

2026-11-30 本机已配置音乐，导入副本更新为单行 `Say something.` 与音乐入口，当前 19 项轮换与部署前一致。曲库路径、配对与备份仅留在本机；启动器管理独立音乐服务，原采集器新增 music.js 固定资源映射。

- Node 三份回归通过，包括暂停、轮换、过期响应隔离与重新加载。Windows PowerShell 5.1 的两项音乐回归通过，覆盖原生窗口协议、Unicode 嵌套曲库、固定动作、配对校验和确认切换。
- 实际 PotPlayer 打开本机曲库；播放器更新后复测读取当前曲目、暂停、保留进度继续、下一首。重启服务及重载壁纸后仍为暂停，Wallpaper Engine 独立原生预览显示 `Resume music.`，点击继续和暂停均生效。已关闭该测试窗口。
- 本次音乐在 Node 和原生预览验证。过往普通浏览器已验证手动汇报刷新保留与 720p 排版。视频替换二次确认有模拟回归，尚未用真实电影验证；原有属性面板与真实轮换后的羊驼记忆仍待实测。
- 既有 GPU 和校园网 PowerShell 检查此前已通过，此次未改其采集逻辑。发布文件清单已检查，包含音乐公共资源，不含本机配对文件。

## 后续方向与交接维护

手动格言/短句和本机 PotPlayer 音乐库已实现。打开常用目录、专注计时仍是讨论中的想法。更有信息量的汇报、内容呼应动作及更新/回滚工具也仍只是后续方向，不应自动开始。

接手新任务时先查看当前 Git、读取相关源码和本机配置，保留未提交改动。完成后更新本文件的功能基线、实际检查与部署范围；详细操作说明仍放 README，固定偏好放 AGENTS，本机路径放 LOCAL_SETUP。
