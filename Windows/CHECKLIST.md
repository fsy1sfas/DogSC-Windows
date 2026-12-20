# DogSC Windows 逐项验收

对照神烦老狗 DogSC v0.3.1 (24) · 5322419　｜　193 项　｜　P0 未通过 10 项

**失败 0 · 待测 42 · 部分 22 · 缺失 1 · 待设备 9 · 待授权 2 · 通过 117**

测试时间 2026-12-20 09:22:57 UTC · Windows_NT 10.0.19045 x64 · Node v24.17.0 · 单元测试 53/53

「通过」仅表示这一行的条件与断言通过。项目拆分的粒度不同，各行可能覆盖同一操作，不把行数折算为移植完成率。未测项不推断为正常。

[缺陷记录与复测步骤](checks/README.md) · [本轮机器结果](checks/evidence/latest.json) · [原版使用说明](../Resources/Agent/DogSC-Guide.md)

P0 优先排查录制丢失、隐私、工程损坏、音画和导出错误。P1 逐项核对操作与体验。两级都在移植范围内。发布检查单独执行。

| 模块 | 总项 | 失败 | 待测 | 部分 | 缺失 | 待设备 | 待授权 | 通过 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 剪辑与遮挡 | 18 | 0 | 5 | 2 | 0 | 0 | 0 | 11 |
| 工程与文件保护 | 13 | 0 | 0 | 0 | 0 | 1 | 0 | 12 |
| 录屏 | 24 | 0 | 5 | 3 | 0 | 1 | 0 | 15 |
| 音频与摄像头 | 14 | 0 | 3 | 3 | 0 | 6 | 0 | 2 |
| 画面、运镜与素材 | 23 | 0 | 8 | 7 | 0 | 0 | 0 | 8 |
| 字幕、智能剪辑 | 11 | 0 | 0 | 3 | 1 | 0 | 2 | 5 |
| 导出与兼容性 | 11 | 0 | 0 | 0 | 0 | 1 | 0 | 10 |
| 设置、界面及发布 | 12 | 0 | 6 | 4 | 0 | 0 | 0 | 2 |
| 快捷键与手势 | 31 | 0 | 2 | 0 | 0 | 0 | 0 | 29 |
| MCP 工具 | 36 | 0 | 13 | 0 | 0 | 0 | 0 | 23 |

## 剪辑与遮挡

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [EDIT-01](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L21) | P0 | 通过 | 10 秒素材设 4–6 秒字幕和柔化、1 秒和 5 秒标记，右栏入点改 2 秒 | 总长 8 秒，字幕与柔化均为 2–4 秒，仅保留第 3 秒标记 | EDIT-01 removing the head moves all annotation clocks / 原版 ProjectTimelineEditing 实测 / Chromium 面板输入，字幕和遮挡 2–4 s，仅剩第 3 s 标记 |
| [EDIT-02](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L21) | P0 | 通过 | 相同素材右栏出点改为 7 秒 | 4–6 秒字幕和遮挡均不动，7 秒之后的标记消失 | EDIT-02 removing the tail retains earlier annotation clocks |
| [EDIT-03](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L21) | P0 | 通过 | 设置 2 倍速后，裁去源开头 2 秒再恢复 | 时间线缩短 1 秒，恢复时已删内容不凭空出现，后续素材位置正确 | EDIT-03 edits on a 2x segment use source seconds and move subsequent clips |
| [EDIT-04](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L35) | P0 | 通过 | 拖入点穿过遮挡区间起点，保留 1 秒遮挡 | 输出首帧到第 1 秒之前持续遮挡，之后恢复 | EDIT-04 partly removed masks start on the first retained frame |
| [EDIT-05](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L35) | P0 | 通过 | 剪裁带隐私遮挡的测试图，解码导出前、中、后三处及边界帧 | 遮挡只出现在规定帧，目标区域内的测试图案无法直接辨读 | {"frames":240,"first":60,"last":119,"count":60,"boundaryContrast":[108.61,0.25,0.28,108.65]} |
| [EDIT-06](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L21) | P0 | 通过 | 连续删除中间一段，再检查首尾标记、字幕和源时间 | 删除范围内的标记消失，后一段前移正确时长 | ripple delete maps marker, subtitle and source clocks |
| [EDIT-07](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L21) | P0 | 通过 | 裁切、变速、冻结后的遮挡轨逐帧对照源图 | 隐私区域和对应源内容同步，边界无单帧泄漏 | 裁去头 2 秒，2 倍速，遮挡起点定格 1 秒，中央裁切，150 帧中仅 30–89 帧遮挡 |
| [EDIT-08](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L21) | P1 | 待测 | 分割后分别设 1、2、100 倍速，保存重开 | 输出时长按源时长除以倍率，源帧顺序正确 |  |
| [EDIT-09](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L21) | P1 | 通过 | 在 3 秒插入 2 秒定格再删除 | 冻结区间取同一源帧，删除后恢复原时长 | freeze and speed preserve source frames |
| [EDIT-10](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L21) | P1 | 通过 | 在 0、最末帧、已有切点执行分割 | 不产生空片段，不污染撤销栈 | 开头、最后、已有切点不产生零时长段或额外历史 |
| [EDIT-11](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L21) | P1 | 待测 | 导入两次录屏后交换顺序并试听 | 按新顺序播放，各自保留音频、指针及标记 |  |
| [EDIT-12](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L21) | P1 | 待测 | 把左栏素材拖到主轨中间 | 该处插入素材，后续时间整体后移 |  |
| [EDIT-13](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L21) | P1 | 待测 | 反复开关缩略图和波形并缩放时间线 | 仍可识别主轨，音频峰值位置和切点一致 |  |
| [EDIT-14](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L21) | P1 | 部分 | 切换磁吸，拖动片段端点靠近切缝和效果边缘 | 开启时吸附临近目标，关闭时跟随指针 | 效果间吸附不全 |
| [EDIT-15](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L21) | P1 | 通过 | 切换剪切点显示开关 | 只影响切点显示，不改变输出 | 切点切换不改总时长 |
| [EDIT-16](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L69) | P1 | 待测 | 连续拖动一个滑杆后撤销、重做 | 一次操作只产生一条历史记录 |  |
| [EDIT-17](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L35) | P1 | 部分 | 改变聚光范围与强度，导出并比较四角 | 聚光外变暗，内部清楚，可拖边界 | 调整范围仅有滑杆 |
| [EDIT-18](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L21) | P0 | 通过 | 删掉已分离声音或画中画中间的一段 | 保留的两侧播放正确源时间，不能播放已删内容 | 前后两段音频 440 / 1318 Hz，60 帧画中画只含红、蓝，已删绿色和 880 Hz 未重播 |

## 工程与文件保护

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [FILE-01](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Persistence/ProjectStore.swift) | P0 | 通过 | 连续提交两次保存后重新打开 | 磁盘保留最后一次修改，两个写入不互相覆盖 | slow earlier write must not overwrite latest save |
| [FILE-02](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Persistence/ProjectStore.swift) | P0 | 通过 | 模拟写入中断或改名失败 | 旧工程字节不变，错误可见，无未关闭的句柄 | interrupted save preserves last valid bytes |
| [FILE-03](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Export/ExportFileTransaction.swift) | P0 | 通过 | 选择工程的 Windows.json 或原始素材作为导出目标 | 明确拒绝，两个源文件的摘要不变 | refuse project, original and hard-link aliases |
| [FILE-04](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Export/ExportFileTransaction.swift) | P0 | 通过 | 已有同名成片时取消输出 | 旧文件原样保留，临时文件清理 | cancelled output leaves the previous destination untouched |
| [FILE-05](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Persistence/ProjectOpening.swift) | P0 | 通过 | 在工程中引用丢失素材、目录外文件或链接 | 安全拒绝，不改源包，能继续打开正常工程 | reject missing or external media, then reopen known-good state |
| [FILE-06](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Persistence/RecordingRecoveryJournal.swift) | P0 | 通过 | 录制中模拟意外关闭，重新启动 | 识别可恢复记录，提示恢复已有内容 | 强制中断测试窗口录制后重新扫描，恢复独立副本及标记，已完成片段可解码，源文件大小不变 |
| [FILE-07](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Persistence/ProjectStore.swift) | P0 | 通过 | 主工程 JSON 损坏后恢复上一版 | 保留损坏副本和上次有效数据 | damage recovery preserves corrupted bytes and reads previous version |
| [FILE-08](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Persistence/ProjectOpening.swift) | P0 | 通过 | 先打开未来版本再打开合法工程 | 拒绝未来版本，不丢旧数据，不串项目 | do not recover or overwrite a future format |
| [FILE-09](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Persistence/ProjectStore.swift) | P1 | 通过 | 同源 Swift 校验器往返切点、字幕、标记、点击、缩放 | 字段与原值一致，版本 999 拒绝且不覆盖原包 | schema 28 Swift validation and round trip of cuts, subtitle, marker, pointer and zoom |
| [FILE-10](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Persistence/ProjectOpening.swift) | P1 | 待设备 | 导入真实 Mac 多媒体工程，导出副本再用 Mac 重开 | 核对片段、画面、声音与素材完整性 | 已用两份合成 MOV、AAC 和指针轨迹往返原版 Swift 解码器，未验证真实 Mac 播放 |
| [FILE-11](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Persistence/ProjectOpening.swift) | P1 | 通过 | 移动媒体后重新连接并保存 | 能选择同源文件，轨道与定位保持 | locate a moved project asset, verify its copy and preserve the edit |
| [FILE-12](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Persistence/ProjectStore.swift) | P0 | 通过 | 独立解压包保存两段主轨及一个标记后重开 | 片段数、标记位置、总长与保存时相同 | 重开后保留 2 段、1 标记，时长 2.933 秒 / 重开后保留 2 段、1 标记，时长 2.933 秒 |
| [FILE-13](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Persistence/ProjectStore.swift) | P1 | 通过 | 分别用中文和空格路径保存工程并导出 | 路径、打开和编码正常 | 中文和空格路径保存工程及导出，文件非空 |

## 录屏

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [REC-01](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 启动紧凑录制条，点按和滚轮切换来源 | 来源、图标、设备状态一致 | 滚轮正反切换和点按选择窗口，麦克风、相机及系统音默认关闭 |
| [REC-02](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P0 | 通过 | 将带图案窗口盖在目标窗口上，再录制目标 | 视频包含目标动态画面，不含遮挡窗口像素 | 目标橙球移动，未见遮挡窗口的品红色像素 / 目标橙球移动，未见遮挡窗口的品红色像素 |
| [REC-03](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P0 | 通过 | 固定测试窗口录制、暂停、继续、停止 | 成片只含录制时间，暂停期间的图案不出现 | 暂停读数固定，无蓝色暂停画面，视频时长与停止前读数相差 0.063 秒 / 暂停读数固定，无蓝色暂停画面，视频时长与停止前读数相差 0.063 秒 |
| [REC-04](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P0 | 待测 | 在测试屏四角放标尺，整屏录制 | 四角完整、录制条与备忘录不入镜 |  |
| [REC-05](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P0 | 待测 | 框选标尺中部偶数区域并导出 | 尺寸准确，不捕获边界外内容 |  |
| [REC-06](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P0 | 待设备 | 双屏负坐标、125% 与 150% 混合缩放，选副屏 | 录制、指针与点击都在同一区域 |  |
| [REC-07](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P0 | 通过 | 开 3 秒倒计时，最后 1 秒取消 | 不创建视频，不遗留采集实例和设备占用 | 倒计时第 1 秒时取消，未创建录屏工程，随后可以重新开录 |
| [REC-08](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P0 | 通过 | 拖动、缩放、最小化目标窗口后恢复 | 录制可继续或有清楚提示，已有内容可用 | 窗口移动、改变比例、最小化再恢复后，解码尾帧取得新的黄色测试画面 |
| [REC-09](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P0 | 通过 | 关闭目标进程或拒绝采集权限 | 及时结束并显示原因，录制条可再次使用 | 目标窗口关闭后录制及时结束，窗口变更尺寸后能再次录制，两次完整解码 |
| [REC-10](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 启用 H.264 录制并解码 | 输出确为 H.264，画面无黑边 | 原生 H.264 录制，完整解码，尺寸按捕获帧计算 |
| [REC-11](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 选择 HEVC 录制并解码 | 输出确为 HEVC，不支持时提示 | Windows 原生 HEVC 录制，完整解码通过 |
| [REC-12](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 选择 ProRes 录制 | 可得到原版对应的高质量素材 | 从 NV12 捕获同时编码 ProRes 422 母版和 H.264 副本，长度一致，母版完整解码 |
| [REC-13](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 待测 | HEVC 单窗口开启节省空间，对照关闭时结果 | 分辨率和帧率不变，码率按策略下降 |  |
| [REC-14](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 同一运动图分别以 30 和 60 FPS 录制 | 解码帧率、实际运动帧与时间戳正确 | 30、60 帧录制均含动态内容，解码总帧数与轨道时长匹配 |
| [REC-15](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 部分 | 调整画质、分辨率和帧率 | 每分钟预计空间随配置改变 |  |
| [REC-16](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 部分 | 切换隐藏桌面文件、任务栏再退出 | 仅录制期间生效，退出恢复原状态 | 仅使用临时背景和裁切，待测试真实桌面 |
| [REC-17](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 录制完成后按 Esc、回车和删除再撤销 | 结果卡保存、进入编辑、5 秒内撤销删除 | 完成卡 Esc 保留后能重开，回车和 5 秒内撤销删除见独立包测试 |
| [REC-18](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 部分 | 连接 iPhone 或 iPad 录制设备画面与声音 | 可选真实设备、正确方向和同步声音 | 只接入已有投屏窗口，未实现 iOS USB 原生协议 |
| [REC-19](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P0 | 待测 | 实点区域内两个按钮后按录制条停止 | 只记录两个按钮，最后一次有效点击未被删 |  |
| [REC-20](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 开悬浮备忘录并滚动、改字号、重开 | 文稿保留，录制中不入镜 | 提词器滚动、调大字号、关闭和重开文稿，合成视频的左右色块不受影响 |
| [REC-21](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 录制中 Ctrl Alt M 打标记并重开工程 | 标记位于当时录制时间，不包含暂停时长 | Ctrl Alt M 标记实测 1.353 秒，操作前读数 1.35 秒，容差 0.25 秒 |
| [REC-22](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P0 | 通过 | 关闭系统音、麦克风、相机录制 | 无对应音轨、文件及设备占用 | 三路均关闭，录制文件只有主画面，不产生 WAV 或摄像头文件 |
| [REC-23](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 选择自定义保存位置及命名规则后重启 | 新录制按设置存放，重名不覆盖 | 重启后两工程保留命名前缀与目录，名称不冲突 |
| [REC-24](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 待测 | 同时编辑旧工程和录新窗口 | 录制不被阻塞，两个工程内容独立 |  |

## 音频与摄像头

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [AV-01](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P0 | 待设备 | 只开系统音，对测试声播放静音、发声、静音 | 声段位置正确，无麦克风声 |  |
| [AV-02](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P0 | 待设备 | 只开麦克风，录三次拍手并暂停一次 | 三次波形与动作同步，不含系统声 |  |
| [AV-03](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P0 | 待设备 | 双轨录制 30 分钟，首尾各打同步点 | 分别静音可分辨声源，报告首尾漂移 |  |
| [AV-04](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P0 | 待设备 | 拒绝设备访问，拔掉选中输入后停止 | 不偷换设备，明确报错，保留可恢复内容 |  |
| [AV-05](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 待设备 | 切换默认与指定的输入、输出设备 | 列表随设备变化，实际声源对应所选项 |  |
| [AV-06](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 通过 | 单录相机并使用提词器 | 相机有画面，提示文字不入镜，音画同步 | 虚拟相机红蓝试卡与 660 Hz 合成声，Esc 保留工程，重开导出有画面和声音，真实设备另测 |
| [AV-07](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 待设备 | 屏幕和相机同录后切换圆形、方形、横竖取景 | 遮罩、尺寸和位置与导出一致 |  |
| [AV-08](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 部分 | 切换镜像、描边、磨皮和美白 | 对应开关独立生效且保留细节 |  |
| [AV-09](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 待测 | 在相机轨设两个音画同步锚点并裁剪 | 开头和结尾保持同步 |  |
| [AV-10](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 待测 | 分别调麦克风和系统声音量并静音 | 预览和导出中各声道增益符合设置 |  |
| [AV-11](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 部分 | 旁白进入和停止时测背景音乐振幅 | 压低和恢复平滑，预览与导出一致 | 预览和导出已接同一增益包络，待测试 |
| [AV-12](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 待测 | 同轨导入高低响度两段并启用均衡 | 前后响度按设定目标接近，没有削波 |  |
| [AV-13](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L52) | P1 | 通过 | 分离叠加视频声音、移动、重连、撤销 | 时长、速率和源偏移可逆 | detach a timed voice, move it, relink and restore its old state |
| [AV-14](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L11) | P1 | 部分 | 仅录指定应用声音，其他程序同时发声 | 不混入其它程序音频 | 已接进程回环 API，本机系统版本低于 20348 |

## 画面、运镜与素材

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [VIS-01](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L27) | P1 | 通过 | 两次邻近点击及远端点击，末尾返回全景 | 自动聚焦可连贯跟随，末次点击有效 | 原版 Swift 计算相邻点击合组、远端新镜头，核对平移方向、倍率和末帧 |
| [VIS-02](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L27) | P1 | 通过 | 在缩放轨选中自动片段，修改或删除单个 | 其余自动片段保持不变 | 两组自动镜头中的第一组改为 2.25 倍后删除，第二组起点不变 |
| [VIS-03](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L27) | P1 | 待测 | 手动设置画面四角焦点及 1.6 倍缩放 | 预览与导出聚焦一致，不露出画框外区域 |  |
| [VIS-04](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L27) | P1 | 通过 | 选择叠加视频作为缩放对象 | 只放大叠加视频，主轨保持原样 | 叠加层中心色块放大三倍，主轨无镜头且对照像素不变 |
| [VIS-05](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L27) | P1 | 待测 | 设置 3D 旋转与透视，叠加缓慢推进 | 入场、停留、出场连续且导出一致 |  |
| [VIS-06](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L27) | P1 | 待测 | 在两个源的切点前后跟踪指针 | 不提前看到后一个源的指针，不跨源错误跟随 |  |
| [VIS-07](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 切换光标样式、大小、颜色、静止隐藏 | 无双指针，普通移动和隐藏后恢复正常 | 静止后隐藏，箭头、隐藏和圆点三种画面像素有差异 |
| [VIS-08](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 分别导出涟漪、微闪、光晕、双环和关闭 | 点击位置与真实点击重合，关闭后无特效 | 同一次点击取样，四种点击效果及关闭生成五个不同的画面 |
| [VIS-09](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 通过 | 切换固定画布比例和分辨率 | 尺寸为偶数，横屏 1920×1080，竖屏 2160×3840 | aspect ratios remain even |
| [VIS-10](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 待测 | 输入 5 比 4 自定比例后保存重开 | 预览与导出均保持 5 比 4 |  |
| [VIS-11](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 待测 | 裁掉左右边缘后缩放并拖动遮挡 | 坐标跟随真实素材，导出无越界或拉伸 |  |
| [VIS-12](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 部分 | 调整边距、圆角、阴影、描边 | 画布上四项独立可调，导出一致 | 已接入边框，待逐项导出验证 |
| [VIS-13](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 部分 | 选图片、网格、壁纸、视频和动态流光背景 | 支持相应参数和循环播放 | 已接图案、动态渐变、图片和视频，系统壁纸浏览未对齐 |
| [VIS-14](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 部分 | 切换窗口、浏览器、手机、平板样机 | 横竖向取景及边框与原版对照 | Windows 各设备外框已绘制，缺 Mac 真机对照 |
| [VIS-15](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 待测 | 保存个人场景预设后跨工程套用 | 样式复用，不覆盖新素材 |  |
| [VIS-16](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L42) | P1 | 部分 | 开场动画中调整顺序、延迟与持续时间 | 各元素按配置独立出现 | 当前仅少量固定开场 |
| [VIS-17](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L52) | P1 | 待测 | 加入贴图、旋转、淡入淡出、裁剪片段 | 预览与导出的首尾位置、透明度一致 |  |
| [VIS-18](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L52) | P1 | 部分 | 调整画中画蒙版、叠放顺序和倍速 | 圆形与圆角可选，可置于相机上方或下方 | 已接入圆形、矩形、图层与倍速，待联合验证 |
| [VIS-19](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L52) | P1 | 部分 | 拖动同屏对象对齐，按 Alt 临时取消 | 中心与等距辅助线正确且不进成片 | 等距提示未接 |
| [VIS-20](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L52) | P1 | 通过 | 收藏素材并在另一个工程复用 | 复制独立副本，移走旧工程后仍可打开 | 跨工程收藏保存后移走原工程，第二工程可独立重开两份素材 |
| [VIS-21](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L52) | P1 | 待测 | 导入 1 秒透明 HTML 标题，抽查前中后帧 | 标题按时出现，透明区下方底图仍可见 |  |
| [VIS-22](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L52) | P1 | 部分 | 在时间线上重新编辑 HTML 参数，拖动或隐藏文字 | 属性改变后自动重渲染，能撤销 |  |
| [VIS-23](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L52) | P0 | 通过 | 动效测试页尝试外部加载和弹窗 | 不联网、不弹窗，关窗释放渲染资源 | 动效模板请求外部地址和新窗口均被禁用，页面无 Node 或宿主桥，关闭后窗口数复原 |

## 字幕、智能剪辑

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [SUB-01](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L38) | P1 | 通过 | 导入带 BOM 和 CRLF 的中英双行 SRT 再导出 | 文字和区间保留，超长尾句裁到片尾 | SRT handles UTF-8 BOM, CRLF and bilingual text |
| [SUB-02](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L38) | P1 | 部分 | 在字幕空轨新增并调整字体、字号、颜色、位置 | 时间与样式实时更新，导出不越界 | 字体已接入，待逐帧导出验证 |
| [SUB-03](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L38) | P1 | 通过 | 用本机合成普通话生成带时间码字幕 | 返回可编辑文字，逐句对照，标注测试音源 | Windows 生成的普通话测试句已在听写结果中命中 |
| [SUB-04](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L38) | P0 | 通过 | 检测停顿后取消或只勾一处并撤销 | 未勾选内容不变化，撤销恢复所有轨 | 输入两个测试停顿区间，取消不变，只删第二处，撤销还原全部轨道 |
| [SUB-05](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L38) | P1 | 待授权 | 用已登录的 Codex 生成双语字幕建议 | 确认前不写入，应用后一键撤销 | 真实调用可能计费 |
| [SUB-06](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L38) | P1 | 待授权 | 用 Claude Code 校对两条字幕 | 应用后时间码保持，异常时工程不变 |  |
| [SUB-07](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L38) | P1 | 部分 | 接入 Antigravity CLI 并选择模型 | 能完成并撤销一轮编辑 | 实现本机 CLI 及模型字段，未调用真实服务 |
| [SUB-08](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L38) | P1 | 缺失 | 让助手生成包装动效、音效并配音 | 渲染与声音可在时间线独立调整 |  |
| [SUB-09](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L69) | P0 | 通过 | 传入越界、混合剪切和失效字幕建议 | 拒绝无效建议，不改原工程 | rejects stale subtitles, invalid intervals and mixed cut proposals |
| [SUB-10](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L69) | P0 | 通过 | 建立 MCP 本机连接、查询、关闭、再查询 | 开启前和关闭后不能访问，会话内可读工程摘要 | 本地命名管道真实读取当前工程时长，关闭后拒绝查询 |
| [SUB-11](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L69) | P1 | 部分 | AI 建议生成期间手工编辑再尝试应用 | 失效建议不能静默覆盖用户新修改 | 已有版本检查，缺完整多轮历史 |

## 导出与兼容性

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [OUT-01](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L58) | P0 | 通过 | 从独立包导出 1080p H.264 30 帧测试窗口 | 解码无错，尺寸、时长、帧数及运动正常 | H.264 1920×1080 30 fps，88 帧全部解码 / H.264 1920×1080 30 fps，88 帧全部解码 |
| [OUT-02](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L58) | P0 | 通过 | 导出带测试音的 HEVC 文件 | 视频 HEVC，音轨 AAC，完整解码无错 | HEVC + AAC，120 帧，完整解码 |
| [OUT-03](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L58) | P0 | 通过 | 导出仅音频 M4A | 只有 AAC 且非静音，长度在一帧误差内 | 仅 AAC，4.010667 秒，合成测试音 RMS 0.100 |
| [OUT-04](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L58) | P1 | 通过 | 同一动态项目导出三档画质 | 码率、画面和体积可区分，时长相同 | 三档 H.264 实测码率 6282 / 8438 / 9978 kbps，均 120 帧 |
| [OUT-05](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L58) | P1 | 通过 | 使用 4K 60 FPS 导出动态测试片 | 3840×2160、60 FPS，帧数和音轨符合工程 | 测试图放大合成到 3840×2160，60 FPS，解码 240 帧及 AAC |
| [OUT-06](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L58) | P0 | 通过 | 导出期间取消后重新导出 | 临时文件已清，无死锁，第二次正常 | 中途取消后临时文件清空，重试导出 120 帧可完整解码 |
| [OUT-07](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L58) | P0 | 通过 | 解码字幕边界前后帧，比较预览与导出 | 无提前、滞后或越界，文字内容一致 | 底部字幕像素在预览和导出均仅出现于第 12–26 帧，逐帧对照 60 帧 |
| [OUT-08](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L58) | P1 | 通过 | 长片运行到 30 分钟并定位结束帧 | 记录内存峰值、编码错误及音画漂移 | 30 分钟 320×180 测试片，54000 帧，完整解码，尾段可读。音视频轨长度差 0 ms，进程组工作集采样峰值 798 MiB，导出耗时 104 s |
| [OUT-09](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L58) | P0 | 通过 | 模拟写满磁盘后重试到可写目录 | 旧文件未受损，已生成部分可清理，重试成功 | simulated ENOSPC on promotion discards staging and permits retry |
| [OUT-10](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L58) | P1 | 待设备 | Windows 11 与其他 GPU 解压运行 | 启动、录制、重开和导出均能完成 |  |
| [OUT-11](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L58) | P0 | 通过 | 全新路径解压发布包，不依赖源码目录运行 | 录制条、主程序、Swift 规划器和导出可独立工作 | 新路径运行，完成录制、运镜、剪辑、导出、重开 / 新路径运行，完成录制、运镜、剪辑、导出、重开 |

## 设置、界面及发布

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [UI-01](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L5) | P1 | 待测 | 三栏中切换素材、字幕、AI 和选中对象 | 检查器跟随选择，不丢未提交编辑 |  |
| [UI-02](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L62) | P1 | 通过 | 首次运行按引导设置必要权限 | 可跳过可选权限且能再次进入 | 首次打开、跳过并重开引导，摄像头和麦克风默认关闭 |
| [UI-03](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L62) | P1 | 部分 | 切换中英文、重启后检查长标签 | 界面与设置完整切换，无截断 |  |
| [UI-04](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L62) | P1 | 待测 | 浅色、深色与最小窗口切换 | 所有操作可达、焦点和选中态清晰 |  |
| [UI-05](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L62) | P1 | 部分 | 更改默认位置、录制设备、预览及导出参数后重启 | 各项新建工程默认值正确 |  |
| [UI-06](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L62) | P1 | 部分 | 在设置里查看安装状态、模型、权限和更新 | 遵守用户选择，未经同意不安装或联网 |  |
| [UI-07](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Resources/Agent/DogSC-Guide.md#L62) | P1 | 待测 | 切换录制、编辑、保存和关闭时恢复布局 | 重开后面板宽度与原会话一致 |  |
| [UI-08](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/docs/design-system.md) | P1 | 部分 | 启用减少动画，用键盘导航和读屏检查 | 动画可关闭、控件均有名称，焦点顺序合理 |  |
| [UI-09](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/docs/design-system.md) | P1 | 待测 | 连续快速切换页签并快速反向拖动 | 状态不丢失，记录预览实际显示与未确认帧 |  |
| [PUB-01](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/docs/design-system.md) | P0 | 通过 | 检查打包物、源码和上游声明 | 保留许可与作者，排除日志、个人录屏、密钥及账号信息 | 核对原作者许可、字体、运行库与第三方声明，程序和源码逐文件摘要一致，未包含录音、工程、凭证、日志或测试目录 |
| [PUB-02](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/docs/design-system.md) | P0 | 待测 | 对照同版 Mac 与 Windows 的同一工程与录制流程 | 逐项附上两端证据，记录全部未解决差异 |  |
| [PUB-03](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/docs/design-system.md) | P0 | 待测 | 对照交付清单与视频脚本、标题和链接 | 宣传发生在移植完成后，功能、模型、耗时和下载链接均有证据 |  |

## 快捷键与手势

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [KEY-01](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L24) | P1 | 通过 | 聚焦编辑器，操作 空格 | 播放 / 暂停 | 空格播放后再次按键暂停，读数保持 |
| [KEY-02](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L25) | P1 | 通过 | 聚焦编辑器，操作 ← / → | 向前 / 向后移动 1 帧 | 双向单帧定位，30 fps |
| [KEY-03](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L26) | P1 | 通过 | 聚焦编辑器，操作 Shift + ← / → | 向前 / 向后移动 5 帧 | Shift + 方向键双向五帧 |
| [KEY-04](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L27) | P1 | 通过 | 聚焦编辑器，操作 悬停时间线 | 预览所指帧，不移动播放头 | 时间线悬停出现缩略预览，播放头保持原位 |
| [KEY-05](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L28) | P1 | 通过 | 聚焦编辑器，操作 拖动总览条 | 快速定位播放头与可视范围 | 总览条拖至末尾后播放头与可视范围一起移动 |
| [KEY-06](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L29) | P1 | 通过 | 聚焦编辑器，操作 滚轮 / 捏合 | 以指针为锚缩放时间线 | Ctrl 滚轮缩放后指针下时间偏差小于画布的 0.5% |
| [KEY-07](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L32) | P1 | 通过 | 聚焦编辑器，操作 S | 在播放头分割选中动画；未选动画时分割主片段 | S 分割主轨或选中效果，文本框输入 sqwd 未触发剪辑 |
| [KEY-08](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L33) | P1 | 通过 | 聚焦编辑器，操作 Q | 修剪动画起点；未选动画时波纹删除前段 | Q 裁前段，撤销还原 |
| [KEY-09](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L34) | P1 | 通过 | 聚焦编辑器，操作 W | 修剪动画终点；未选动画时波纹删除后段 | W 裁后段，撤销还原 |
| [KEY-10](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L35) | P1 | 通过 | 聚焦编辑器，操作 D / Delete | 删除当前选中项 | D 和 Delete 删除后均可撤销 |
| [KEY-11](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L36) | P1 | 通过 | 聚焦编辑器，操作 Shift+ / Ctrl+ 点击主片段 | 连续选择 / 增减选择主片段 | Shift 连选，Ctrl 取消单段选择 |
| [KEY-12](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L37) | P1 | 通过 | 聚焦编辑器，操作 Alt+ 点击主片段 | 在点击处直接切分 | Alt 点击主轨中点分割 |
| [KEY-13](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L38) | P1 | 通过 | 聚焦编辑器，操作 悬停剪切缝 | 合并或还原该处剪切 | 点击切缝合并相邻同源片段 |
| [KEY-14](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L41) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+C / Ctrl+V | 复制效果片段 / 在鼠标所指位置粘贴副本 | Ctrl C 复制效果，Ctrl V 在指针所指的 66% 位置粘贴 |
| [KEY-15](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L42) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+Shift+V | 向选中的同类组件粘贴属性，保留位置与时长 | 仅复制俯仰等属性，片段位置和长度都保留 |
| [KEY-16](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L43) | P1 | 通过 | 聚焦编辑器，操作 拖动缩放轨空白 | 创建缩放片段 | 拖动缩放轨创建片段 |
| [KEY-17](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L44) | P1 | 通过 | 聚焦编辑器，操作 拖动运动轨空白 | 创建屏幕 3D / 摄像运动 | 拖动运动轨创建屏幕 3D |
| [KEY-18](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L45) | P1 | 待测 | 聚焦编辑器，操作 双击同步轨空白 | 添加摄像头同步点 | 同时在文本输入框内复测，不能误触时间线 |
| [KEY-19](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L48) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+Z | 撤销 | 撤销分割，2 段回到 1 段 |
| [KEY-20](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L49) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+Shift+Z | 重做 | 重做分割，1 段恢复 2 段 |
| [KEY-21](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L50) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+O | 打开项目 | Ctrl O 选取已保存工程，两个主片段重开并复位播放头 |
| [KEY-22](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L51) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+E | 导出成片 | Ctrl E 打开导出面板 |
| [KEY-23](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L52) | P1 | 通过 | 聚焦编辑器，操作 Alt+X | 导出选中的主片段范围 | Alt X 只导出所选约 3 秒片段 |
| [KEY-24](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L53) | P1 | 通过 | 聚焦编辑器，操作 Alt+Ctrl+L | 显示 / 隐藏素材面板 | Ctrl Alt L 切换素材面板 |
| [KEY-25](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L54) | P1 | 通过 | 聚焦编辑器，操作 Alt+Ctrl+I | 导入录屏项目 | 导入另一份双片段工程，保留四段、总长 12 秒 |
| [KEY-26](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L55) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+/ | 快捷键速查 | Ctrl / 速查窗口，Esc 关闭 |
| [KEY-27](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L56) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+K | 让 AI 修改… | Ctrl K 切换到 AI 输入框，没有调用外部服务 |
| [KEY-28](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L57) | P1 | 通过 | 聚焦编辑器，操作 Ctrl+[ | 返回全片设置 | Ctrl [ 返回全片检查器 |
| [KEY-29](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L58) | P1 | 待测 | 聚焦编辑器，操作 Ctrl+V（画布） | 粘贴剪贴板图片为贴图 | 同时在文本输入框内复测，不能误触时间线 |
| [KEY-30](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L59) | P1 | 通过 | 聚焦编辑器，操作 双击分栏柄 | 恢复面板默认尺寸 | 拖宽左栏并双击分栏柄，恢复初始宽度 |
| [KEY-31](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCApp/Editor/Shell/EditorShortcutCheatsheet.swift#L60) | P1 | 通过 | 聚焦编辑器，操作 Esc | 取消裁切 / 中止时间线拖动 | Esc 中止时间线拖动，片段恢复原位置 |

## MCP 工具

| 编号及原版出处 | 级别 | 状态 | 操作 | 验收条件 | 证据或差异 |
|---|---|---|---|---|---|
| [MCP-01](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L100) | P1 | 通过 | 在测试工程调用 project_summary | 核对标题、时长、播放头与对象数 | read title, duration, playhead, and counts |
| [MCP-02](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L105) | P1 | 通过 | 在测试工程调用 media_list | 按工程与种类过滤，核对素材和缺失状态 | 通过本地会话分别筛选视频与图片，核对名称及数量 |
| [MCP-03](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L111) | P1 | 待测 | 在测试工程调用 media_import | 导入独立副本，移走外部原件后仍可用 | 已注册，尚未逐项对照参数与返回值 |
| [MCP-04](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L118) | P1 | 待测 | 在测试工程调用 image_download | 下载许可测试图并校验内容类型 | 已注册，尚未逐项对照参数与返回值 |
| [MCP-05](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L125) | P1 | 待测 | 在测试工程调用 sound_download | 下载授权测试声并校验时长 | 已注册，尚未逐项对照参数与返回值 |
| [MCP-06](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L132) | P1 | 通过 | 在测试工程调用 timeline_add_audio | 指定起点加入音轨并核对波形 | attach project audio with authored volume and start |
| [MCP-07](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L146) | P1 | 通过 | 在测试工程调用 timeline_add_video | 加入叠加视频并核对时间与层级 | attach a masked video above camera at a normalized position |
| [MCP-08](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L163) | P1 | 通过 | 在测试工程调用 subtitles_get | 读取字幕 ID、双语文本、起止时间 | read bilingual cue text, ID and timing |
| [MCP-09](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L168) | P1 | 通过 | 在测试工程调用 subtitles_update_text | 按 ID 改文本，不变时间，拒绝过期版本 | apply text only, retain timing, reject stale updates |
| [MCP-10](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L181) | P1 | 通过 | 在测试工程调用 subtitles_set | 批量替换并撤销，非法时间整体拒绝 | replacement is atomic and invalid intervals are rejected |
| [MCP-11](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L194) | P1 | 通过 | 在测试工程调用 subtitles_style | 修改字号、字色并核对预览 | 校验字幕字号、底距、透明度到 Windows 预览设置的映射 |
| [MCP-12](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L205) | P1 | 待测 | 在测试工程调用 template_read | 按名称查看模板字段，目录外文件拒绝 | 已注册，尚未逐项对照参数与返回值 |
| [MCP-13](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L211) | P1 | 待测 | 在测试工程调用 html_create | 从受控模板创建独立动效 | 已注册，尚未逐项对照参数与返回值 |
| [MCP-14](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L237) | P1 | 待测 | 在测试工程调用 html_update | 编辑字段，时间与其他对象不变 | 已注册，尚未逐项对照参数与返回值 |
| [MCP-15](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L244) | P1 | 待测 | 在测试工程调用 html_preview | 取开始、中点和结束帧并核对像素 | 已注册，尚未逐项对照参数与返回值 |
| [MCP-16](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L251) | P1 | 通过 | 在测试工程调用 sound_create | 生成短提示音并验证解码 | real Swift sound engine writes deterministic 48kHz stereo PCM |
| [MCP-17](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L263) | P1 | 待测 | 在测试工程调用 timeline_insert_black | 插入黑场，核对后续对象移动 | 已注册，尚未逐项对照参数与返回值 |
| [MCP-18](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L270) | P1 | 通过 | 在测试工程调用 timeline_get | 对照主轨、效果、时间及关联 ID | inspect all timeline IDs, markers and output positions |
| [MCP-19](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L275) | P1 | 通过 | 在测试工程调用 timeline_inspect | 用两个 ID 过滤，未知 ID 无结果 | inspect two objects and filter unknown IDs |
| [MCP-20](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L281) | P1 | 通过 | 在测试工程调用 timeline_update | 同批修改后一次撤销，拒绝无效字段 | multi-object proposal is isolated and invalid fields fail |
| [MCP-21](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L294) | P1 | 通过 | 在测试工程调用 timeline_add_sticker | 用项目图像添加贴图并校验位置 | insert a project sticker, bounds and opacity preserved |
| [MCP-22](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L309) | P1 | 待测 | 在测试工程调用 timeline_cut | 确认前不执行，确认后受影响轨道正确前移 | 已注册，尚未逐项对照参数与返回值 |
| [MCP-23](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L334) | P1 | 通过 | 在测试工程调用 timeline_remove | 按 ID 删除，只影响指定对象 | remove specific object only and reject an unknown ID |
| [MCP-24](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L341) | P1 | 通过 | 在测试工程调用 pointer_events | 按区间读取点击并与记录对时 | pointer interval uses the output timeline and event filters |
| [MCP-25](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L351) | P1 | 通过 | 在测试工程调用 zoom_add | 设置起止、倍率和焦点，对照实际镜头 | 确认前工程未变，确认后真实 Swift 规划器生成两倍缩放 |
| [MCP-26](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L366) | P1 | 通过 | 在测试工程调用 motion3d_add | 核对入场、透视和出场 | 真实编辑器接收区间和三轴角度，画面变化另有合成测试 |
| [MCP-27](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L383) | P1 | 通过 | 在测试工程调用 highlight_add | 创建柔化，逐帧确认区域 | 真实会话写入柔化区域，遮挡边界由 EDIT-05 和 EDIT-07 验证 |
| [MCP-28](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L399) | P1 | 通过 | 在测试工程调用 settings_get | 对照画布、音频、光标和输出设置 | read project capture and render settings |
| [MCP-29](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L404) | P1 | 通过 | 在测试工程调用 settings_set | 批量修改偏好，越界值拒绝 | reject invalid ranges and do not partially apply |
| [MCP-30](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L411) | P1 | 通过 | 在测试工程调用 app_help | 回答可用的 Windows 操作路径，不虚构命令 | provide real Windows keyboard actions |
| [MCP-31](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L417) | P1 | 待测 | 在测试工程调用 canvas_snapshot | 核对指定时间的图片及像素尺寸 | 已注册，尚未逐项对照参数与返回值 |
| [MCP-32](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L423) | P1 | 待测 | 在测试工程调用 audio_transcribe | 本地测试音生成带时间码听写 | 已注册，尚未逐项对照参数与返回值 |
| [MCP-33](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L429) | P1 | 待测 | 在测试工程调用 audio_analyze_edits | 检测受控录音中的已知停顿 | 已注册，尚未逐项对照参数与返回值 |
| [MCP-34](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L442) | P1 | 通过 | 在测试工程调用 subtitles_set_from_words | 按已识别词分组，时间不重叠 | group timed words and reject stale analyses |
| [MCP-35](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L464) | P1 | 通过 | 在测试工程调用 subtitles_align_to_speech | 校准偏移字幕，保留人工校对文字 | align to speech without replacing corrected text |
| [MCP-36](https://github.com/laogou717/dogsc/blob/532241918aa390b93f94ccc7608ec8f4ce234999/Sources/DogSCAgentProtocol/AgentToolCatalog.swift#L470) | P1 | 待测 | 在测试工程调用 audio_export | 按选定范围输出声音，检查采样率和时长 | 已注册，尚未逐项对照参数与返回值 |
