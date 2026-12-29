# DogSC Windows 0.4.3 Beta 1

神烦老狗 [DogSC v0.4.3](https://github.com/laogou717/dogsc/tree/f57b46968b81fbf4bed287fe6e5ee68eb65639bc) 的非官方 Windows 移植。原作者保留版权，沿用 [MIT 许可](https://github.com/laogou717/dogsc/blob/v0.4.3/LICENSE)。此包面向 Windows 10 22H2 和 Windows 11 的 x64 电脑，未做代码签名。多屏、不同显卡、实体音频设备及 Windows 11 仍需实机复测。

## 下载与升级

下载 **DogSC-Windows-0.4.3-beta.1-x64.zip**，与 SHA256SUMS.txt 对照校验。完整解压到新目录后运行 DogSC-Windows.exe。保留旧版本和原始工程，建议先用工程副本试剪。若需要回退，可继续使用 [Beta 2](https://github.com/fsy1sfas/DogSC-Windows/releases/tag/windows-0.1.0-beta.2)。

## 这次可以做什么

- 使用蓝白录制条、左侧素材栏、双语字幕编辑、批量选择和可自定义的快捷键。剪辑台左下角可唤出补录窗口。
- 从时间尺向下框选。Ctrl+C 复制后，用 Ctrl+Alt+V 或 Ctrl+Shift+V 勾选属性。双击时间尺添加标记，Alt 拖出范围，双击命名。
- 按素材入出点添加视频和声音。从播放头补录旁白。试听四种打字声、三种点击声、两组运镜音效。
- 独立调整片段裁切，按全片、片段、标记范围或单个镜头设置景深、暗角和六种镜头质感。新工程光标默认为 1.3 倍。
- 右键片段或范围预渲染，标尺下方变绿表示就绪。HTML 动效可在后台生成。H.264 导出保留已完成区块并显示复用比例，缓存容量可调。HEVC 与纯音频直接导出。
- 切换来源时重新计算指针与运镜，调整快放后的播放时钟、摄像头同步和暂停续录。加入标记、口播剪切预览和画面对照工具。
- 在设置中选择是否自动检查更新。确认后下载并校验 ZIP，手动解压。不会替换正在运行的旧版。

## 注意

键盘提示默认关闭，按输入光标活动估计打字，只识别 Ctrl+C、V、X、A、Z、S，不保存输入文字。可能漏报或误报。录屏前请自行关闭不要入镜的第三方浮窗。工程和缓存可能包含原始画面。助手查看原始帧需要另行授权，原始帧没有遮挡。

此版仍是 Windows 测试版。macOS 工程交换、光影渲染、第三方浮窗排除、硬件同步和外部 AI 服务存在差异；不包含 iOS 设备直连。已用合成工程核对，不代表完整的 Mac 真机对照。

[逐项验收](https://github.com/fsy1sfas/DogSC-Windows/blob/main/Windows/CHECKLIST.md) · [功能差异](https://github.com/fsy1sfas/DogSC-Windows/blob/main/Windows/PORTING.md) · [反馈问题](https://github.com/fsy1sfas/DogSC-Windows/issues)
