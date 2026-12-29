$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path $PSScriptRoot -Parent)
$dest=Join-Path $pwd 'build\swift-check'
New-Item -ItemType Directory -Force -Path $dest |Out-Null
$core=Get-ChildItem ..\Sources\RecorderCore\*.swift | ForEach-Object FullName
swiftc -package-name DogSC -emit-module -parse-as-library -swift-version 6 -module-name RecorderCore -emit-module-path "$dest\RecorderCore.swiftmodule" $core native\WindowsHash.swift
if($LASTEXITCODE){throw 'RecorderCore module failed'}
swiftc -emit-module -parse-as-library -swift-version 6 -module-name DogSCAgentProtocol -emit-module-path "$dest\DogSCAgentProtocol.swiftmodule" ..\Sources\DogSCAgentProtocol\AgentToolCatalog.swift
if($LASTEXITCODE){throw 'Agent protocol failed'}
$all=Get-ChildItem ..\Sources\DogSCApp -Recurse -Filter '*.swift'
$files=@()
$stats=foreach($f in $all){
 $s=Get-Content -LiteralPath $f.FullName -Raw -Encoding UTF8
 $modules=@([regex]::Matches($s,'(?m)^(?:@\w+ )?import (\w+)')|ForEach-Object {$_.Groups[1].Value}|Sort-Object -Unique)
 $other=@($modules|Where-Object {$_ -notin @('Foundation','RecorderCore','DogSCAgentProtocol','Observation')})
 if(!$other.Count){$files+=$f.FullName}
 [pscustomobject]@{source=$f.Name;extraImports=($other -join ',')}
}
$stats|Export-Csv "$dest\imports.csv" -Encoding utf8
Write-Host "First pass: $($files.Count) of $($all.Count)"
for($pass=1;$pass -le 55 -and $files.Count -gt 0;$pass++){
 $out="$dest\batch$pass.log"
 swiftc -typecheck -whole-module-optimization -parse-as-library -swift-version 6 -I $dest -module-name DogSCApp $files *> $out
 if(!$LASTEXITCODE){break}
 $errors=Get-Content $out |ForEach-Object {if($_ -match '([^\\/]+\.swift):\d+:\d+: error:'){$Matches[1]}}|Sort-Object -Unique
 if(!$errors){Get-Content $out -First 12; throw 'typecheck failed'}
 $files=@($files|Where-Object {[IO.Path]::GetFileName($_) -notin $errors})
 Write-Host "$pass - $($errors.Count) with unresolved dependencies, $($files.Count) left"
}
if($LASTEXITCODE -ne 0){throw 'No passing set'}
$files|ForEach-Object {[IO.Path]::GetFileName($_)}|Sort-Object|Set-Content "$dest\typechecked.txt" -Encoding utf8
Get-Content "$dest\typechecked.txt"
