$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)
$ref="${env:ProgramFiles(x86)}\Reference Assemblies\Microsoft\Framework\.NETFramework\v4.8"
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /optimize+ /codepage:65001 /target:exe /out:bin\DogSpeech.exe "/r:$ref\System.Speech.dll" /r:System.Web.Extensions.dll native\Speech.cs
if($LASTEXITCODE){throw 'Speech build failed'}
