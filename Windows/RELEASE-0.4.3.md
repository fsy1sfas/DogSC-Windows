# DogSC Windows 0.4.3 Beta 2

神烦老狗 [DogSC v0.4.3](https://github.com/laogou717/dogsc/tree/f57b46968b81fbf4bed287fe6e5ee68eb65639bc) 的非官方 Windows 移植。沿用原作者的 [MIT 许可](https://github.com/laogou717/dogsc/blob/v0.4.3/LICENSE)，保留上游署名。

## 安装

下载 **DogSC-Windows-0.4.3-beta.2-x64.zip**。用 SHA256SUMS.txt 核对后，完整解压到新目录并运行 DogSC-Windows.exe。建议先备份工程，保留[上一个版本](https://github.com/fsy1sfas/DogSC-Windows/releases/tag/windows-0.4.3-beta.1)。测试包未签名。面向 Windows 10 22H2 及 Windows 11 x64，要求 D3D11 视频处理和 Windows 媒体组件。Windows 11 和其他显卡仍待复测。

## 改进

- 录制、暂停、恢复和意外关闭的提示更明确。按显示器的实际工作区裁切任务栏。录制条切换紧凑模式时保持排除捕获。
- 声音支持更多采样格式，修复双轨漂移。指定麦克风或输出设备断开时保留选择；离开仅录指定应用的模式时不自动录制整个系统。
- 多选后可成组剪切和复制。修复吸附位置、剪辑台隐藏时的播放时钟、窄窗口布局和切换视频背景后留下旧画面等问题。
- 更新窗口、浏览器、手机和平板样机。支持标题、地址栏文字、工具栏高度和内外圆角。对照上游 Swift 引擎检查了 108 组样机布局。
- 优化中英文切换、可访问性名称、键盘选中片段和分栏宽度控制。

## 验证范围

本机通过私有 WinRT 合成画面测试 Windows Graphics Capture、H.264 / HEVC、30 / 60 FPS、裁切、暂停、标记、复用与导出。ProRes 422 母版需 FFmpeg。双轨声音用合成音频包测试，未录制用户麦克风、系统声音或个人桌面。模拟覆盖不替代实际多屏、可见窗口、实体设备、外部 AI 服务和 Mac 真机对照。仅支持 Windows 电脑端，无 iOS 设备直连。

[逐项验收](https://github.com/fsy1sfas/DogSC-Windows/blob/main/Windows/CHECKLIST.md) · [功能差异](https://github.com/fsy1sfas/DogSC-Windows/blob/main/Windows/PORTING.md) · [反馈问题](https://github.com/fsy1sfas/DogSC-Windows/issues)
