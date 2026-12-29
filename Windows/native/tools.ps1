$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)
swiftc -module-name DogUtilities -O -whole-module-optimization -parse-as-library -swift-version 6 ../Sources/DogSCApp/Agent/SoundSynth.swift ../Sources/DogSCAgentProtocol/AgentToolCatalog.swift ../Sources/DogSCApp/MediaEngine/MotionSoundPalette.swift native/Utilities.swift -o bin/DogUtilities.exe
if($LASTEXITCODE){throw 'Swift utilities failed'}
