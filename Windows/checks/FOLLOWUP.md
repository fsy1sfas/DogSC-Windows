# DogSC Windows · 从 0.4.3 Beta 1 到 Beta 4

0.4.3 Beta 1 通过 186 项。本表核对剩余 40 项，新增通过 24 项，16 项保留验收条件。全表通过 210 / 226。

录制使用独立 WinRT 合成画面，经 Windows Graphics Capture 帧池、显卡转换和编码器输出。模拟端点、遮挡、按键、设备变化和助手回复单列，不能代替真实设备或第三方服务。通过数只统计清单条目。

[完整验收](../CHECKLIST.md) · [上版提交](https://github.com/fsy1sfas/DogSC-Windows/commit/837bc6aae5747cd8b5a4e82a8d71c8fcd8ec5429) · [机器记录](evidence/latest.json) · [上游版本](https://github.com/laogou717/dogsc/tree/f57b46968b81fbf4bed287fe6e5ee68eb65639bc)

## 仍需实机或授权（16）

| 编号 | 核对内容 | 状态 | 验证结果或仍缺的条件 |
|---|---|---|---|
| [REC-02](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 将带图案窗口盖在目标窗口上，再录制目标 | 部分 | WGC 选择被蓝色父级覆盖的子画面，动态画面清晰且无蓝色遮挡。仍需实测普通桌面窗口。 有离屏或模拟记录，保留实机验收。 |
| [REC-04](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 在测试屏四角放标尺，整屏录制 | 部分 | 已核对合成画面四角及录制条、极简条、提词器排除捕获标志，无真实桌面采集。 有离屏或模拟记录，保留实机验收。 |
| [REC-06](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 双屏负坐标、125% 与 150% 混合缩放，选副屏 | 待设备 | 负坐标和 125% / 150% 输入的 6 组裁切与指针几何已核对。需要真实双屏。 有离屏或模拟记录，保留实机验收。 |
| [REC-08](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 拖动、缩放、最小化目标窗口后恢复 | 部分 | 私有 WGC 源经历 960×540、720×480、960×540，暂停画面再恢复，完整解码。真实最小化仍待复核。 有离屏或模拟记录，保留实机验收。 |
| [REC-16](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 切换隐藏桌面文件、任务栏再退出 | 部分 | 已验证四边任务栏工作区裁切与复位。桌面遮挡层仅在录制中存在，不改用户 Explorer 设置。 有离屏或模拟记录，保留实机验收。 |
| [REC-19](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 实点区域内两个按钮后按录制条停止 | 部分 | 指针脚本经原生事件路径记录两次点击，排除长按重复和停止按键。未注入桌面鼠标，需真实点击。 有离屏或模拟记录，保留实机验收。 |
| [AV-01](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 只开系统音，对测试声播放静音、发声、静音 | 待设备 | 通过生产读包与 WAV 写入路径，合成静音、信号、静音各 1 秒。没有采集真实扬声器。 有离屏或模拟记录，保留实机验收。 |
| [AV-02](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 只开麦克风，录三次拍手并暂停一次 | 待设备 | 生成 3 次同步脉冲，750 ms 暂停时段被排除。未启用实物麦克风。 有离屏或模拟记录，保留实机验收。 |
| [AV-03](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 双轨录制 30 分钟，首尾各打同步点 | 待设备 | 30 分钟合成双轨，以 ±150 ppm 模拟设备漂移，独立读取 WAV 的首中尾脉冲，实测数值见机器记录。 有离屏或模拟记录，保留实机验收。 |
| [AV-04](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 拒绝设备访问，拔掉选中输入后停止 | 待设备 | 向生产读包器输入拒绝访问及设备失效状态，验证停止、保留此前音频与静音。真实拔插待测。 有离屏或模拟记录，保留实机验收。 |
| [AV-05](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 切换默认与指定的输入、输出设备 | 待设备 | 检查本机输入和输出设备 ID、类型、默认和指定端点。模拟重新排序及断开设备，不自动改选。未实录。 有离屏或模拟记录，保留实机验收。 |
| [AV-14](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 仅录指定应用声音，其他程序同时发声 | 部分 | 本机 Windows 10 19045 不支持进程回环。测试不支持时拒绝录制，切换来源不扩大录音范围。 有离屏或模拟记录，保留实机验收。 |
| [SUB-05](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L38) | 用已登录的 Codex 生成双语字幕建议 | 待授权 | 离线验证 Codex 请求和双语字幕返回，确认、放弃、撤销、错误响应。未调用真实付费 CLI。 有离屏或模拟记录，保留实机验收。 |
| [SUB-06](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L38) | 用 Claude Code 校对两条字幕 | 待授权 | 离线验证 Claude Code 请求、双句校对、时间码、撤销和异常处理。未调用真实服务。 有离屏或模拟记录，保留实机验收。 |
| [SUB-07](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L38) | 接入 Antigravity CLI 并选择模型 | 部分 | 验证 Antigravity 模型参数和流式返回、应用与撤销。未调用真实服务。 有离屏或模拟记录，保留实机验收。 |
| [OUT-10](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L58) | Windows 11 与其他 GPU 解压运行 | 待设备 | 当前 Windows 10 19045 x64，未取得独立 Windows 11 和其他 GPU 设备。 |

## 本轮新增通过（24）

| 编号 | 核对内容 | 状态 | 验证结果或仍缺的条件 |
|---|---|---|---|
| [REC-03](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 固定测试窗口录制、暂停、继续、停止 | 通过 | WinRT 合成面走 WGC，暂停 780 ms，录制时长偏差 5 ms，逐帧无暂停蓝色图案 |
| [REC-05](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 框选标尺中部偶数区域并导出 | 通过 | WGC 私有画面 GPU 裁切 640×180 绿色选区，解码逐像素核对，没有外部品红色或橙色 |
| [REC-09](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 关闭目标进程或拒绝采集权限 | 通过 | 关闭或无效窗口句柄由原生程序拒绝，界面提示来源失效，随后从同一界面重开 WGC 录制成功 |
| [REC-10](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 启用 H.264 录制并解码 | 通过 | WGC 采集独立动态合成面，原生 H.264 录制 74 帧，完整解码且四角无黑边 |
| [REC-11](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 选择 HEVC 录制并解码 | 通过 | 原生 HEVC 动态测试图全部解码通过 |
| [REC-12](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 选择 ProRes 录制 | 通过 | NV12 采集分送 ProRes 422 MOV 和 H.264 编辑副本，59 帧，逐帧解码，源保留 8 位 4:2:0 限制 |
| [REC-13](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | HEVC 单窗口开启节省空间，对照关闭时结果 | 通过 | 相同 960×540 30 fps 动态合成源，HEVC 正常 / 紧凑 3134115 / 2402009 bps |
| [REC-14](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 同一运动图分别以 30 和 60 FPS 录制 | 通过 | 30 / 60 fps 两次完整解码，帧数与时间轴一致，检测到 36 / 46 个移动位置 |
| [REC-21](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 录制中 Ctrl Alt M 打标记并重开工程 | 通过 | 重开工程，M 标记位于 0.779 s，当时播放头 0.780 s，暂停 720 ms 被排除 |
| [REC-22](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 关闭系统音、麦克风、相机录制 | 通过 | 录制中设备均关闭，目录仅含屏幕与事件记录，FFprobe 仅识别视频流 |
| [REC-24](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | 同时编辑旧工程和录新窗口 | 通过 | 现有工程分割、保存的同时，独立 WGC 进程持续录制 49 帧，两个工程目录隔离，录制完整解码 |
| [VIS-13](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | 选图片、网格、壁纸、视频和动态流光背景 | 通过 | 从 Windows 壁纸选择器导入合成 PNG，切换网格、动态流光、视频，抽查导出两次循环的四帧红蓝角标，换回静态图无旧帧 |
| [VIS-14](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | 切换窗口、浏览器、手机、平板样机 | 通过 | 与上游 Swift 对照 108 种样机场景、横竖尺寸和圆角 / 核对横竖屏手机传感器和边框像素，窗口、浏览器、手机、平板画面有差别 |
| [UI-03](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L62) | 切换中英文、重启后检查长标签 | 通过 | 中英文分别重载，9 个界面各查未译菜单与横向溢出，检查设置长路径和 1024 像素编辑台 |
| [UI-08](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/docs/design-system.md) | 启用减少动画，用键盘导航和读屏检查 | 通过 | Chromium 可访问性树检查按钮、滑块、选择器、编辑框的名称和焦点，键盘可选片段和调侧栏，减弱动画后无界面过渡。未播放语音。 |
| [PUB-03](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/docs/design-system.md) | 对照交付清单与视频脚本、标题和链接 | 通过 | 早期视频为非官方 Windows 测试，核对稿件、首版时长、署名与下载入口 |
| [KEY-37](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L50) | 聚焦编辑器，操作 拖动中按 Alt+ / Ctrl+ | 通过 | 拖动距标记 4 像素，按住 Ctrl / Alt 临时关闭吸附并恢复 |
| [KEY-40](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L86) | 聚焦编辑器，操作 Tab / Shift+Tab | 通过 | 三个内部测试窗口条目，Tab 两次，Shift+Tab 返回，回车提交第二项 |
| [KEY-46](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L92) | 聚焦编辑器，操作 ⌃Alt+M | 通过 | 隐藏录制条投递 Ctrl+Alt+M，经真实控制管道写入一个标记；暂停中不写入 |
| [KEY-56](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L57) | 聚焦编辑器，操作 前进 1 帧 | 通过 | ArrowRight 前进 1 帧 |
| [KEY-57](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L57) | 聚焦编辑器，操作 前进 5 帧 | 通过 | Shift+ArrowRight 前进 5 帧 |
| [KEY-58](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L63) | 聚焦编辑器，操作 在所选片段后制作副本 | 通过 | Ctrl+D 在当前主片段后插入独立副本，保留素材起点和时长 |
| [KEY-59](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L63) | 聚焦编辑器，操作 剪切所选片段 | 通过 | Ctrl+X 剪切主轨，保留剪贴内容，撤销恢复 |
| [KEY-60](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L63) | 聚焦编辑器，操作 在指针或播放头位置粘贴片段 | 通过 | Ctrl+V 分别在悬停和播放头位置粘贴，源时钟与时长不变 |
