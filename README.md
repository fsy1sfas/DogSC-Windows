# DogSC Windows

**神烦老狗 [DogSC](https://github.com/laogou717/dogsc) 的非官方 Windows 移植，测试版。** Windows 分支由 [fsy1sfas](https://github.com/fsy1sfas) 使用 AI 辅助开发。与 macOS 原版存在功能差异，本分支自行维护和发布。

**[下载 Windows x64 · Beta 2](https://github.com/fsy1sfas/DogSC-Windows/releases/download/windows-0.1.0-beta.2/DogSC-Windows-0.1.0-beta.2-x64.zip)** · [B 站实测视频（Beta 1）](https://www.bilibili.com/video/BV13JUWztEiQ/) · [全部版本和校验文件](https://github.com/fsy1sfas/DogSC-Windows/releases) · [逐项验收](Windows/CHECKLIST.md) · [使用与构建](Windows/README.md) · [已知限制](Windows/PORTING.md) · [Mac 原版文档](README.macOS.md)

![Windows 版编辑器实录，北岬灯塔演示工程](docs/images/windows-editor.png)

画面是自制的[海风日历](Windows/tests/showcase.html)，由测试脚本切换昼夜并提供点击轨迹。录制、自动运镜、字幕、时间线预览与导出均由 Windows 版运行。

## Beta 2

在第一版的基础上增加本机旁白、标题动效、素材对齐线和遮挡框四角调整，修复了侧栏宽度恢复、跨素材光标和音频偏移等问题。仅面向 Windows 桌面。

## 先试一段 10 秒录屏

1. 在 Releases 里选带 **x64.zip** 的 Windows 包，全部解压后运行 **DogSC-Windows.exe**。开发者未做代码签名。
2. 滚动切换到「窗口」，点红色按钮选择来源。首次建议选 H.264 和 30 FPS。点几下窗口内的按钮。
3. 结束后按回车进入编辑。拖动时间线检查自动缩放，在右栏调倍率、边距和光标。按 Ctrl + E 导出 MP4。

录制前检查通知与声音来源。项目包含原始素材、指针数据及文字，分享前请检查要发送的文件和遮挡位置。

## 从原版复用了哪些部分

直接编译 [RecorderCore](Sources/RecorderCore) 的 55 个 Swift 文件，保留原版运镜规划、时间线命令、帧调度和工程校验。Windows 使用 [Windows Graphics Capture 与 D3D11](Windows/native/capture.cpp) 捕获画面，配合本机音频、Electron 编辑器和 WebCodecs 导出。更多细节见[测试方法与缺陷记录](Windows/checks/README.md)。

本仓库保留神烦老狗的 [MIT 许可](LICENSE) 和[字体许可](Resources/Fonts/README.md)。需要 macOS 版，请前往[原项目下载](https://github.com/laogou717/dogsc/releases)。Windows 版问题请提交到[本分支的 Issues](https://github.com/fsy1sfas/DogSC-Windows/issues)。
