# DogSC Windows · 自动运镜录屏

录一遍操作，让镜头跟着鼠标点击放大细节。录完可以调节缩放、剪掉停顿、加字幕，最后导出 MP4。

**[下载 0.4.3 Beta 1 · Windows x64 ZIP](https://github.com/fsy1sfas/DogSC-Windows/releases/download/windows-0.4.3-beta.1/DogSC-Windows-0.4.3-beta.1-x64.zip)**　·　[看早期版本实测](https://www.bilibili.com/video/BV13JUWztEiQ/)　·　[版本记录与校验文件](https://github.com/fsy1sfas/DogSC-Windows/releases)

神烦老狗 [DogSC](https://github.com/laogou717/dogsc) 的非官方 Windows 移植版，由 [fsy1sfas](https://github.com/fsy1sfas) 使用 AI 辅助开发和维护。仍在测试中，与 macOS 原版有[功能差异](Windows/PORTING.md)。

[![相同点击轨迹，先关闭再开启自动运镜。点击查看完整演示](docs/images/auto-zoom.gif)](https://www.bilibili.com/video/BV13JUWztEiQ/)

*先看右上角的「星夜」，再看左下角的声音开关。演示来自 Windows Beta 1，自制[海风日历](Windows/tests/showcase.html)用脚本模拟点击，录制和运镜由软件完成。*

## 本轮实测

共 226 条验收记录，186 条通过，40 条仍待测试、部分完成或需要设备与授权。75 项自动化单元测试全部通过。安装包解压后，静默合成 89 帧测试片，保存、重开并导出，H.264 和 AAC 可完整解码。另一次 30 分钟 320×180 合成测试导出 54,000 帧，音视频轨时长差为 0 毫秒。

最后的静默测试中，Windows Graphics Capture 对隐藏或离屏测试窗口返回参数错误，旧版对照相同。此次没有完成新版普通可见窗口和整屏录制的端到端复测。正式录制前建议先在目标设备试录。详见[逐项验收](Windows/CHECKLIST.md)。

## 第一次录屏

**系统要求**　Windows 10 22H2 或 Windows 11，64 位 x64，支持 D3D11 视频处理，需 Windows 媒体组件和 .NET Framework 4.8。测试包未签名，请核对下载来源。

1. **解压**　把 ZIP 完整解压到一个文件夹，打开 `DogSC-Windows.exe`。不用安装开发工具。
2. **试录**　在录制条选「窗口」，点蓝色圆环按钮选择来源。先用 H.264、30 FPS，录 10 秒，点几处相距较远的按钮。
3. **剪辑**　按 `Ctrl + Alt + S` 停止，回车进入编辑器。按空格预览，在时间线上调整缩放时间和倍率。
4. **导出**　按 `Ctrl + E` 导出 MP4。分享前检查通知、声音和遮挡区域，工程文件还包含原始素材和鼠标轨迹。

![Windows 0.4.3 编辑器，双语字幕、预览、右侧样式与时间线](docs/images/windows-editor-043.png)

## Windows 0.4.3 Beta 1 有哪些变化

本次跟进上游 [DogSC v0.4.3](https://github.com/laogou717/dogsc/releases/tag/v0.4.3)，包含 0.4.0 到 0.4.3 的桌面更新。Windows 分支沿用独立的测试版编号。已下载旧版的用户可以将新包解压到另一个目录，原工程先备份再打开。

| 想做什么 | Windows 上怎么用 |
| --- | --- |
| 选择录制模式 | 点录制条的上下箭头或滚动切换。点省略号调整帧率和倒计时。回看时可直接进剪辑台 |
| 标注需要修改的地方 | 双击时间尺添加标记。按住 Alt 拖出范围，双击命名。右键可以清除，Ctrl+Z 恢复 |
| 批量调整片段 | 从时间尺向下框选。Ctrl+C 复制，再按 Ctrl+Shift+V 或 Ctrl+Alt+V 勾选要粘贴的属性 |
| 调整画面 | 右栏可调景深、暗角、镜头质感。可给全片、片段、标记范围和单个镜头不同的效果 |
| 后补解说 | 点时间线话筒，从当前播放头录制旁白。切到声音面板，悬停试听交互音效，单击选用 |
| 让复杂片段更易预览 | 右键一个片段、多个片段或范围标记预渲染。时间尺下方的绿色表示已经准备好 |
| 再次导出 | H.264 会复用未变动的画面区块，显示实际复用比例；设置里可以限制容量或清理其他工程的缓存 |

**使用边界**　Windows 版采用独立的桌面界面、采集和渲染实现。无法保证与 macOS 原版逐帧一致。键盘提示默认关闭，以系统输入光标活动估计打字，支持六种 Ctrl 组合，不记录正文。不同应用会有漏报和误报。预览、导出缓存和原始工程可能包含未遮挡的画面。重要操作先试录，分享前核对成片。

[本次版本说明](Windows/RELEASE-0.4.3.md)　·　[旧版 Beta 2](https://github.com/fsy1sfas/DogSC-Windows/releases/tag/windows-0.1.0-beta.2)　·　[旧版 Beta 1](https://github.com/fsy1sfas/DogSC-Windows/releases/tag/windows-0.1.0-beta.1)

[使用与构建](Windows/README.md)　·　[逐项验收](Windows/CHECKLIST.md)　·　[已知限制](Windows/PORTING.md)　·　[反馈 Windows 问题](https://github.com/fsy1sfas/DogSC-Windows/issues)

## 上游与许可

直接编译神烦老狗 [RecorderCore](Sources/RecorderCore) 的 66 个 Swift 文件，沿用原版运镜规划、时间线命令、帧调度和工程校验。Windows 端使用 [Windows Graphics Capture 与 D3D11](Windows/native/capture.cpp) 捕获画面，由 Electron 提供编辑界面，使用 WebCodecs 导出。

[上游 MIT 许可](LICENSE)　·　[字体许可](Resources/Fonts/README.md)　·　[macOS 原版文档](README.macOS.md)　·　[下载 Mac 版](https://github.com/laogou717/dogsc/releases)　·　[测试记录](Windows/checks/README.md)

**English** · An unofficial Windows port of DogSC. Record a window, follow clicks with automatic zoom, edit the timeline and export MP4. [Download the unsigned x64 beta](https://github.com/fsy1sfas/DogSC-Windows/releases/download/windows-0.4.3-beta.1/DogSC-Windows-0.4.3-beta.1-x64.zip), extract the entire archive and run `DogSC-Windows.exe`.
