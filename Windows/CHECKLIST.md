# DogSC Windows 桌面版逐项验收

对照神烦老狗 DogSC v0.4.3 (28) · f57b469　｜　226 项　｜　P0 未通过 9 项

**失败 0 · 待测 0 · 部分 7 · 缺失 0 · 待设备 7 · 待授权 2 · 通过 210**

测试时间 2026-12-29 03:13:57 UTC · Windows_NT 10.0.19045 x64 · Node v24.17.0 · 单元测试 78/78 · 后台静默回归，WGC 私有合成画面、隐藏交互、音频包模拟、原版 Swift 与解压包；SIM 记录不折算为真机通过

本表只评估 Windows 桌面版。原 REC-18 外接 iPhone / iPad 直连已移出范围，未计作通过。Mac 工程验证采用同源 Swift 模型与合成媒体，真机差异另记。「通过」仅表示这一行的条件与断言通过。项目拆分的粒度不同，各行可能覆盖同一操作，不把行数折算为移植完成率。未测项不推断为正常。

[缺陷记录与复测步骤](checks/README.md) · [本轮机器结果](checks/evidence/latest.json) · [原版使用说明](../Resources/Agent/DogSC-Guide.md)

P0 优先排查录制丢失、隐私、工程损坏、音画和导出错误。P1 逐项核对操作与体验。两级都在移植范围内。发布检查单独执行。

| 模块 | 总项 | 失败 | 待测 | 部分 | 缺失 | 待设备 | 待授权 | 通过 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 剪辑与遮挡 | 18 | 0 | 0 | 0 | 0 | 0 | 0 | 18 |
| 工程与文件保护 | 13 | 0 | 0 | 0 | 0 | 0 | 0 | 13 |
| 录屏 | 23 | 0 | 0 | 5 | 0 | 1 | 0 | 17 |
| 音频与摄像头 | 14 | 0 | 0 | 1 | 0 | 5 | 0 | 8 |
| 画面、运镜与素材 | 23 | 0 | 0 | 0 | 0 | 0 | 0 | 23 |
| 字幕、智能剪辑 | 11 | 0 | 0 | 1 | 0 | 0 | 2 | 8 |
| 导出与兼容性 | 11 | 0 | 0 | 0 | 0 | 1 | 0 | 10 |
| 设置、界面及发布 | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 12 |
| 新版 Windows 专项 | 2 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |
| 快捷键与手势 | 60 | 0 | 0 | 0 | 0 | 0 | 0 | 60 |
| MCP 工具 | 39 | 0 | 0 | 0 | 0 | 0 | 0 | 39 |

## 剪辑与遮挡

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [EDIT-01](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L21) | P0 | 通过 | 10 秒素材设 4–6 秒字幕和柔化、1 秒和 5 秒标记，右栏入点改 2 秒 | 总长 8 秒，字幕与柔化均为 2–4 秒，仅保留第 3 秒标记 | EDIT-01 removing the head moves all annotation clocks / 原版 ProjectTimelineEditing 实测 / Chromium 面板输入，字幕和遮挡 2–4 s，仅剩第 3 s 标记 |
| [EDIT-02](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L21) | P0 | 通过 | 相同素材右栏出点改为 7 秒 | 4–6 秒字幕和遮挡均不动，7 秒之后的标记消失 | EDIT-02 removing the tail retains earlier annotation clocks |
| [EDIT-03](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L21) | P0 | 通过 | 设置 2 倍速后，裁去源开头 2 秒再恢复 | 时间线缩短 1 秒，恢复时已删内容不凭空出现，后续素材位置正确 | EDIT-03 edits on a 2x segment use source seconds and move subsequent clips |
| [EDIT-04](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L35) | P0 | 通过 | 拖入点穿过遮挡区间起点，保留 1 秒遮挡 | 输出首帧到第 1 秒之前持续遮挡，之后恢复 | EDIT-04 partly removed masks start on the first retained frame |
| [EDIT-05](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L35) | P0 | 通过 | 剪裁带隐私遮挡的测试图，解码导出前、中、后三处及边界帧 | 遮挡只出现在规定帧，目标区域内的测试图案无法直接辨读 | {"frames":240,"first":60,"last":119,"count":60,"boundaryContrast":[108.61,0.28,0.27,108.58]} |
| [EDIT-06](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L21) | P0 | 通过 | 连续删除中间一段，再检查首尾标记、字幕和源时间 | 删除范围内的标记消失，后一段前移正确时长 | ripple delete maps marker, subtitle and source clocks |
| [EDIT-07](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L21) | P0 | 通过 | 裁切、变速、冻结后的遮挡轨逐帧对照源图 | 隐私区域和对应源内容同步，边界无单帧泄漏 | 裁去头 2 秒，2 倍速，遮挡起点定格 1 秒，中央裁切，150 帧中仅 30–89 帧遮挡 |
| [EDIT-08](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L21) | P1 | 通过 | 分割后分别设 1、2、100 倍速，保存重开 | 输出时长按源时长除以倍率，源帧顺序正确 | native 1x, 2x and 100x round-trip vs Windows source clocks |
| [EDIT-09](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L21) | P1 | 通过 | 在 3 秒插入 2 秒定格再删除 | 冻结区间取同一源帧，删除后恢复原时长 | freeze and speed preserve source frames |
| [EDIT-10](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L21) | P1 | 通过 | 在 0、最末帧、已有切点执行分割 | 不产生空片段，不污染撤销栈 | 开头、最后、已有切点不产生零时长段或额外历史 |
| [EDIT-11](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L21) | P1 | 通过 | 导入两次录屏后交换顺序并试听 | 按新顺序播放，各自保留音频、指针及标记 | source order, audio association, click tracks and markers survive a two-source move |
| [EDIT-12](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L21) | P1 | 通过 | 把左栏素材拖到主轨中间 | 该处插入素材，后续时间整体后移 | 5 秒素材拖入另一条主轨中段，拆为三段共 10 秒 |
| [EDIT-13](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L21) | P1 | 通过 | 反复开关缩略图和波形并缩放时间线 | 仍可识别主轨，音频峰值位置和切点一致 | 带音频素材的缩略图与波形分别切换，轨道仍可见 |
| [EDIT-14](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L21) | P1 | 通过 | 切换磁吸，拖动片段端点靠近切缝和效果边缘 | 开启时吸附临近目标，关闭时跟随指针 | snapping respects disabled mode, chooses nearest edge and uses six screen pixels |
| [EDIT-15](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L21) | P1 | 通过 | 切换剪切点显示开关 | 只影响切点显示，不改变输出 | 切点切换不改总时长 |
| [EDIT-16](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L69) | P1 | 通过 | 连续拖动一个滑杆后撤销、重做 | 一次操作只产生一条历史记录 | 同一滑杆 12 次连续输入只需撤销一次，重做恢复 |
| [EDIT-17](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L35) | P1 | 通过 | 改变聚光范围与强度，导出并比较四角 | 聚光外变暗，内部清楚，可拖边界 | 聚光前中后解码，四角压暗而中心保持明亮，时间窗外恢复 |
| [EDIT-18](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L21) | P0 | 通过 | 删掉已分离声音或画中画中间的一段 | 保留的两侧播放正确源时间，不能播放已删内容 | 前后两段音频 440 / 1318 Hz，60 帧画中画只含红、蓝，已删绿色和 880 Hz 未重播 |

## 工程与文件保护

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [FILE-01](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Persistence/ProjectStore.swift) | P0 | 通过 | 连续提交两次保存后重新打开 | 磁盘保留最后一次修改，两个写入不互相覆盖 | slow earlier write must not overwrite latest save |
| [FILE-02](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Persistence/ProjectStore.swift) | P0 | 通过 | 模拟写入中断或改名失败 | 旧工程字节不变，错误可见，无未关闭的句柄 | interrupted save preserves last valid bytes |
| [FILE-03](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Export/ExportFileTransaction.swift) | P0 | 通过 | 选择工程的 Windows.json 或原始素材作为导出目标 | 明确拒绝，两个源文件的摘要不变 | refuse project, original and hard-link aliases |
| [FILE-04](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Export/ExportFileTransaction.swift) | P0 | 通过 | 已有同名成片时取消输出 | 旧文件原样保留，临时文件清理 | cancelled output leaves the previous destination untouched |
| [FILE-05](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Persistence/ProjectOpening.swift) | P0 | 通过 | 在工程中引用丢失素材、目录外文件或链接 | 安全拒绝，不改源包，能继续打开正常工程 | reject missing or external media, then reopen known-good state |
| [FILE-06](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Persistence/RecordingRecoveryJournal.swift) | P0 | 通过 | 录制中模拟意外关闭，重新启动 | 识别可恢复记录，提示恢复已有内容 | truncated final fragmented MP4, recovery keeps complete video and marker without changing source |
| [FILE-07](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Persistence/ProjectStore.swift) | P0 | 通过 | 主工程 JSON 损坏后恢复上一版 | 保留损坏副本和上次有效数据 | damage recovery preserves corrupted bytes and reads previous version |
| [FILE-08](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Persistence/ProjectOpening.swift) | P0 | 通过 | 先打开未来版本再打开合法工程 | 拒绝未来版本，不丢旧数据，不串项目 | do not recover or overwrite a future format |
| [FILE-09](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Persistence/ProjectStore.swift) | P1 | 通过 | 同源 Swift 校验器往返切点、字幕、标记、点击、缩放 | 字段与原值一致，版本 999 拒绝且不覆盖原包 | schema 28 Swift validation and round trip of cuts, subtitle, marker, pointer and zoom |
| [FILE-10](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Persistence/ProjectOpening.swift) | P1 | 通过 | 用原版 Swift 创建双路 MOV 和 AAC 工程，Windows 转入再导出 | 原版解码校验通过，两份素材、字幕、标记和指针保留 | Mac v28 synthetic MOV + AAC + pointer JSONL + two sources pass the original Swift decoder |
| [FILE-11](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Persistence/ProjectOpening.swift) | P1 | 通过 | 移动媒体后重新连接并保存 | 能选择同源文件，轨道与定位保持 | locate a moved project asset, verify its copy and preserve the edit |
| [FILE-12](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Persistence/ProjectStore.swift) | P0 | 通过 | 独立解压包保存两段主轨及一个标记后重开 | 片段数、标记位置、总长与保存时相同 | 隐藏窗口打开独立包，合成工程分割、点标记、范围和字幕，重开仍为两段并保留标记 |
| [FILE-13](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Persistence/ProjectStore.swift) | P1 | 通过 | 分别用中文和空格路径保存工程并导出 | 路径、打开和编码正常 | 中文和空格路径保存工程及导出，文件非空 |

## 录屏

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [REC-01](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 启动紧凑录制条，点按和滚轮切换来源 | 来源、图标、设备状态一致 | 隐藏窗口检查点按、滚轮切回屏幕，录音和摄像头默认关闭 |
| [REC-02](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P0 | 部分 | 将带图案窗口盖在目标窗口上，再录制目标 | 视频包含目标动态画面，不含遮挡窗口像素 | WGC 选择被蓝色父级覆盖的子画面，动态画面清晰且无蓝色遮挡。仍需实测普通桌面窗口。 有离屏或模拟记录，保留实机验收。 |
| [REC-03](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P0 | 通过 | 固定测试窗口录制、暂停、继续、停止 | 成片只含录制时间，暂停期间的图案不出现 | WinRT 合成面走 WGC，暂停 780 ms，录制时长偏差 12 ms，逐帧无暂停蓝色图案 |
| [REC-04](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P0 | 部分 | 在测试屏四角放标尺，整屏录制 | 四角完整、录制条与备忘录不入镜 | 已核对合成画面四角及录制条、极简条、提词器排除捕获标志，无真实桌面采集。 有离屏或模拟记录，保留实机验收。 |
| [REC-05](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P0 | 通过 | 框选标尺中部偶数区域并导出 | 尺寸准确，不捕获边界外内容 | WGC 私有画面 GPU 裁切 640×180 绿色选区，解码逐像素核对，没有外部品红色或橙色 |
| [REC-06](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P0 | 待设备 | 双屏负坐标、125% 与 150% 混合缩放，选副屏 | 录制、指针与点击都在同一区域 | 负坐标和 125% / 150% 输入的 6 组裁切与指针几何已核对。需要真实双屏。 有离屏或模拟记录，保留实机验收。 |
| [REC-07](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P0 | 通过 | 开 3 秒倒计时，最后 1 秒取消 | 不创建视频，不遗留采集实例和设备占用 | 合成测试项目最后 1 秒取消，录制状态复位且目录没有多余文件 |
| [REC-08](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P0 | 部分 | 拖动、缩放、最小化目标窗口后恢复 | 录制可继续或有清楚提示，已有内容可用 | 私有 WGC 源经历 960×540、720×480、960×540，暂停画面再恢复，完整解码。真实最小化仍待复核。 有离屏或模拟记录，保留实机验收。 |
| [REC-09](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P0 | 通过 | 关闭目标进程或拒绝采集权限 | 及时结束并显示原因，录制条可再次使用 | 关闭或无效窗口句柄由原生程序拒绝，界面提示来源失效，随后从同一界面重开 WGC 录制成功 |
| [REC-10](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 启用 H.264 录制并解码 | 输出确为 H.264，画面无黑边 | WGC 采集独立动态合成面，原生 H.264 录制 74 帧，完整解码且四角无黑边 |
| [REC-11](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 选择 HEVC 录制并解码 | 输出确为 HEVC，不支持时提示 | 原生 HEVC 动态测试图全部解码通过 |
| [REC-12](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 选择 ProRes 录制 | 可得到原版对应的高质量素材 | NV12 采集分送 ProRes 422 MOV 和 H.264 编辑副本，58 帧，逐帧解码，源保留 8 位 4:2:0 限制 |
| [REC-13](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | HEVC 单窗口开启节省空间，对照关闭时结果 | 分辨率和帧率不变，码率按策略下降 | 相同 960×540 30 fps 动态合成源，HEVC 正常 / 紧凑 3158801 / 2405126 bps |
| [REC-14](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 同一运动图分别以 30 和 60 FPS 录制 | 解码帧率、实际运动帧与时间戳正确 | 30 / 60 fps 两次完整解码，帧数与时间轴一致，检测到 31 / 46 个移动位置 |
| [REC-15](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 调整画质、分辨率和帧率 | 每分钟预计空间随配置改变 | 录制配置 30、60 帧与高画质对应三种空间估值。窗口使用 1080p 参考尺寸 |
| [REC-16](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 部分 | 切换隐藏桌面文件、任务栏再退出 | 仅录制期间生效，退出恢复原状态 | 已验证四边任务栏工作区裁切与复位。桌面遮挡层仅在录制中存在，不改用户 Explorer 设置。 有离屏或模拟记录，保留实机验收。 |
| [REC-17](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 录制完成后按 Esc、回车和删除再撤销 | 结果卡保存、进入编辑、5 秒内撤销删除 | 完成卡 Esc 保留后能重开，回车和 5 秒内撤销删除见独立包测试 |
| [REC-19](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P0 | 部分 | 实点区域内两个按钮后按录制条停止 | 只记录两个按钮，最后一次有效点击未被删 | 指针脚本经原生事件路径记录两次点击，排除长按重复和停止按键。未注入桌面鼠标，需真实点击。 有离屏或模拟记录，保留实机验收。 |
| [REC-20](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 开悬浮备忘录并滚动、改字号、重开 | 文稿保留，录制中不入镜 | 提词器滚动、调大字号、关闭和重开文稿，合成视频的左右色块不受影响 |
| [REC-21](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 录制中 Ctrl Alt M 打标记并重开工程 | 标记位于当时录制时间，不包含暂停时长 | 重开工程，M 标记位于 0.763 s，当时播放头 0.728 s，暂停 720 ms 被排除 |
| [REC-22](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P0 | 通过 | 关闭系统音、麦克风、相机录制 | 无对应音轨、文件及设备占用 | 录制中设备均关闭，目录仅含屏幕与事件记录，FFprobe 仅识别视频流 |
| [REC-23](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 选择自定义保存位置及命名规则后重启 | 新录制按设置存放，重名不覆盖 | 重启后两工程保留命名前缀与目录，名称不冲突 |
| [REC-24](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 同时编辑旧工程和录新窗口 | 录制不被阻塞，两个工程内容独立 | 现有工程分割、保存的同时，独立 WGC 进程持续录制 48 帧，两个工程目录隔离，录制完整解码 |

## 音频与摄像头

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [AV-01](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P0 | 待设备 | 只开系统音，对测试声播放静音、发声、静音 | 声段位置正确，无麦克风声 | 通过生产读包与 WAV 写入路径，合成静音、信号、静音各 1 秒。没有采集真实扬声器。 有离屏或模拟记录，保留实机验收。 |
| [AV-02](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P0 | 待设备 | 只开麦克风，录三次拍手并暂停一次 | 三次波形与动作同步，不含系统声 | 生成 3 次同步脉冲，750 ms 暂停时段被排除。未启用实物麦克风。 有离屏或模拟记录，保留实机验收。 |
| [AV-03](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P0 | 待设备 | 双轨录制 30 分钟，首尾各打同步点 | 分别静音可分辨声源，报告首尾漂移 | 30 分钟合成双轨，以 ±150 ppm 模拟设备漂移，独立读取 WAV 的首中尾脉冲，实测数值见机器记录。 有离屏或模拟记录，保留实机验收。 |
| [AV-04](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P0 | 待设备 | 拒绝设备访问，拔掉选中输入后停止 | 不偷换设备，明确报错，保留可恢复内容 | 向生产读包器输入拒绝访问及设备失效状态，验证停止、保留此前音频与静音。真实拔插待测。 有离屏或模拟记录，保留实机验收。 |
| [AV-05](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 待设备 | 切换默认与指定的输入、输出设备 | 列表随设备变化，实际声源对应所选项 | 检查本机输入和输出设备 ID、类型、默认和指定端点。模拟重新排序及断开设备，不自动改选。未实录。 有离屏或模拟记录，保留实机验收。 |
| [AV-06](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 单录相机并使用提词器 | 相机有画面，提示文字不入镜，音画同步 | 虚拟相机红蓝试卡与 660 Hz 合成声，Esc 保留工程，重开导出有画面和声音，真实设备另测 |
| [AV-07](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 屏幕和相机同录后切换圆形、方形、横竖取景 | 遮罩、尺寸和位置与导出一致 | 合成相机试卡，经缩放、镜像和形状设置后与导出一致，未接实体摄像头 |
| [AV-08](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 切换镜像、描边、磨皮和美白 | 对应开关独立生效且保留细节 | 合成相机对照镜像、边框、提亮、全画面柔肤，四种画面有差别。未测真人面部 |
| [AV-09](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 在相机轨设两个音画同步锚点并裁剪 | 开头和结尾保持同步 | source sync endpoints and interpolation after a recording trim |
| [AV-10](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 分别调麦克风和系统声音量并静音 | 预览和导出中各声道增益符合设置 | 480 和 780 Hz 两条合成音轨逐一静音，预览增益和 AAC 解码频段通过 |
| [AV-11](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 旁白进入和停止时测背景音乐振幅 | 压低和恢复平滑，预览与导出一致 | 旁白期间背景音振幅降至 32%，结束后恢复 100%，预览跟随同一包络 |
| [AV-12](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 同轨导入高低响度两段并启用均衡 | 前后响度按设定目标接近，没有削波 | 5 倍强弱差的测试音经均衡后 RMS 比值 1.000，峰值 0.671 |
| [AV-13](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L52) | P1 | 通过 | 分离叠加视频声音、移动、重连、撤销 | 时长、速率和源偏移可逆 | detach a timed voice, move it, relink and restore its old state |
| [AV-14](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L11) | P1 | 部分 | 仅录指定应用声音，其他程序同时发声 | 不混入其它程序音频 | 本机 Windows 10 19045 不支持进程回环。测试不支持时拒绝录制，切换来源不扩大录音范围。 有离屏或模拟记录，保留实机验收。 |

## 画面、运镜与素材

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [VIS-01](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L27) | P1 | 通过 | 两次邻近点击及远端点击，末尾返回全景 | 自动聚焦可连贯跟随，末次点击有效 | 原版 Swift 计算相邻点击合组、远端新镜头，核对平移方向、倍率和末帧 |
| [VIS-02](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L27) | P1 | 通过 | 在缩放轨选中自动片段，修改或删除单个 | 其余自动片段保持不变 | 两组自动镜头中的第一组改为 2.25 倍后删除，第二组起点不变 |
| [VIS-03](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L27) | P1 | 通过 | 手动设置画面四角焦点及 1.6 倍缩放 | 预览与导出聚焦一致，不露出画框外区域 | 1.6 倍四角焦点取样对照实际输出与预览 |
| [VIS-04](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L27) | P1 | 通过 | 选择叠加视频作为缩放对象 | 只放大叠加视频，主轨保持原样 | 叠加层中心色块放大三倍，主轨无镜头且对照像素不变 |
| [VIS-05](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L27) | P1 | 通过 | 设置 3D 旋转与透视，叠加缓慢推进 | 入场、停留、出场连续且导出一致 | 同一时间轴 3D 旋转、透视与推进，入场中间出场抽样匹配预览 |
| [VIS-06](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L27) | P1 | 通过 | 在两个源的切点前后跟踪指针 | 不提前看到后一个源的指针，不跨源错误跟随 | a source with later pointer data never briefly renders the previous cursor |
| [VIS-07](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 切换光标样式、大小、颜色、静止隐藏 | 无双指针，普通移动和隐藏后恢复正常 | 静止后隐藏，箭头、隐藏和圆点三种画面像素有差异 |
| [VIS-08](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 分别导出涟漪、微闪、光晕、双环和关闭 | 点击位置与真实点击重合，关闭后无特效 | 同一次点击取样，四种点击效果及关闭生成五个不同的画面 |
| [VIS-09](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 切换固定画布比例和分辨率 | 尺寸为偶数，横屏 1920×1080，竖屏 2160×3840 | aspect ratios remain even |
| [VIS-10](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 输入 5 比 4 自定比例后保存重开 | 预览与导出均保持 5 比 4 | 5:4 工程序列化后复用预览与输出，解码得到 400×320 |
| [VIS-11](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 裁掉左右边缘后缩放并拖动遮挡 | 坐标跟随真实素材，导出无越界或拉伸 | 3D forward/inverse corners after cropping and zooming |
| [VIS-12](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 调整边距、圆角、阴影、描边 | 画布上四项独立可调，导出一致 | 圆角、阴影、边距、描边同源渲染，实际输出抽样核对 |
| [VIS-13](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 选图片、网格、壁纸、视频和动态流光背景 | 支持相应参数和循环播放 | 从 Windows 壁纸选择器导入合成 PNG，切换网格、动态流光、视频，抽查导出两次循环的四帧红蓝角标，换回静态图无旧帧 |
| [VIS-14](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 切换窗口、浏览器、手机、平板样机 | 横竖向取景及边框与原版对照 | 与上游 Swift 对照 108 种样机场景、横竖尺寸和圆角 / 核对横竖屏手机传感器和边框像素，窗口、浏览器、手机、平板画面有差别 |
| [VIS-15](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 保存个人场景预设后跨工程套用 | 样式复用，不覆盖新素材 | 新工程载入预设后恢复 5:4 及 18% 边距，源视频独立 |
| [VIS-16](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 开场动画中调整顺序、延迟与持续时间 | 各元素按配置独立出现 | 开场 1 秒，错开 0.6 秒，调换顺序后中间帧不同且结束构图相同 |
| [VIS-17](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L52) | P1 | 通过 | 加入贴图、旋转、淡入淡出、裁剪片段 | 预览与导出的首尾位置、透明度一致 | 旋转贴图、淡入淡出及结束后恢复，对照预览与导出 |
| [VIS-18](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L52) | P1 | 通过 | 调整画中画蒙版、叠放顺序和倍速 | 圆形与圆角可选，可置于相机上方或下方 | 独立变速画中画、圆形蒙版、摄像层之前与之后的图像对照 |
| [VIS-19](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L52) | P1 | 通过 | 拖动同屏对象对齐，按 Alt 临时取消 | 中心与等距辅助线正确且不进成片 | snap centers, equal gaps, Alt bypass, guides stay on a separate DOM surface |
| [VIS-20](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L52) | P1 | 通过 | 收藏素材并在另一个工程复用 | 复制独立副本，移走旧工程后仍可打开 | 跨工程收藏保存后移走原工程，第二工程可独立重开两份素材 |
| [VIS-21](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L52) | P1 | 通过 | 导入 1 秒透明 HTML 标题，抽查前中后帧 | 标题按时出现，透明区下方底图仍可见 | 一秒透明 HTML 动效首中尾三帧均可解码，前景有变化，底图在透明区域可见 |
| [VIS-22](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L52) | P1 | 通过 | 在时间线上重新编辑 HTML 参数，拖动或隐藏文字 | 属性改变后自动重渲染，能撤销 | 修改标题，模拟拖动、键盘微调、隐藏和显示后渲染，检查偏移并撤销 |
| [VIS-23](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L52) | P0 | 通过 | 动效测试页尝试外部加载和弹窗 | 不联网、不弹窗，关窗释放渲染资源 | 动效模板请求外部地址和新窗口均被禁用，页面无 Node 或宿主桥，关闭后窗口数复原 |

## 字幕、智能剪辑

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [SUB-01](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L38) | P1 | 通过 | 导入带 BOM 和 CRLF 的中英双行 SRT 再导出 | 文字和区间保留，超长尾句裁到片尾 | SRT handles UTF-8 BOM, CRLF and bilingual text |
| [SUB-02](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L38) | P1 | 通过 | 在字幕空轨新增并调整字体、字号、颜色、位置 | 时间与样式实时更新，导出不越界 | 在空轨创建、换字体和字色，输出字幕区域含设定黄色像素 |
| [SUB-03](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L38) | P1 | 通过 | 用本机合成普通话生成带时间码字幕 | 返回可编辑文字，逐句对照，标注测试音源 | Windows 生成的普通话测试句已在听写结果中命中 |
| [SUB-04](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L38) | P0 | 通过 | 检测停顿后取消或只勾一处并撤销 | 未勾选内容不变化，撤销恢复所有轨 | 输入两个测试停顿区间，取消不变，只删第二处，撤销还原全部轨道 |
| [SUB-05](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L38) | P1 | 待授权 | 用已登录的 Codex 生成双语字幕建议 | 确认前不写入，应用后一键撤销 | 离线验证 Codex 请求和双语字幕返回，确认、放弃、撤销、错误响应。未调用真实付费 CLI。 有离屏或模拟记录，保留实机验收。 |
| [SUB-06](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L38) | P1 | 待授权 | 用 Claude Code 校对两条字幕 | 应用后时间码保持，异常时工程不变 | 离线验证 Claude Code 请求、双句校对、时间码、撤销和异常处理。未调用真实服务。 有离屏或模拟记录，保留实机验收。 |
| [SUB-07](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L38) | P1 | 部分 | 接入 Antigravity CLI 并选择模型 | 能完成并撤销一轮编辑 | 验证 Antigravity 模型参数和流式返回、应用与撤销。未调用真实服务。 有离屏或模拟记录，保留实机验收。 |
| [SUB-08](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L38) | P1 | 通过 | 让助手生成包装动效、音效并配音 | 渲染与声音可在时间线独立调整 | 合成助手指令生成独立的标题动画、Swift 音效和 Windows 旁白，实际导出带声，整组撤销。未调用外部模型 |
| [SUB-09](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L69) | P0 | 通过 | 传入越界、混合剪切和失效字幕建议 | 拒绝无效建议，不改原工程 | rejects stale subtitles, invalid intervals and mixed cut proposals |
| [SUB-10](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L69) | P0 | 通过 | 建立 MCP 本机连接、查询、关闭、再查询 | 开启前和关闭后不能访问，会话内可读工程摘要 | 本地命名管道真实读取当前工程时长，关闭后拒绝查询 |
| [SUB-11](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L69) | P1 | 通过 | AI 建议生成期间手工编辑再尝试应用 | 失效建议不能静默覆盖用户新修改 | stale model edit cannot overwrite a manual change |

## 导出与兼容性

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [OUT-01](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L58) | P0 | 通过 | 从独立包导出 1080p H.264 30 帧测试窗口 | 解码无错，尺寸、时长、帧数及运动正常 | 独立包 H.264 1920×1080，89 帧与 AAC 轨完整解码，轨道长度差 20 ms |
| [OUT-02](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L58) | P0 | 通过 | 导出带测试音的 HEVC 文件 | 视频 HEVC，音轨 AAC，完整解码无错 | HEVC + AAC，120 帧，完整解码 |
| [OUT-03](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L58) | P0 | 通过 | 导出仅音频 M4A | 只有 AAC 且非静音，长度在一帧误差内 | 仅 AAC，4.010667 秒，合成测试音 RMS 0.100 |
| [OUT-04](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L58) | P1 | 通过 | 同一动态项目导出三档画质 | 码率、画面和体积可区分，时长相同 | 三档 H.264 实测码率 7202 / 8345 / 9090 kbps，均 120 帧 |
| [OUT-05](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L58) | P1 | 通过 | 使用 4K 60 FPS 导出动态测试片 | 3840×2160、60 FPS，帧数和音轨符合工程 | 测试图放大合成到 3840×2160，60 FPS，解码 240 帧及 AAC |
| [OUT-06](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L58) | P0 | 通过 | 导出期间取消后重新导出 | 临时文件已清，无死锁，第二次正常 | 中途取消后临时文件清空，重试导出 120 帧可完整解码 |
| [OUT-07](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L58) | P0 | 通过 | 解码字幕边界前后帧，比较预览与导出 | 无提前、滞后或越界，文字内容一致 | 底部字幕像素在预览和导出均仅出现于第 12–26 帧，逐帧对照 60 帧 |
| [OUT-08](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L58) | P1 | 通过 | 长片运行到 30 分钟并定位结束帧 | 记录内存峰值、编码错误及音画漂移 | 30 分钟 320×180 测试片，54000 帧，完整解码，尾段可读。音视频轨长度差 0 ms，进程组工作集采样峰值 1257 MiB，导出耗时 408 s |
| [OUT-09](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L58) | P0 | 通过 | 模拟写满磁盘后重试到可写目录 | 旧文件未受损，已生成部分可清理，重试成功 | simulated ENOSPC on promotion discards staging and permits retry |
| [OUT-10](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L58) | P1 | 待设备 | Windows 11 与其他 GPU 解压运行 | 启动、录制、重开和导出均能完成 | 当前 Windows 10 19045 x64，未取得独立 Windows 11 和其他 GPU 设备。 |
| [OUT-11](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L58) | P0 | 通过 | 全新路径解压发布包，不依赖源码目录运行 | 录制条、主程序、Swift 规划器和导出可独立工作 | 全新目录解压后静默启动，录制条、编辑、原生运镜与导出完成；仅使用合成画面 |

## 设置、界面及发布

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [UI-01](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L5) | P1 | 通过 | 三栏中切换素材、字幕、AI 和选中对象 | 检查器跟随选择，不丢未提交编辑 | 切换三个面板并选中对象，助手草稿保留，检查器随选择切换 |
| [UI-02](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L62) | P1 | 通过 | 首次运行按引导设置必要权限 | 可跳过可选权限且能再次进入 | 首次打开、跳过并重开引导，摄像头和麦克风默认关闭 |
| [UI-03](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L62) | P1 | 通过 | 切换中英文、重启后检查长标签 | 界面与设置完整切换，无截断 | 中英文分别重载，9 个界面各查未译菜单与横向溢出，检查设置长路径和 1024 像素编辑台 |
| [UI-04](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L62) | P1 | 通过 | 浅色、深色与最小窗口切换 | 所有操作可达、焦点和选中态清晰 | 1024×680 切换浅深色，保存、导出、工具栏、播放与画布都可见 |
| [UI-05](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L62) | P1 | 通过 | 更改默认位置、录制设备、预览及导出参数后重启 | 各项新建工程默认值正确 | 重启后核对输出与工程目录、设备标识、帧率、预览和新建项目分辨率，未采集声音 |
| [UI-06](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L62) | P1 | 通过 | 在设置里查看安装状态、模型、权限和更新 | 遵守用户选择，未经同意不安装或联网 | 读取 CLI 安装状态、默认模型、权限说明和软件版本，查询未启动外部模型 |
| [UI-07](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Resources/Agent/DogSC-Guide.md#L62) | P1 | 通过 | 切换录制、编辑、保存和关闭时恢复布局 | 重开后面板宽度与原会话一致 | 修改侧栏尺寸、保存并重启编辑器，宽度保持 |
| [UI-08](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/docs/design-system.md) | P1 | 通过 | 启用减少动画，用键盘导航和读屏检查 | 动画可关闭、控件均有名称，焦点顺序合理 | Chromium 可访问性树检查按钮、滑块、选择器、编辑框的名称和焦点，键盘可选片段和调侧栏，减弱动画后无界面过渡。未播放语音。 |
| [UI-09](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/docs/design-system.md) | P1 | 通过 | 连续快速切换页签并快速反向拖动 | 状态不丢失，记录预览实际显示与未确认帧 | 连续切页 40 次、七次反向定位后播放时间前进，主轨仍为三段 |
| [PUB-01](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/docs/design-system.md) | P0 | 通过 | 检查打包物、源码和上游声明 | 保留许可与作者，排除日志、个人录屏、密钥及账号信息 | 核对原作者许可、字体、运行库与第三方声明，程序和源码逐文件摘要一致，未包含录音、工程、凭证、日志或测试目录 |
| [PUB-02](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/docs/design-system.md) | P0 | 通过 | 同一组合成素材运行原版 Swift 模块和 Windows 编辑路径 | 记录核心对照、Windows 功能差异、画面及时序证据 | synthetic source parity: direct Swift timeline and independent editor clocks, annotated differences |
| [PUB-03](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/docs/design-system.md) | P0 | 通过 | 对照交付清单与视频脚本、标题和链接 | 按明确授权介绍 Windows 测试版，核实版本、署名、耗时与链接，不主张全量完成 | 早期视频为非官方 Windows 测试，核对稿件、首版时长、署名与下载入口 |

## 新版 Windows 专项

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [VFX-01](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/docs/design-system.md) | P1 | 通过 | 对同一画面依次切换六种镜头质感与关闭 | 截图七种结果不同 | 6 种镜头质感与关闭共 7 种图像 |
| [VFX-02](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/docs/design-system.md) | P1 | 通过 | 在播放头录制合成旁白并导出 | 起点准确，音轨可解码且非静音 | 合成麦克风输入跟随播放头录入 0.83 秒，导出声音已解码 |

## 快捷键与手势

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [KEY-01](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L56) | P1 | 通过 | 聚焦编辑器，操作 空格 | 播放 / 暂停 | 空格播放后再次按键暂停，读数保持 |
| [KEY-02](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L57) | P1 | 通过 | 聚焦编辑器，操作 ← / → | 向前 / 向后移动 1 帧 | 双向单帧定位，30 fps |
| [KEY-03](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L57) | P1 | 通过 | 聚焦编辑器，操作 Shift + ← / → | 向前 / 向后移动 5 帧 | Shift + 方向键双向五帧 |
| [KEY-04](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L58) | P1 | 通过 | 聚焦编辑器，操作 悬停时间线 | 预览所指帧，不移动播放头 | 时间线悬停出现缩略预览，播放头保持原位 |
| [KEY-05](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L59) | P1 | 通过 | 聚焦编辑器，操作 拖动总览条 | 快速定位播放头与可视范围 | 总览条拖至末尾后播放头与可视范围一起移动 |
| [KEY-06](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L60) | P1 | 通过 | 聚焦编辑器，操作 滚轮 / 捏合 | 以指针为锚缩放时间线 | Ctrl 滚轮缩放后指针下时间偏差小于画布的 0.5% |
| [KEY-07](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L43) | P1 | 通过 | 聚焦编辑器，操作 S | 在播放头分割选中动画；未选动画时分割主片段 | S 分割主轨或选中效果，文本框输入 sqwd 未触发剪辑 |
| [KEY-08](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L43) | P1 | 通过 | 聚焦编辑器，操作 Q | 修剪动画起点；未选动画时波纹删除前段 | Q 裁前段，撤销还原 |
| [KEY-09](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L43) | P1 | 通过 | 聚焦编辑器，操作 W | 修剪动画终点；未选动画时波纹删除后段 | W 裁后段，撤销还原 |
| [KEY-10](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L43) | P1 | 通过 | 聚焦编辑器，操作 D / Delete | 删除当前选中项 | D 和 Delete 删除后均可撤销 |
| [KEY-11](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L51) | P1 | 通过 | 聚焦编辑器，操作 Shift+ / Ctrl+ 点击主片段 | 连续选择 / 增减选择主片段 | Shift 连选，Ctrl 取消单段选择 |
| [KEY-12](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L52) | P1 | 通过 | 聚焦编辑器，操作 Alt+ 点击主片段 | 在点击处直接切分 | Alt 点击主轨中点分割 |
| [KEY-13](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L53) | P1 | 通过 | 聚焦编辑器，操作 悬停剪切缝 | 合并或还原该处剪切 | 点击切缝合并相邻同源片段 |
| [KEY-14](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L63) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+C / Ctrl+V | 复制效果片段 / 在鼠标所指位置粘贴副本 | Ctrl C 复制效果，Ctrl V 在指针所指的 66% 位置粘贴 |
| [KEY-15](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L63) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+Shift+V | 向选中的同类组件粘贴属性，保留位置与时长 | 仅复制俯仰等属性，片段位置和长度都保留 |
| [KEY-16](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L64) | P1 | 通过 | 聚焦编辑器，操作 拖动缩放轨空白 | 创建缩放片段 | 拖动缩放轨创建片段 |
| [KEY-17](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L65) | P1 | 通过 | 聚焦编辑器，操作 拖动运动轨空白 | 创建屏幕 3D / 摄像运动 | 拖动运动轨创建屏幕 3D |
| [KEY-18](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L66) | P1 | 通过 | 聚焦编辑器，操作 双击同步轨空白 | 添加摄像头同步点 | 合成摄像头轨双击空白处后生成同步锚点和偏移输入框 |
| [KEY-19](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L69) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+Z | 撤销 | 撤销分割，2 段回到 1 段 |
| [KEY-20](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L70) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+Shift+Z | 重做 | 重做分割，1 段恢复 2 段 |
| [KEY-21](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L71) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+O | 打开项目 | Ctrl O 选取已保存工程，两个主片段重开并复位播放头 |
| [KEY-22](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L72) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+E | 导出成片 | Ctrl E 打开导出面板 |
| [KEY-23](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L73) | P1 | 通过 | 聚焦编辑器，操作 Alt+X | 导出选中的主片段范围 | Alt X 只导出所选约 3 秒片段 |
| [KEY-24](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L74) | P1 | 通过 | 聚焦编辑器，操作 Alt+Ctrl+L | 显示 / 隐藏素材面板 | Ctrl Alt L 切换素材面板 |
| [KEY-25](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L75) | P1 | 通过 | 聚焦编辑器，操作 Alt+Ctrl+I | 导入录屏项目 | 导入另一份双片段工程，保留四段、总长 12 秒 |
| [KEY-26](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L77) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+/ | 快捷键速查 | Ctrl / 速查窗口，Esc 关闭 |
| [KEY-27](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L79) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+K | 让 AI 修改… | Ctrl K 切换到 AI 输入框，没有调用外部服务 |
| [KEY-28](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L80) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+[ | 返回全片设置 | Ctrl [ 返回全片检查器 |
| [KEY-29](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L81) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+V（画布） | 粘贴剪贴板图片为贴图 | 隔离剪贴板替身提供合成 PNG，Ctrl V 导入独立贴图 |
| [KEY-30](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L82) | P1 | 通过 | 聚焦编辑器，操作 双击分栏柄 | 恢复面板默认尺寸 | 拖宽左栏并双击分栏柄，恢复初始宽度 |
| [KEY-31](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L83) | P1 | 通过 | 聚焦编辑器，操作 Esc | 取消裁切 / 中止时间线拖动 | Esc 中止时间线拖动，片段恢复原位置 |
| [KEY-32](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L45) | P1 | 通过 | 聚焦编辑器，操作 拖动时间尺上方的留白 | 框选片段，横拖刻度可定位播放头 | 由时间尺向下框选两个片段 |
| [KEY-33](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L46) | P1 | 通过 | 聚焦编辑器，操作 Alt+ 点击或拖动标记 | 展开为范围 | Alt 拖动单点标记扩展为时间段，首尾均可定位 |
| [KEY-34](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L47) | P1 | 通过 | 聚焦编辑器，操作 双击范围标记 | 编辑标记名称 | 双击范围输入名称，清空并撤销恢复 |
| [KEY-35](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L48) | P1 | 通过 | 聚焦编辑器，操作 ← ↑ ↓ →（裁切） | 按像素移动选区，按住 ⇧ 移动 10 像素 | 片段裁切中方向键移 1 像素，Shift 追加 10 像素 |
| [KEY-36](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L49) | P1 | 通过 | 聚焦编辑器，操作 空格（裁切） | 预览选区，再按继续裁切 | 空格切换裁切预览，再按返回原选框 |
| [KEY-37](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L50) | P1 | 通过 | 聚焦编辑器，操作 拖动中按 Alt+ / Ctrl+ | 临时关闭吸附 | 拖动距标记 4 像素，按住 Ctrl / Alt 临时关闭吸附并恢复 |
| [KEY-38](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L76) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+F | 在素材面板搜索 | Ctrl F 将焦点移到素材搜索 |
| [KEY-39](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L78) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+, | 设置 | Ctrl 逗号打开工程设置 |
| [KEY-40](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L86) | P1 | 通过 | 聚焦编辑器，操作 Tab / Shift+Tab | 换选可见窗口，按回车确认 | 三个内部测试窗口条目，Tab 两次，Shift+Tab 返回，回车提交第二项 |
| [KEY-41](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L87) | P1 | 通过 | 聚焦编辑器，操作 1 / 2 / 3 / 4 / 5 | 自由 / 横屏 / 正方形 / 竖屏 / 4∶3 | 五种选区比例均核对实际宽高 |
| [KEY-42](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L88) | P1 | 通过 | 聚焦编辑器，操作 R | 清空录制选区 | R 清除选区并禁用确认 |
| [KEY-43](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L89) | P1 | 通过 | 聚焦编辑器，操作 Alt+ 拖动 | 从选区内部重新框选 | Alt 从已有矩形内部重新框选 |
| [KEY-44](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L90) | P1 | 通过 | 聚焦编辑器，操作 ← ↑ ↓ → | 按像素移动选区，按住 ⇧ 移动 10 像素 | 方向键与 Shift 移动共 11 个物理像素 |
| [KEY-45](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L91) | P1 | 通过 | 聚焦编辑器，操作 Esc | 撤回当前拖动，再按退出取景 | 拖动中 Esc 回到上次选区，再按请求关闭 |
| [KEY-46](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L92) | P1 | 通过 | 聚焦编辑器，操作 ⌃Alt+M | 录制时添加标记 | 隐藏录制条投递 Ctrl+Alt+M，经真实控制管道写入一个标记；暂停中不写入 |
| [KEY-47](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L43) | P1 | 通过 | 聚焦编辑器，操作 在播放头添加或移除录制标记 | 在播放头添加或移除录制标记 | 连按 M 增删同一位置的标记 |
| [KEY-48](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L44) | P1 | 通过 | 聚焦编辑器，操作 选择工具 | 选择工具 | 选择 A |
| [KEY-49](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L44) | P1 | 通过 | 聚焦编辑器，操作 切割工具 | 切割工具 | 切割 B |
| [KEY-50](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L44) | P1 | 通过 | 聚焦编辑器，操作 平移时间线 | 平移时间线 | 平移 H |
| [KEY-51](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L44) | P1 | 通过 | 聚焦编辑器，操作 开启或关闭吸附 | 开启或关闭吸附 | 吸附 N |
| [KEY-52](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L44) | P1 | 通过 | 聚焦编辑器，操作 显示完整时间线 | 显示完整时间线 | 重置缩放 F |
| [KEY-53](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L56) | P1 | 通过 | 聚焦编辑器，操作 专注预览，按 Esc 返回 | 专注预览，按 Esc 返回 | Ctrl Shift F 进入专注预览再按 Esc 恢复 |
| [KEY-54](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L56) | P1 | 通过 | 聚焦编辑器，操作 上一个剪辑点 | 上一个剪辑点 | 上方向键从第 4 秒回到第 3 秒切点 |
| [KEY-55](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L56) | P1 | 通过 | 聚焦编辑器，操作 下一个剪辑点 | 下一个剪辑点 | 下方向键从第 3 秒到 6 秒片尾 |
| [KEY-56](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L57) | P1 | 通过 | 聚焦编辑器，操作 前进 1 帧 | 前进 1 帧 | ArrowRight 前进 1 帧 |
| [KEY-57](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L57) | P1 | 通过 | 聚焦编辑器，操作 前进 5 帧 | 前进 5 帧 | Shift+ArrowRight 前进 5 帧 |
| [KEY-58](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L63) | P1 | 通过 | 聚焦编辑器，操作 在所选片段后制作副本 | 在所选片段后制作副本 | Ctrl+D 在当前主片段后插入独立副本，保留素材起点和时长 |
| [KEY-59](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L63) | P1 | 通过 | 聚焦编辑器，操作 剪切所选片段 | 剪切所选片段 | Ctrl+X 剪切主轨，保留剪贴内容，撤销恢复 |
| [KEY-60](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L63) | P1 | 通过 | 聚焦编辑器，操作 在指针或播放头位置粘贴片段 | 在指针或播放头位置粘贴片段 | Ctrl+V 分别在悬停和播放头位置粘贴，源时钟与时长不变 |

## MCP 工具

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [MCP-01](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L131) | P1 | 通过 | 在测试工程调用 project_summary | 核对标题、时长、播放头与对象数 | read title, duration, playhead, and counts |
| [MCP-02](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L137) | P1 | 通过 | 在测试工程调用 media_list | 按工程与种类过滤，核对素材和缺失状态 | 通过本地会话分别筛选视频与图片，核对名称及数量 |
| [MCP-03](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L143) | P1 | 通过 | 在测试工程调用 media_import | 导入独立副本，移走外部原件后仍可用 | 选择测试图后保存工程内独立副本，移走外部原图不受影响 |
| [MCP-04](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L150) | P1 | 通过 | 在测试工程调用 image_download | 下载许可测试图并校验内容类型 | synthetic HTTPS response, public URL, provenance, format and byte checks |
| [MCP-05](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L157) | P1 | 通过 | 在测试工程调用 sound_download | 下载授权测试声并校验时长 | synthetic HTTPS response, public URL, provenance, format and byte checks |
| [MCP-06](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L164) | P1 | 通过 | 在测试工程调用 timeline_add_audio | 指定起点加入音轨并核对波形 | attach project audio with authored volume and start |
| [MCP-07](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L178) | P1 | 通过 | 在测试工程调用 timeline_add_video | 加入叠加视频并核对时间与层级 | attach a masked video above camera at a normalized position |
| [MCP-08](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L195) | P1 | 通过 | 在测试工程调用 subtitles_get | 读取字幕 ID、双语文本、起止时间 | read bilingual cue text, ID and timing |
| [MCP-09](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L200) | P1 | 通过 | 在测试工程调用 subtitles_update_text | 按 ID 改文本，不变时间，拒绝过期版本 | apply text only, retain timing, reject stale updates |
| [MCP-10](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L213) | P1 | 通过 | 在测试工程调用 subtitles_set | 批量替换并撤销，非法时间整体拒绝 | replacement is atomic and invalid intervals are rejected |
| [MCP-11](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L226) | P1 | 通过 | 在测试工程调用 subtitles_style | 修改字号、字色并核对预览 | 校验字幕字号、底距、透明度到 Windows 预览设置的映射 |
| [MCP-12](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L237) | P1 | 通过 | 在测试工程调用 template_read | 按名称查看模板字段，目录外文件拒绝 | 限定工程模板路径读出标题与颜色字段 |
| [MCP-13](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L243) | P1 | 通过 | 在测试工程调用 html_create | 从受控模板创建独立动效 | 确认导入后渲染出独立的透明动效文件与轨道 |
| [MCP-14](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L269) | P1 | 通过 | 在测试工程调用 html_update | 编辑字段，时间与其他对象不变 | 重新生成修改过的标题，保留 ID 与开始时间，撤销恢复原文件 |
| [MCP-15](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L276) | P1 | 通过 | 在测试工程调用 html_preview | 取开始、中点和结束帧并核对像素 | 首中尾三帧预览可解码，透明区和前景共存且画面有变化 |
| [MCP-16](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L283) | P1 | 通过 | 在测试工程调用 sound_create | 生成短提示音并验证解码 | real Swift sound engine writes deterministic 48kHz stereo PCM |
| [MCP-17](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L295) | P1 | 通过 | 在测试工程调用 timeline_insert_black | 插入黑场，核对后续对象移动 | 中间插入 1.25 秒黑场，后续素材起点移到 3.25 秒 |
| [MCP-18](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L302) | P1 | 通过 | 在测试工程调用 timeline_get | 对照主轨、效果、时间及关联 ID | inspect all timeline IDs, markers and output positions |
| [MCP-19](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L307) | P1 | 通过 | 在测试工程调用 timeline_inspect | 用两个 ID 过滤，未知 ID 无结果 | inspect two objects and filter unknown IDs |
| [MCP-20](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L313) | P1 | 通过 | 在测试工程调用 timeline_update | 同批修改后一次撤销，拒绝无效字段 | multi-object proposal is isolated and invalid fields fail |
| [MCP-21](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L326) | P1 | 通过 | 在测试工程调用 timeline_add_sticker | 用项目图像添加贴图并校验位置 | insert a project sticker, bounds and opacity preserved |
| [MCP-22](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L341) | P1 | 通过 | 在测试工程调用 timeline_cut | 确认前不执行，确认后受影响轨道正确前移 | 按时间范围删除并撤销，核实保留素材的源时间 |
| [MCP-37](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L347) | P1 | 通过 | 在测试工程调用 audio_preview_cuts | 检查口播剪切建议，不改动时间线 | analysis survives visual edits, blocked partial words, gap size and timing correct |
| [MCP-23](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L354) | P1 | 通过 | 在测试工程调用 timeline_remove | 按 ID 删除，只影响指定对象 | remove specific object only and reject an unknown ID |
| [MCP-24](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L361) | P1 | 通过 | 在测试工程调用 pointer_events | 按区间读取点击并与记录对时 | pointer interval uses the output timeline and event filters |
| [MCP-25](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L371) | P1 | 通过 | 在测试工程调用 zoom_add | 设置起止、倍率和焦点，对照实际镜头 | 确认前工程未变，确认后真实 Swift 规划器生成两倍缩放 |
| [MCP-26](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L386) | P1 | 通过 | 在测试工程调用 motion3d_add | 核对入场、透视和出场 | 真实编辑器接收区间和三轴角度，画面变化另有合成测试 |
| [MCP-38](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L403) | P1 | 通过 | 在测试工程调用 marker_add | 添加带名称的标记或范围并检查撤销 | marker_add validates, never mutates on proposal, survives trim and retiming |
| [MCP-27](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L410) | P1 | 通过 | 在测试工程调用 highlight_add | 创建柔化，逐帧确认区域 | 真实会话写入柔化区域，遮挡边界由 EDIT-05 和 EDIT-07 验证 |
| [MCP-28](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L426) | P1 | 通过 | 在测试工程调用 settings_get | 对照画布、音频、光标和输出设置 | read project capture and render settings |
| [MCP-29](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L431) | P1 | 通过 | 在测试工程调用 settings_set | 批量修改偏好，越界值拒绝 | reject invalid ranges and do not partially apply |
| [MCP-30](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L438) | P1 | 通过 | 在测试工程调用 app_help | 回答可用的 Windows 操作路径，不虚构命令 | provide real Windows keyboard actions |
| [MCP-39](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L444) | P1 | 通过 | 在测试工程调用 canvas_review | 授权后检查有序帧与还原播放头 | 3 帧联系表、拒绝授权无返回图像、播放头不动 |
| [MCP-31](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L451) | P1 | 通过 | 在测试工程调用 canvas_snapshot | 核对指定时间的图片及像素尺寸 | 模拟同意仅分享合成试卡，快照尺寸为 480 像素宽 |
| [MCP-32](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L457) | P1 | 通过 | 在测试工程调用 audio_transcribe | 本地测试音生成带时间码听写 | 本机合成两句语音，经实际会话读回递增的逐词时间码 |
| [MCP-33](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L463) | P1 | 通过 | 在测试工程调用 audio_analyze_edits | 检测受控录音中的已知停顿 | 合成音轨内插入 1.15 秒停顿，分析结果检出停顿 |
| [MCP-34](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L480) | P1 | 通过 | 在测试工程调用 subtitles_set_from_words | 按已识别词分组，时间不重叠 | group timed words and reject stale analyses |
| [MCP-35](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L503) | P1 | 通过 | 在测试工程调用 subtitles_align_to_speech | 校准偏移字幕，保留人工校对文字 | align to speech without replacing corrected text |
| [MCP-36](https://github.com/laogou717/dogsc/blob/f57b46968b81fbf4bed287fe6e5ee68eb65639bc/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L509) | P1 | 通过 | 在测试工程调用 audio_export | 按选定范围输出声音，检查采样率和时长 | 真实窗口走仅声音导出，单路 AAC 48 kHz，时长误差不足一帧 |
