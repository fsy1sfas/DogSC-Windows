# DogSC Windows · 自动运镜录屏

录一遍操作，让镜头跟着鼠标点击放大细节。录完可以调节缩放、剪掉停顿、加字幕，最后导出 MP4。

**[下载 Beta 2 · Windows x64 ZIP](https://github.com/fsy1sfas/DogSC-Windows/releases/download/windows-0.1.0-beta.2/DogSC-Windows-0.1.0-beta.2-x64.zip)**　·　[看 1 分 50 秒实测](https://www.bilibili.com/video/BV13JUWztEiQ/)　·　[版本记录与校验文件](https://github.com/fsy1sfas/DogSC-Windows/releases)

神烦老狗 [DogSC](https://github.com/laogou717/dogsc) 的非官方 Windows 移植版，由 [fsy1sfas](https://github.com/fsy1sfas) 使用 AI 辅助开发和维护。仍在测试中，与 macOS 原版有[功能差异](Windows/PORTING.md)。

[![相同点击轨迹，先关闭再开启自动运镜。点击查看完整演示](docs/images/auto-zoom.gif)](https://www.bilibili.com/video/BV13JUWztEiQ/)

*先看右上角的「星夜」，再看左下角的声音开关。演示来自 Windows Beta 1，自制[海风日历](Windows/tests/showcase.html)用脚本模拟点击，录制和运镜由软件完成。*

## 第一次录屏

**系统要求**　Windows 10 22H2 或 Windows 11，64 位 x64，支持 D3D11 视频处理，需 Windows 媒体组件和 .NET Framework 4.8。测试包未签名，请核对下载来源。

1. **解压**　把 ZIP 完整解压到一个文件夹，打开 `DogSC-Windows.exe`。不用安装开发工具。
2. **试录**　在录制条选「窗口」，点红色按钮选择来源。先用 H.264、30 FPS，录 10 秒，点几处相距较远的按钮。
3. **剪辑**　按 `Ctrl + Alt + S` 停止，回车进入编辑器。按空格预览，在时间线上调整缩放时间和倍率。
4. **导出**　按 `Ctrl + E` 导出 MP4。分享前检查通知、声音和遮挡区域，工程文件还包含原始素材和鼠标轨迹。

![Windows 编辑器，画面、缩放轨道及右侧参数栏](docs/images/windows-editor.png)

## Beta 2 有哪些变化

可以在本机生成旁白和动态标题。拖动遮挡框的四角就能调节范围，移动素材时会出现对齐线。此版还修复了侧栏宽度恢复、跨素材光标显示和音频偏移问题。

已在 Windows 10 测试窗口录制与导出。多屏混合缩放、部分音视频设备和长时间高分辨率录制仍需验证。重要操作先试录，并保留原始文件。

[使用与构建](Windows/README.md)　·　[逐项验收](Windows/CHECKLIST.md)　·　[已知限制](Windows/PORTING.md)　·　[反馈 Windows 问题](https://github.com/fsy1sfas/DogSC-Windows/issues)

## 上游与许可

直接编译神烦老狗 [RecorderCore](Sources/RecorderCore) 的 55 个 Swift 文件，沿用原版运镜规划、时间线命令、帧调度和工程校验。Windows 端使用 [Windows Graphics Capture 与 D3D11](Windows/native/capture.cpp) 捕获画面，由 Electron 提供编辑界面，使用 WebCodecs 导出。

[上游 MIT 许可](LICENSE)　·　[字体许可](Resources/Fonts/README.md)　·　[macOS 原版文档](README.macOS.md)　·　[下载 Mac 版](https://github.com/laogou717/dogsc/releases)　·　[测试记录](Windows/checks/README.md)

**English** · An unofficial Windows port of DogSC. Record a window, follow clicks with automatic zoom, edit the timeline and export MP4. [Download the unsigned x64 beta](https://github.com/fsy1sfas/DogSC-Windows/releases/download/windows-0.1.0-beta.2/DogSC-Windows-0.1.0-beta.2-x64.zip), extract the entire archive and run `DogSC-Windows.exe`.
