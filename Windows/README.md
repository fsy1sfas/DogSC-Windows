# DogSC Windows

**神烦老狗 [DogSC](https://github.com/laogou717/dogsc) 的非官方 Windows 移植，开发中。** 维护者为 [fsy1sfas](https://github.com/fsy1sfas)。Mac 原作者没有参与本分支的发布或背书。上游源代码版权归神烦老狗，保留完整的 [MIT 许可](../LICENSE)。Windows 部分使用 AI 辅助开发。

目标是让一段录屏在 Windows 上完成录制、剪辑、运镜和本地导出。这个分支直接编译原版的 66 个 RecorderCore Swift 文件，并复用原版音效合成器和工具描述。窗口采集使用 C++、Windows Graphics Capture、D3D11 和 Media Foundation。编辑工作区使用 Electron，渲染和导出使用 Canvas、WebGL、WebCodecs 和 Mediabunny。详细差异见 [移植进度](PORTING.md)。

[0.4.3 测试版说明](RELEASE-0.4.3.md) · [验收清单](CHECKLIST.md)

## 运行

Windows 10 22H2 或 Windows 11，x64，需有支持 D3D11 视频处理的显卡、Windows 媒体组件和 .NET Framework 4.8。HEVC 可用性取决于本机解码器和编码器。首次建议用 H.264 录制并导出短片确认。

解压完整的 Windows 开发包，在文件夹中打开 **DogSC-Windows.exe**。不要单独复制 EXE。开发包未经代码签名。

**自动聚焦**　在录制条左下角或编辑器顶部单击「自动聚焦」，即可关闭或恢复点击放大。右侧「开场与运镜」的勾选框同步变化。初次使用时，新工程默认开启，已有工程沿用原设置。第一次切换后，程序会记住当前 Windows 用户的选择，并将它应用到新旧工程。手动缩放和鼠标轨迹都会保留。切换后可以直接重新导出。

录制采用 H.264 时将分段写入，异常退出后可将完整片段恢复到副本，未写完的尾段可能丢失。HEVC 使用常规 MP4 写入，不承诺中断恢复。可选 ProRes 模式需要 PATH 中的 FFmpeg，从同一份 NV12 采集数据生成 ProRes 422 MOV 母版和 H.264 编辑副本。母版只含视频，声音在独立轨。输入仍为 8 位 4:2:0。

1. 在录制条上点按或滚动切换来源，再点蓝色圆环按钮进入选择窗口。系统音频和麦克风默认关闭。屏幕模式可能录入通知或其他程序，系统音频会录入默认输出设备上其他应用的声音。
2. 点击开始录制。按 Ctrl + Alt + M 做标记，Ctrl + Alt + P 暂停或继续，Ctrl + Alt + S 结束。窗口尺寸改变时，画面按比例放入首次捕获的构图。
3. 工程默认在系统“视频”目录下的 DogSC 文件夹。原始画面、分离的声音、区域内指针事件与工程数据都可能包含敏感内容。导出前请检查首尾和遮挡效果，分享时只发送需要的成片。
4. 在完成卡上按回车进入编辑，按 Esc 保留项目并返回。删除刚录制的项目有 5 秒撤销时间。按空格播放，Ctrl + B 分割，Delete 波纹删除，Ctrl + Z 撤销，Ctrl + S 保存。右侧设置画布、光标、开场和运镜。通过“添加”插入缩放、聚光、文字等片段。选中后可以拖动时间范围，在画布上移动效果中心。
5. 在“字幕”导入 SRT，或用 Windows 本机听写生成初稿。识别质量依赖安装的语音语言和声音清晰度。检测停顿会先列出候选，确认后才删除。
6. 点击右上角“导出”，选择 MP4 或仅声音的 M4A。Mac 工程副本功能仍在实验阶段，请保留原件。用“打开工程”选择 .dogscwin 文件夹中的 Windows.json。

可为系统声和麦克风选择输出与输入设备。限定单个应用声音需要系统提供[应用进程回环采集](https://learn.microsoft.com/en-us/windows/win32/api/audioclientactivationparams/ne-audioclientactivationparams-audioclient_activation_type)。本分支面向 Windows 电脑。录制来源为显示器、窗口、选区和相机。本地编辑无需账号。仅在主动使用 AI 面板并发送时，才会调用你本机已经登录的 CLI 处理指令和文本时间线。该服务可能联网并计费。不发送视频或音频文件。请自行核对 CLI 权限、服务条款和字幕中的敏感信息。

标题和配音可从 AI 面板直接在本地创建。生成后会得到独立的动画标题、Swift 合成提示音和 Windows 语音片段。发布时请根据所用素材和平台规则标注合成内容。

## 从源码构建

准备 Node.js 22.12+、Visual Studio 2022 C++ x64 工具、Windows 11 SDK 10.0.26100、.NET Framework 4.8 开发包以及 [Swift 6.4.4 x64](https://www.swift.org/install/windows/)。进入 Windows 目录执行以下 PowerShell 命令。

```powershell
npm ci
node node_modules/electron/install.js
.\build.ps1
npm start
```

若 Swift 安装在自定义位置，请把包含 swiftCore.dll 等运行库的文件夹传给 build.ps1 的 -RuntimePath。打包目录写入 build/last.txt。已编译的本机模块可以通过 `.\build.ps1 -UseBuilt` 重新打包。

`npm test` 覆盖时间线、真实 Swift 规划器与工程交换。执行 `node node_modules/electron/cli.js . --qa` 会打开一个独立动画窗口进行录制、剪辑、导出集成测试。该测试不使用你的桌面、麦克风、摄像头或 AI 服务，只录测试进程创建的窗口。测试结果留在 Windows/qa，禁止提交个人录屏、工程、凭证和日志。

## 第三方组件

上游提交 [f57b469](https://github.com/laogou717/dogsc/tree/f57b46918aa390b93f94ccc7608ec8f4ce234999)。[阿里巴巴普惠体](../Resources/Fonts/README.md) 仅随应用供界面排版，保留原始许可。Electron 及其 Chromium 组件随包附带许可。Lucide 的许可在 node_modules/lucide。Mediabunny 1.66.8 根据 MPL-2.0 使用，随包提供源文件及许可证，亦可从 [npm](https://www.npmjs.com/package/mediabunny/v/1.66.8) 获取。Swift 运行库见 [许可](notices/Swift-LICENSE.txt)。

## 本机接口与动效

外部 MCP 连接按工程临时开启。开启的客户端能读取当前工程的素材名称、时间线、设置和字幕等信息。仅把配置交给可信的本机工具。修改建议在编辑器内审阅。画面快照另行确认。HTML 模板保留在工程内用于再次调整参数，首次导入或重新打开模板需由用户确认，渲染窗口禁用网络。素材导入使用选择器，远程素材只允许确认后的公共 HTTPS 直链，导出由用户选择目标位置。详细支持范围见 [验收表](CHECKLIST.md)。


## 测试依据

[验收清单](https://github.com/fsy1sfas/DogSC-Windows/blob/main/Windows/CHECKLIST.md) 将源码与合成素材验证、真机验证和仍缺失的功能分开记录。Mac 工程由原版 Swift 模型生成并校验，尚未在独立 Mac 上完成往返实测。设备与外部服务的可用性以本机环境为准。
