# ALPACA NODE / 薄荷主导

石墨底、兰紫羊驼、薄荷读数的电脑监控壁纸，适配 Wallpaper Engine 的 Web 网页壁纸。

仓库：<https://github.com/a-dreaming-alpaca/Alpaca-Node>。源码已从原来的 `Alpaca-Node-v12/` 子目录归并到仓库根目录；克隆后直接运行根目录 `Start-Alpaca.cmd`，导入 `wallpaper/index.html`。安装目录保持可写，保留文件间的相对位置。

## 换对话继续开发

在 Codex 中选择这个项目目录后新建对话。项目入口是 [AGENTS.md](AGENTS.md)（固定约定与读取顺序），接着读 [HANDOFF.md](HANDOFF.md)（当前进度、验证范围和待核验项）；本机部署另见 `LOCAL_SETUP.md`，它不随 Git 同步。

开场可说：「先读项目里的 AGENTS.md 和 HANDOFF.md，确认当前状态，再继续开发。」这些文件保存的是已整理的项目上下文；新对话不会因此自动获得旧聊天全文。后续有实质改动时同步更新交接，保持代码、Git 与文档一致。

## 本版变化

- 采样、读数、角色绘制和汇报展示各自独立。Wallpaper Engine 暂停或页面挂起时取消监控请求，两个暂停条件都解除后立即重新采样。迟到的旧请求不会改写读数或把连接标成离线。
- 采集器启动时核对本次进程和监听端口，启动失败会清理本次启动的子进程。已有服务仍可复用。
- 中栏可选 PotPlayer 音乐控制。点击 `Play music.` 打开本机音频曲库，播放时显示曲名，悬停或键盘聚焦可以暂停、切到下一首。使用方式见下文「本机音乐」。
- 中间汇报下方新增 `Say something.` 文字按钮，主动要一句格言或羊驼短句。仅显示一行文字，无箭头、下划线或可见提示短句。沿用文案开关、70% / 30% 选择与近期去重，绕过自动闲聊的性格等待；每次成功后等待 8 秒，刚出现的汇报与待播事件优先。点击不会延迟之后的真实事件或负载提醒，采集器离线时也可请求内置文案。
- 新增本机状态记忆：记住最新一条汇报及原时间、最近讲过的格言/短句、闲聊剩余等待及已发生提醒的冷却。切换壁纸或暂停后接着等待；不保存 CPU/GPU 数值，不把离开期间算成持续负载，不补播历史事件。恢复后的第一条实时采样重新建立事件基线。
- Wallpaper Engine 右侧属性可选「安静／标准／健谈」，分别控制闲聊频率；格言警句与羊驼短句可独立开关，真实事件与负载提醒始终保留。默认标准，沿用原 3–6 分钟节奏。「记住状态」默认开启，关闭会清除本壁纸的保存记录。
- 当前源码采用原「薄荷主导」方案：底色 #0D0F12，角色 #BBA0FF，读数及排行标题 #9BE9C2，最新汇报 #D7F6E7，标签 #A0A6B0，进程名称 #DDDFE7；异常为 #FF9388。没有采用白色读数、薄荷色进程名称的对照方案。
- 三栏按 31 / 33 / 36 的比例分配，统一间距，底部进程排行形成紧凑的数据带。
- 羊驼用 0 / 1 字符勾出长耳朵、正脸轮廓、椭圆口鼻和 Y 形鼻子，耳内、脸颊和身体留白。沿用兰紫轮廓、浅白五官和薄荷高光，保留眨眼、视线、呼吸及负载表情。
- 日常每隔 12–16 秒交替出现故障切片和字节归位，首次加载、发言和采集器重连有各自的动效。沿用 Wallpaper Engine 的羊驼动画开关。
- 主机名解码、羊驼状态词切片和新上榜进程名重组共用羊驼动画开关。监控读数、名次、进程数量和汇报正文保持原有显示方式。
- 合入仓库的自动显卡适配：优先 NVIDIA SMI，不可用时读取 Windows WDDM 的 AMD / Intel / NVIDIA 计数器。GPU MEMORY 分开显示专用显存与共享系统内存；专用显存占用不再触发负载提醒、恢复提示或推迟闲聊，避免核显的小专用内存池造成误报。
- 最新消息常驻，旧消息保持可读后继续淡出。性能优化、课程名言闲聊和系统事件汇报保留。
- 动画上限 15 FPS，静态羊驼字符缓存绘制。字节雨连续下落，每 3 秒更新一次半分辨率的背景缓存。
- 最新汇报正文顶部自动与 CPU / GPU 首行对齐，适配整套界面缩放。
- 校园网联动：采集器查找相邻 `AutoConnect` 目录，或当前用户文档中的 `ChatGPT\AutoConnect`，用现有 `status.cmd` 指向的 Python 只读查询认证状态，并读取 `autoconnect.log` 的 `reconnected` 记录。认证断开和恢复可触发英文汇报；不读取 `credentials.json`，不执行登录或断网命令。即使五秒内自动重连，日志也可补上恢复汇报。
- 物理网卡状态在每次采样时观察；Windows NetworkProfile 日志仍每约 15 秒读取一次。校园网认证状态与网卡链路状态分别记录，避免把网页认证断开误认为网线拔出。
- 修复高分辨率桌面适配：超过 1080p 时，整套界面随分辨率等比放大；4K 与宽屏不再受 2600px 最大宽度限制而集中在屏幕中央。1080p 及以下保持原布局。
- 主画面改为从左到右三栏：羊驼、中间英文汇报、右侧系统信息。底部进程排行仍横跨全宽。
- 本机名称位于整张壁纸左上角，时间与连接状态位于右上角；羊驼状态名和解释短句留在羊驼下方。
- 羊驼汇报时向右看，朝向中间的消息。

- 中间以英文汇报真实状态和闲聊。最新消息位于最上方，最大最亮且常驻；最多三条，旧消息在被替换后向下平滑移动、缩小和变暗，70 秒后逐渐淡出、90 秒移除。
- 高负载需连续观察至少 8 秒：CPU ≥80%、GPU ≥90%、内存 ≥85%、磁盘余量 ≤10%。同类高负载提醒间隔至少 90 秒，正常汇报至少间隔 8 秒。使用较低恢复阈值，避免在边界反复刷屏。
- Windows 事件按记录编号去重；启动时只建立历史基线，不重播旧日志；只播报一分钟内的新事件。采集器连接、断线和重连也会汇报，不伪装成整机网络中断。
- 汇报时羊驼短暂向右看；状态标签和原有解释短句保留。中间始终保留最新一条消息，替换后的旧消息在 90 秒内淡出。
- 标准模式安静约 3 分钟后开始闲聊，之后每 3–6 分钟随机出现一条；安静模式首次等 6 分钟，之后 8–12 分钟；健谈模式首次等 1 分钟，之后 1–3 分钟。两个文案开关均开启时，70% 使用 DSA 课件首页的 51 条英文引用，30% 使用羊驼短句；只开一种时只使用该类型。引用显示课件署名，没有署名时不补写作者。最近十条引用与五条短句暂不重复。
- 实际事件及高负载汇报优先；机器忙碌、采集断线或刚从采样中断恢复时延后闲聊。引用库随网页加载，无 AI 接口和额外联网请求。提取结果在 output/dsa-quotes，运行 tools/sync_dsa_quotes.py 可将更新后的引用同步到源码；已导入副本仍需同步 reports.js。
- reports.js 负责汇报、闲聊和消息保留规则。发布前已检查持续负载、冷却、恢复、事件去重、闲聊间隔与消息常驻行为。

- 左上角自动显示完整本机主机名（通过 .NET DNS 主机名读取，避免 COMPUTERNAME 环境变量的 15 字符短名称截断），无 Logo 或副标题。
- 右侧信息栏采用双列，显示 GPU 功耗（W）、风扇驱动报告百分比（不是 RPM），以及固定磁盘可用空间 / 总量。
- GPU 使用 NVIDIA 驱动的 power.draw、fan.speed 字段。不支持时显示 --；0% 是驱动返回的数值，可能表示风扇停转。

- 右侧信息栏显示一分钟 CPU 字符趋势、GPU 温度、本次开机流量估计值、最近三条真实系统事件。
- 趋势按 2 秒一格显示，使用最近一次采样（最多沿用 6 秒），无采样处为点。采集器刚启动时逐渐填充；网页刷新不清空采集器中的历史，采集器重启会重新积累。
- GPU 温度由 nvidia-smi 的 temperature.gpu 读取，单位 °C。
- 开机流量标注 ≈：汇总物理网卡累计字节，排除 VPN 等虚拟网卡重复计算。网卡计数通常从初始化起累计，不一定精确等于开机起累计；采集之前发生的重置、驱动保留旧计数等情况无法还原。已观察到的重置会接续累计，并将同一次开机状态保存至 traffic-state.json，Windows 下次启动自动按新会话重新统计。不是从壁纸打开时才开始累计。
- 系统事件包括 Windows 日志中的开机、睡眠、唤醒与网络事件，另有物理网卡状态和可选的校园网认证状态；显示最近三条。日志约 15 秒检查一次，网卡及校园网状态随采样更新；没有新事件时保持安静。悬停可查看来源和记录编号。未包含 USB 插拔监测。
- 新增 telemetry-extra.ps1，请与 collector.ps1 放在同一目录。

- 保留正脸 ASCII 羊驼、状态名及解释短句。底部为 CPU、内存、I/O 三组前四名程序排行；同名进程合并，×N 表示进程数量。

## 启动与导入

1. 双击 Start-Alpaca.cmd，后台启动本地采集程序。核心监控不需要额外安装软件；校园网联动复用现有 `AutoConnect` 项目的 Python。
2. 浏览器打开 http://127.0.0.1:8765/ 预览。
3. 在 Wallpaper Engine 编辑器中，把 wallpaper/index.html 拖到「创建壁纸」按钮，保存并应用。编辑器会复制 wallpaper 文件夹中的资源。
4. 已导入旧版的用户：在编辑器中「编辑 → 在资源管理器中打开」，使用新版 wallpaper 中的文件替换副本，再重新加载壁纸。更新采集程序后，先在旧解压目录运行 Stop-Alpaca.cmd，再在新解压目录运行 Start-Alpaca.cmd。旧采集器未停止时，新启动器会复用占用 8765 的现有采集器。

也可以将 wallpaper 文件夹整体复制到 Wallpaper Engine 的 projects/myprojects/alpaca-node 目录。

导入后在 Wallpaper Engine 的壁纸右侧属性中调整「羊驼性格」「格言警句」「羊驼短句」「记住状态」。更新已导入副本时，先备份，再同步 `style.css` 和 `index.html` 引用的所有脚本，包括 `telemetry.js`、`dashboard.js`、`renderer.js` 和 `report-view.js`，最后替换 `index.html`。仅合并 `project.json` 中新增的属性定义，保留已有取值、预览图、项目元数据及本机配对文件。

点击中栏下方的 `Say something.`，羊驼会立即从已开启的文案类型中选择一句，进入现有汇报流，并在开启记忆时保存。两个文案开关都关闭时按钮不可用；暂停期间也不响应。主动请求不需要本机命令接口、额外采样或联网，成功后重新安排自动闲聊等待；离线请求不会启动自动闲聊。

状态保存在当前浏览器或 Wallpaper Engine 的本机存储中，两个宿主各自记忆；换电脑或改变壁纸导入路径可能建立新的记录。每约 5 秒检查保存，发言、暂停及卸载时即时保存，最多 32 KiB；超过 30 天的旧记录忽略。存储不可用时仍可正常运行。关闭「记住状态」只清除本壁纸的记录，不影响其他壁纸。

采集程序始终从解压后的原目录启动，不必放到 Wallpaper Engine 目录。双击 Stop-Alpaca.cmd 可停止本目录启动的后台进程。启动失败时查看 collector-error.log。

解压包不会自动设置开机启动。需要时可将启动脚本的快捷方式放入启动文件夹（Win+R → shell:startup）；迁移目录后应重建快捷方式。在本机先前已设置的快捷方式仍指向原源码目录，解压这个包不会自动改变它。

## 换电脑使用与后台运行

### 本机音乐（可选）

Windows 上安装 PotPlayer 后，在仓库根目录用 PowerShell 运行下面的命令，将两个占位值换成实际路径。

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Enable-Music.ps1 -PlayerPath "<PotPlayer 可执行文件路径>" -LibraryPath "<音乐文件夹路径>"
```

1. 运行 `Stop-Alpaca.cmd`、`Start-Alpaca.cmd` 使配置生效。启动器会同时管理本机音乐服务。曲库和播放器路径保存在根目录的 `music.local.json`。
2. 新建**个人本机**壁纸时，导入已配对的 `wallpaper/index.html`；更新已有副本时，同步网页资源及生成的 `wallpaper/music-pair.local.js`。配对文件和本机配置含控制凭据，留在本机，分享壁纸或发布创意工坊项目前移除配对文件。发布 ZIP 只包含公共脚本。未配对的壁纸只显示羊驼对话入口。
3. 点击 `Play music.` 时，音乐服务才递归整理所选目录中的音频，跳过视频、其他播放列表和目录链接，生成临时播放列表交给 PotPlayer。播放时的曲名取自文件名；暂停显示 `Resume music.`。直接在 PotPlayer 中切歌或暂停也会同步到壁纸。
4. 若唯一的 PotPlayer 窗口打开着其他内容，第二次点击 `Switch to music?` 才会替换播放列表；`Cancel.` 可取消。多个实例或无法定位播放器时显示不可用。播放进度由 PotPlayer 管理，壁纸恢复时重新读取状态。

音乐服务仅监听 `127.0.0.1:8766`，只接受已配对客户端的固定动作。壁纸可见时约每 2.5 秒查询一次播放状态，暂停时停止查询。要在普通浏览器预览音乐，可直接打开本机已配对的 `wallpaper/index.html`；普通 HTTP 监控首页不会分发配对凭据。

### 采集器

- 当前后台采集器依赖 Windows 的 PowerShell、WMI/CIM 和事件日志。macOS/Linux 需要另行实现采集器。
- 基础监控及内置名言不需要 Python、Codex 或原始课程 PDF；只有可选的校园网联动需要 AutoConnect 对应的 Python 环境。
- GPU 自动选择采集方式：优先 NVIDIA 的 nvidia-smi；不可用时使用 Windows WDDM 性能计数器，支持 AMD / Intel / NVIDIA。本机名称、内存、磁盘和进程会自动读取新电脑；需将 telemetry-gpu.ps1、gpu-adapters.cs 与 collector.ps1 放在同一目录。
- 解压到可写目录，保留运行文件之间的相对位置。端口 8765 必须可用。修改采集端口时需同步调整 Launch-Alpaca.ps1 中的地址和端口检查、wallpaper/telemetry.js 中的接口地址以及音乐预览的本机来源。
- 发布包不包含旧压缩包、课程 PDF、日志、collector.pid、traffic-state.json 或本机启动快捷方式；包含 GPU 模块与 tools/test-gpu.ps1 逻辑检查。release-manifest.json 仅在实际打包时生成，本次源码合并不重新打包。
- 采集进程启动后常驻，收到 /metrics 请求时才采集。轮换到别的壁纸且没有预览页请求时，它主要等待连接，内存仍保留。打开的浏览器预览页也会请求采样。

## 数据口径

- CPU：Windows 性能计数器的整机使用率。
- 内存：物理内存已用比例，容量以 GiB 显示。
- GPU：有可用的 NVIDIA SMI 利用率时显示第一张 NVIDIA 显卡。否则读取 DXGI 返回的第一张 AMD / Intel / NVIDIA 硬件显卡，排除软件和远程显示设备。Windows 路径按 LUID 匹配计数器，同一物理引擎各进程相加，再取最忙引擎，不将并行引擎或不同显卡相加。显卡清单每分钟刷新；这是单张显卡读数，并非多卡合计或按活动显卡自动切换。
- GPU MEMORY：百分比及 DEDICATED 只表示专用显存占用；SHARED 单独表示共享系统内存已用 / Windows 共享上限。共享上限不是预先分配的显存；核显的专用池接近满额也不代表全部可用 GPU 内存耗尽。不是显存带宽利用率。
- Windows WDDM 路径可显示 GPU 利用率、专用显存和共享内存。温度、功耗和风扇没有通用 Windows 数据源，此路径显示 --；NVIDIA 路径保留驱动支持的传感器。缺失计数器显示 --，真实空闲显示 0。不安装驱动或第三方监控软件。
- 网速取活动网卡累计收发字节的采样差值，排除环回及 Tunnel 类型。首条采样、活动网卡变动、计数器回退或时间间隔无效时显示 `--`，有可比采样且没有流量时显示零。虚拟网卡可能导致重复计入。开机流量估计独立计算。
- 磁盘：所有物理磁盘的读写速率。
- 进程 CPU：Windows 进程计数器使用率除以逻辑处理器数量后，同名合并；100% 表示整机算力。各类计数器采样窗口不同，进程排行之和不保证与整机 CPU 同步相等。
- 进程内存：私有工作集，同名合并；不会重复累计共享页。不是提交内存或进程虚拟地址空间。
- 进程 I/O：读和写速率之和，包含文件、网络、设备等 I/O，不等同于物理磁盘吞吐量。
- 同名分组不等同于按进程树识别软件，名称相同的程序会合并。只显示名称和统计值，不采集命令行、文件路径、窗口标题。
- 每次完成采集后约 2 秒请求下一次；后台计数器调用本身也会耗时。无连接时清除数值和排行。

## 动效

正面半身羊驼采用 420 × 560 的字符轮廓，脸颊、耳朵和胸部内部留白。CPU 低于 25% 为 GRAZING，25–79% 为 WATCHFUL，80% 及以上为 BUSY。日常动效不表示电脑发生故障，实际状态以读数、连接提示和汇报为准。

| 场景 | 字符动效 |
| --- | --- |
| 首次加载 | 从耳尖到胸口完整归位（2.55 秒）。恢复的旧汇报不会触发发言动效。 |
| 日常 | 随机间隔 12–16 秒，依次交替播放故障切片（1.85 秒）和字节归位（2.55 秒）。相邻两次切片方向相反。 |
| 新汇报、格言或闲聊 | 字符从左向右归位（1.8 秒），羊驼看向中栏。主动点击 `Say something.` 同样生效。 |
| 采集器重连 | 在本次页面已连通、掉线、恢复后，先加强切片（1.08 秒），再归位（2.45 秒）。首次连接和单纯的暂停恢复不会触发重连。 |

发言和重连会重新计算日常等待时间，保留下一种日常动效。采集器离线时仍显示闭眼状态。画面暂停时动效计时也暂停，恢复后继续。Canvas 上限为 15 FPS，遵循 Wallpaper Engine 帧率设置。静态轮廓与口鼻缓存，眼睛和位移中的字符单独绘制。

### 界面字符

- **主机名**首次从采集器取得或名称改变时，从二进制字符逐字还原，约 1.1 秒。在线期间每隔 60–90 秒再播放一次。占位文字不参与解码。
- **状态词**在 GRAZING、WATCHFUL、BUSY 和 DORMANT 之间变化时出现约 0.78 秒的双色切片，状态和解释短句立即更新。
- **进程名**进入 CPU、内存或 I/O 的前四名时，横向重组约 0.94 秒。每组单独比较名称，忽略大小写、顺序和实例数的变化。首次采样、暂停恢复或数据中断后的第一份有效列表只建立基线。保留完整名称的悬停提示，长名称仅前 64 个字符参与动效。

以上三种动效沿用 15 FPS 上限。关闭羊驼动画、系统偏好减少动态效果或宿主设置低于 4 FPS 时直接显示原文。

### 背景

低亮度的 `0` 和 `1` 字节雨分成远近两层，以不同速度连续下落。固定遮罩为羊驼和文字留白。每 3 秒更新一次半分辨率的雨列和遮罩，帧间只移动雨列。Wallpaper Engine 属性可分别关闭羊驼动画（Alpaca animation）和背景纹理（Background character texture），关闭背景会释放背景画布缓冲。

## 本地接口

只绑定 127.0.0.1:8765；提供只读 /metrics 和固定的网页资源，不提供命令执行和任意文件读取。允许本地预览来源以及网页壁纸使用的文件 / opaque origin，拒绝带其他网页 Origin 的请求。其他本机应用及部分 opaque-origin 页面仍可能读取接口，接口不是身份认证边界。无外部字体和云端数据上传。

PowerShell 的 ExecutionPolicy Bypass 只作用于当前脚本进程，不修改系统执行策略。

## 修改入口

- wallpaper/index.html：信息结构
- wallpaper/style.css：布局和样式
- wallpaper/app.js 负责模块接入、缩放、宿主属性及暂停恢复
- wallpaper/telemetry.js 负责采样请求、超时、取消和重试
- wallpaper/dashboard.js 负责数值、趋势、负载档位、排行和界面字符动效
- wallpaper/renderer.js 负责羊驼与背景绘制、帧率和缓存
- wallpaper/report-view.js 负责汇报展示、对齐、淡出和手动发言按钮
- wallpaper/reports.js 和 wallpaper/memory.js 分别负责汇报决策和本机记忆
- wallpaper/music.js 负责可选的音乐控件
- collector.ps1：Windows 采样与本机 HTTP 服务
- telemetry-gpu.ps1 / gpu-adapters.cs：跨厂商 GPU 采集与硬件映射

## 开发与检查

```powershell
foreach ($file in 'reports','memory','music','telemetry','dashboard','renderer','report-view','app') {
    node --check "wallpaper/$file.js"
}
node test-reports.cjs
node test-memory.cjs
node test-app-memory.cjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\test-campus-events.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\test-gpu.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\test-network.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\test-collector-launch.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\test-music-player.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\test-music-bridge.ps1
python tools/package_release.py --check
```

`--check` 只检查发布文件和网页资源加载顺序，不生成 ZIP。新增网页脚本时请同步更新 `wallpaper/index.html`、`collector.ps1` 的固定资源表及 `tools/package_release.py` 的 `WEB_ASSETS`。Node 集成回归按 HTML 实际顺序加载脚本，普通浏览器和 Wallpaper Engine 仍需分别实测。

GPU 检查覆盖引擎聚合、显卡隔离、未知与真实零值，以及 NVIDIA / Windows 回退。通用 GPU 路径还取决于各设备驱动提供的计数器。`tools/package_release.py` 使用显式文件清单构建发布包，避免将本机状态和备份混入；只在需要发布时指定新版本号运行。
