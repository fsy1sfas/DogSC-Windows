# DogSC Windows · 自动运镜录屏

录一遍操作，让镜头跟着鼠标点击放大细节。录完可以调节缩放、剪掉停顿、加字幕，最后导出 MP4。

**[下载 0.4.3 Beta 4 · Windows x64 ZIP](https://github.com/fsy1sfas/DogSC-Windows/releases/download/windows-0.4.3-beta.4/DogSC-Windows-0.4.3-beta.4-x64.zip)**　·　[看早期版本实测](https://www.bilibili.com/video/BV13JUWztEiQ/)　·　[版本记录与校验文件](https://github.com/fsy1sfas/DogSC-Windows/releases)

神烦老狗 [DogSC](https://github.com/laogou717/dogsc) 的非官方 Windows 移植版，由 [fsy1sfas](https://github.com/fsy1sfas) 使用 AI 辅助开发和维护。仍在测试中，与 macOS 原版有[功能差异](Windows/PORTING.md)。

[![相同点击轨迹，先关闭再开启自动运镜。点击查看完整演示](docs/images/auto-zoom.gif)](https://www.bilibili.com/video/BV13JUWztEiQ/)

*先看右上角的「星夜」，再看左下角的声音开关。演示来自 Windows 0.1.0 Beta 1，自制[海风日历](Windows/tests/showcase.html)用脚本模拟点击，录制和运镜由软件完成。*

## 0.4.3 Beta 4 · 一键开关自动聚焦

**想让画面保持原比例？** 点录制条左下角的「自动聚焦」，切到灰色「关」。已经录完也可以在编辑器顶部切换，不用重录。想恢复跟随点击放大，再点一次切到蓝色「开」。

![录制条左下角的自动聚焦开关，当前为关](docs/images/windows-auto-zoom-switch.png)

- 录制条、编辑器顶部和右侧「开场与运镜」同步。第一次切换后，选择对当前 Windows 用户生效，重启、打开旧工程或新建工程时继续沿用。
- 手动添加的缩放和鼠标点击轨迹会保留。已导出的 MP4 需要从工程重新导出才会变化。
- [更新说明](Windows/RELEASE-0.4.3.md) · [开关与导出验证方法](Windows/checks/README.md) · [上一版 0.4.3 Beta 3](https://github.com/fsy1sfas/DogSC-Windows/releases/tag/windows-0.4.3-beta.3)

## 0.4.3 Beta 3 · H.264 录制与预览

感谢 [Auth3r 在 Issue #1 中的排查和临时补丁验证](https://github.com/fsy1sfas/DogSC-Windows/issues/1)。

- 录制时请求每秒一个关键帧和可变码率，降低部分硬件编码器产生超长关键帧间隔、大量填充数据的风险。若录屏文件仍异常大，可到设置的「新录制」里开启「H.264 兼容模式（软件编码）」，先试录 30 FPS。
- 拖动时间线时，等目标帧就绪再替换上一次合成画面。短暂显示「正在定位」时，画面仍属于前一位置。剪辑和遮挡检查请等定位完成。不会重写旧录屏，也不会把预览占位帧写入导出。
- 录制时减少一次整帧内存复制，补齐短时拥堵下的输出时钟。持续过载时提前结束，提示降低帧率。
- 本机使用 3840 × 2088、60 fps 合成画面录制 38.68 秒，最长关键帧间隔 1 秒，未检出 H.264 填充数据。另用人为构造的单关键帧文件测试预览，160 次跳转未见灰屏。反馈人的 RX 9070 仍待实机验证。
- 82 项单元测试通过。上一版已通过的 210 项均重新通过，仍有 16 项受限于真实设备、窗口或外部服务。
- [专项实测与适用范围](Windows/checks/ISSUE-1.md) · [上一版 0.4.3 Beta 2](https://github.com/fsy1sfas/DogSC-Windows/releases/tag/windows-0.4.3-beta.2)

## 0.4.3 Beta 2 更新回顾

[40 项补验记录](Windows/checks/FOLLOWUP.md) · [226 项完整清单](Windows/CHECKLIST.md)。Beta 2 在上一版的 186 项基础上新增通过 24 项，合计 210 项。其余 16 项保留实际设备、可见窗口或服务授权条件。Beta 2 的 78 项自动化单元测试均通过，按功能清单和单测分别计数。


- 录制窗口消失时给出原因。暂停后忽略队列里早于恢复时间的画面。选择隐藏任务栏时直接按显示器物理像素裁切，录制条收起时保持排除捕获。
- 修正长录制中两条声音轨道的缓慢漂移，新增 24 位、32 位 PCM 与多声道混音支持。指定设备断开后保留原选择，避免意外改录别的设备。
- 可成组复制、剪切、粘贴片段，保留各自的画布和音频关联。修正拖动吸附偏差和较窄窗口里添加按钮消失的问题。
- 调整六种样机的边框、工具栏与手机前置传感器。可设置浏览器地址或窗口标题。支持从系统壁纸目录选图，修复切换视频背景后预览停在旧画面的问题。
- 补齐中英文标签、键盘焦点和无障碍名称。设置里可减少动画。

本版在 Windows 10 x64 上测试。录制验收采用独立的 Windows 合成画面，经过 WGC、D3D11 和媒体编码器；模拟输入不代表真实桌面、物理设备或付费服务。完整数据与剩余限制见[逐项验收](Windows/CHECKLIST.md)和[本轮测试说明](Windows/checks/README.md)。

## 第一次录屏

**系统要求**　Windows 10 22H2 或 Windows 11，64 位 x64，支持 D3D11 视频处理，需 Windows 媒体组件和 .NET Framework 4.8。测试包未签名，请核对下载来源。

1. **解压**　把 ZIP 完整解压到一个文件夹，打开 `DogSC-Windows.exe`。不用安装开发工具。
2. **试录**　在录制条选「窗口」，点蓝色圆环按钮选择来源。先用 H.264、30 FPS，录 10 秒，点几处相距较远的按钮。
3. **剪辑**　按 `Ctrl + Alt + S` 停止，回车进入编辑器。按空格预览，在时间线上调整缩放时间和倍率。
4. **导出**　按 `Ctrl + E` 导出 MP4。分享前检查通知、声音和遮挡区域，工程文件还包含原始素材和鼠标轨迹。

![Windows 0.4.3 Beta 4 编辑器，顶部自动聚焦开关、字幕、预览和运镜时间线](docs/images/windows-editor-043.png)

## 0.4.3 功能与操作

本次跟进上游 [DogSC v0.4.3](https://github.com/laogou717/dogsc/releases/tag/v0.4.3)，包含 0.4.0 到 0.4.3 的桌面更新。Windows 分支沿用独立的测试版编号。已下载旧版的用户可以将新包解压到另一个目录，原工程先备份再打开。

| 想做什么 | Windows 上怎么用 |
| --- | --- |
| 关闭或恢复自动放大 | 点录制条左下角或编辑器顶部的「自动聚焦」，选择会保存在本机 |
| 选择录制模式 | 点录制条的上下箭头或滚动切换。点省略号调整帧率和倒计时。回看时可直接进剪辑台 |
| 标注需要修改的地方 | 双击时间尺添加标记。按住 Alt 拖出范围，双击命名。右键可以清除，Ctrl+Z 恢复 |
| 批量调整片段 | 从时间尺向下框选。Ctrl+C 复制，再按 Ctrl+Shift+V 或 Ctrl+Alt+V 勾选要粘贴的属性 |
| 调整画面 | 右栏可调景深、暗角、镜头质感。可给全片、片段、标记范围和单个镜头不同的效果 |
| 后补解说 | 点时间线话筒，从当前播放头录制旁白。切到声音面板，悬停试听交互音效，单击选用 |
| 让复杂片段更易预览 | 右键一个片段、多个片段或范围标记预渲染。时间尺下方的绿色表示已经准备好 |
| 再次导出 | H.264 会复用未变动的画面区块，显示实际复用比例；设置里可以限制容量或清理其他工程的缓存 |

**使用边界**　Windows 版采用独立的桌面界面、采集和渲染实现。无法保证与 macOS 原版逐帧一致。键盘提示默认关闭，以系统输入光标活动估计打字，支持六种 Ctrl 组合，不记录正文。不同应用会有漏报和误报。预览、导出缓存和原始工程可能包含未遮挡的画面。重要操作先试录，分享前核对成片。

[本次版本说明](Windows/RELEASE-0.4.3.md)　·　[0.4.3 Beta 1](https://github.com/fsy1sfas/DogSC-Windows/releases/tag/windows-0.4.3-beta.1)　·　[0.1.0 Beta 2](https://github.com/fsy1sfas/DogSC-Windows/releases/tag/windows-0.1.0-beta.2)　·　[0.1.0 Beta 1](https://github.com/fsy1sfas/DogSC-Windows/releases/tag/windows-0.1.0-beta.1)

[使用与构建](Windows/README.md)　·　[逐项验收](Windows/CHECKLIST.md)　·　[已知限制](Windows/PORTING.md)　·　[反馈 Windows 问题](https://github.com/fsy1sfas/DogSC-Windows/issues)

## 上游与许可

直接编译神烦老狗 [RecorderCore](Sources/RecorderCore) 的 66 个 Swift 文件，沿用原版运镜规划、时间线命令、帧调度和工程校验。Windows 端使用 [Windows Graphics Capture 与 D3D11](Windows/native/capture.cpp) 捕获画面，由 Electron 提供编辑界面，使用 WebCodecs 导出。

[上游 MIT 许可](LICENSE)　·　[字体许可](Resources/Fonts/README.md)　·　[macOS 原版文档](README.macOS.md)　·　[下载 Mac 版](https://github.com/laogou717/dogsc/releases)　·　[测试记录](Windows/checks/README.md)

**English** · An unofficial Windows port of DogSC. Record a window, edit the timeline and export MP4. Use the Auto zoom switch in the recorder or editor to follow clicks or keep the full frame. Your choice is remembered on this PC. [Download the unsigned x64 beta](https://github.com/fsy1sfas/DogSC-Windows/releases/download/windows-0.4.3-beta.4/DogSC-Windows-0.4.3-beta.4-x64.zip), extract the entire archive and run `DogSC-Windows.exe`.
