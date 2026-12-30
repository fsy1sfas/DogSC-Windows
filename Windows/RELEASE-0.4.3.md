# DogSC Windows 0.4.3 Beta 4

## 一键开关自动聚焦

- 点击录制条左下角或编辑器顶部的「自动聚焦」。灰色「关」停止跟随点击放大，蓝色「开」恢复自动运镜。右侧「开场与运镜」里的勾选框同步更新。
- 首次使用时，新工程默认开启，旧工程沿用原设置。首次切换后，当前 Windows 用户的选择会在重启后保留，对新录制和重新打开的工程都生效。
- 关掉自动聚焦后，原始录屏、鼠标轨迹和手动缩放都会保留。再次开启即可重新计算运镜。已导出的 MP4 需要重新导出才会改变。
- [测试方法](https://github.com/fsy1sfas/DogSC-Windows/tree/main/Windows/checks#beta-4-自动聚焦开关)包含开关同步、撤销与重做、原比例预览和导出像素检查。

## 沿用 Beta 3 的 H.264 与预览修复

感谢 [Auth3r](https://github.com/Auth3r) 在 [Issue #1](https://github.com/fsy1sfas/DogSC-Windows/issues/1) 提供实录数据、NAL 分析和预览补丁测试结果。

- H.264 录制请求约一秒的关键帧间隔与可变码率，支持时主动请求周期关键帧。录屏结束时检查异常分片和文件码率。
- 新增「设置 → 新录制 → H.264 兼容模式（软件编码）」。如显卡驱动仍有异常，可开启后以 30 FPS 试录。CPU 负载会增加。
- 拖动时间线、调整缩放时保留上一幅完整预览，合并积压的定位请求。导出独立解码。分享画布快照时，若目标帧未就绪会停止分享，避免发送旧画面。
- 减少录屏的内存复制。遇到短暂卡顿时保持输出时钟，持续过载时保留已录内容并提示。

## 使用说明

下载 **DogSC-Windows-0.4.3-beta.4-x64.zip**，核对 SHA256SUMS.txt，完整解压到新目录后打开 DogSC-Windows.exe。旧工程先备份再打开。保留[上一版 Beta 3](https://github.com/fsy1sfas/DogSC-Windows/releases/tag/windows-0.4.3-beta.3)以便回退。面向 Windows 10 22H2 与 Windows 11 x64，测试包未签名。要求 D3D11 视频处理和 Windows 媒体组件。

已有录制文件不会自动缩小。单关键帧旧录屏仍可能需要等待解码。「正在定位」消失后再确认遮挡与剪辑位置。原问题来自 AMD RX 9070，本机使用 RTX 4060，未验证同款 AMD 显卡。

[专项实测](https://github.com/fsy1sfas/DogSC-Windows/blob/main/Windows/checks/ISSUE-1.md) · [已知差异](https://github.com/fsy1sfas/DogSC-Windows/blob/main/Windows/PORTING.md) · [反馈问题](https://github.com/fsy1sfas/DogSC-Windows/issues)

本项目是神烦老狗 [DogSC v0.4.3](https://github.com/laogou717/dogsc/tree/v0.4.3) 的非官方 Windows 移植，保留 [MIT 许可](https://github.com/laogou717/dogsc/blob/v0.4.3/LICENSE)和作者署名。
