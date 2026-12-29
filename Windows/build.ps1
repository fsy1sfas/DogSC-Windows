param([string]$RuntimePath,[switch]$UseBuilt)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
if (!(Test-Path node_modules\electron\install.js)) { npm ci --no-audit --no-fund; if($LASTEXITCODE){throw "npm ci failed"} }
if (!(Test-Path node_modules\electron\dist\electron.exe)) {node node_modules\electron\install.js; if($LASTEXITCODE){throw 'Electron setup failed'}}
if (!$UseBuilt) {
 & .\native\compile.cmd
 if ($LASTEXITCODE) {throw 'Capture build failed'}
 & .\native\speech.ps1
 & .\native\tools.ps1
 if (!$RuntimePath) {
  $paths=(swiftc -print-target-info|Out-String|ConvertFrom-Json).paths.runtimeLibraryPaths
  $RuntimePath=$paths|Where-Object {Test-Path (Join-Path $_ 'swiftCore.dll') -PathType Leaf} |Select-Object -First 1
 }
 if(!$RuntimePath){throw 'Pass -RuntimePath with the directory containing the x64 Swift runtime DLL files.'}
 & .\native\planner.ps1 -RuntimePath $RuntimePath
}
foreach ($name in 'DogCapture.exe','DogUtilities.exe','DogSpeech.exe','DogPlanner.exe','swiftCore.dll','Foundation.dll'){ if(!(Test-Path "bin\$name")){throw "Missing $name"}}
npm test
if($LASTEXITCODE){throw 'Regression tests failed'}
$version=(Get-Content package.json -Raw |ConvertFrom-Json).version
$stage=Join-Path $PSScriptRoot ('dist\DogSC-Windows-'+$version+'-'+(Get-Date -Format 'yyyyMMdd-HHmmss'))
$root=Join-Path $stage 'resources\app'
$dest=Join-Path $root 'Windows'
New-Item -ItemType Directory -Path $stage | Out-Null
Get-ChildItem -LiteralPath node_modules\electron\dist | Copy-Item -Destination $stage -Recurse
Rename-Item -LiteralPath (Join-Path $stage 'electron.exe') -NewName 'DogSC-Windows.exe'
New-Item -ItemType Directory -Path $dest,"$dest\bin","$root\Resources","$dest\node_modules\lucide\dist\umd","$dest\node_modules\mediabunny\dist\bundles" | Out-Null
Copy-Item -LiteralPath '..\LICENSE' -Destination "$root\LICENSE"
Copy-Item -LiteralPath '..\LICENSE' -Destination "$stage\DogSC-LICENSE.txt"
Copy-Item -LiteralPath 'RELEASE-0.4.3.md' -Destination "$stage\RELEASE-0.4.3.md"
Copy-Item -LiteralPath 'PORTING.md' -Destination "$stage\PORTING.md"
Copy-Item -LiteralPath '..\Resources\AppIconMaster.png' -Destination "$root\Resources"
Copy-Item -LiteralPath '..\Resources\Fonts' -Destination "$root\Resources" -Recurse
New-Item -Type Directory -Path "$root\Resources\Support\Soundtrack" -Force | Out-Null
Copy-Item -LiteralPath '..\Resources\Support\Soundtrack\FeltKeys.pcm','..\Resources\Support\Soundtrack\Interaction' -Destination "$root\Resources\Support\Soundtrack" -Recurse
Copy-Item -LiteralPath 'ui','notices','mcp-tools.json' -Destination $dest -Recurse
Get-ChildItem -Path '*.cjs' | Copy-Item -Destination $dest
Get-ChildItem -Path 'bin\*.exe','bin\*.dll' | Copy-Item -Destination "$dest\bin"
Copy-Item node_modules\lucide\dist\umd\lucide.min.js "$dest\node_modules\lucide\dist\umd"
Copy-Item node_modules\mediabunny\dist\bundles\mediabunny.min.mjs "$dest\node_modules\mediabunny\dist\bundles"
Copy-Item node_modules\mediabunny\src "$dest\node_modules\mediabunny" -Recurse
foreach($pkg in 'lucide','mediabunny'){Copy-Item "node_modules\$pkg\LICENSE" "$dest\node_modules\$pkg"}
Copy-Item -LiteralPath '快速上手.txt' -Destination "$stage\快速上手.txt"
Copy-Item -LiteralPath 'README.md' -Destination "$stage\Windows-README.md"
$pkg=Get-Content package.json -Raw|ConvertFrom-Json
$pkg.main='Windows/main.cjs'
[IO.File]::WriteAllText("$root\package.json",($pkg|ConvertTo-Json -Depth 4),[Text.UTF8Encoding]::new($false))
node native/package.mjs "$stage"
if($LASTEXITCODE){throw 'Windows resource packaging failed'}
[IO.File]::WriteAllText("$PSScriptRoot\build\last.txt",$stage)
Write-Output $stage
