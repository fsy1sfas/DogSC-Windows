param([string]$RuntimePath)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)
if(!(Test-Path bin)){New-Item -ItemType Directory bin | Out-Null}
$src=Get-ChildItem ..\Sources\RecorderCore\*.swift | ForEach-Object { '..\Sources\RecorderCore\'+$_.Name }
swiftc -package-name DogSC -module-name DogSCWindows -whole-module-optimization -O -parse-as-library -swift-version 6 -Xlinker bcrypt.lib -o bin\DogPlanner.exe $src native\Planner.swift native\WindowsHash.swift native\Timeline.swift
if($LASTEXITCODE){throw 'Swift build failed'}
if($RuntimePath){Get-ChildItem $RuntimePath -File -Filter '*.dll' | Copy-Item -Destination .\bin}
