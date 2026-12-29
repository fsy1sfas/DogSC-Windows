@echo off
setlocal
cd /d "%~dp0.."
if not exist bin mkdir bin
if not exist build mkdir build
if not defined VCToolsInstallDir (
 for /f "usebackq tokens=*" %%p in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "vs=%%p"
)
if not defined VCToolsInstallDir call "%vs%\Common7\Tools\VsDevCmd.bat" -arch=x64 -host_arch=x64
if errorlevel 1 exit /b 1
if "%~1"=="audio-test" (
 cl /nologo /std:c++20 /O2 /MT /EHsc /utf-8 /permissive- /DUNICODE /D_UNICODE /DNOMINMAX /DWINRT_NO_SOURCE_LOCATION /Fo:build\audio-test.obj tests\audio-fixture.cpp /Fe:build\audio-test.exe /link windowsapp.lib ole32.lib user32.lib propsys.lib mmdevapi.lib
 if errorlevel 1 exit /b 1
 exit /b 0
)
if "%~1"=="fixture" (
 cl /nologo /std:c++20 /O2 /MT /EHsc /utf-8 /permissive- /DUNICODE /D_UNICODE /DNOMINMAX /DWINRT_NO_SOURCE_LOCATION /DDOGSC_VISUAL_FIXTURE /Fo:build\fixture.obj native\capture.cpp /Fe:build\visual-fixture.exe /link windowsapp.lib d3d11.lib mf.lib mfplat.lib mfuuid.lib mfreadwrite.lib ole32.lib user32.lib dwmapi.lib dxgi.lib winmm.lib propsys.lib mmdevapi.lib
 if errorlevel 1 exit /b 1
 exit /b 0
)
cl /nologo /std:c++20 /O2 /MT /EHsc /utf-8 /Fo:build\clocks.obj tests\clocks.cpp /Fe:build\clock-test.exe
if errorlevel 1 exit /b 1
build\clock-test.exe
if errorlevel 1 exit /b 1
cl /nologo /std:c++20 /O2 /MT /EHsc /utf-8 /permissive- /DUNICODE /D_UNICODE /DNOMINMAX /DWINRT_NO_SOURCE_LOCATION /Fo:build\capture.obj native\capture.cpp /Fe:bin\DogCapture.exe /link windowsapp.lib d3d11.lib mf.lib mfplat.lib mfuuid.lib mfreadwrite.lib ole32.lib user32.lib dwmapi.lib dxgi.lib winmm.lib propsys.lib mmdevapi.lib
exit /b %errorlevel%
