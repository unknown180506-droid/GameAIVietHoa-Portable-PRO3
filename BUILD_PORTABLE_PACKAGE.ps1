$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
Set-Location -LiteralPath $Root
$PublishExe = Join-Path $Root 'publish/GameAIVietHoa.exe'
$RequiredSource = @(
    'server.ps1',
    'www/index.html',
    'www/app.js',
    'www/styles.css',
    'Examples',
    'README.txt',
    'TRANSLATION_QA_RULES.md'
)
foreach ($Relative in $RequiredSource) {
    $Candidate = Join-Path $Root $Relative
    if (-not (Test-Path -LiteralPath $Candidate)) { throw "Thiếu thành phần bắt buộc: $Relative" }
}
if (-not (Test-Path -LiteralPath $PublishExe -PathType Leaf)) {
    throw "Không tìm thấy $PublishExe. Hãy chạy dotnet publish trước."
}
$ExeInfo = Get-Item -LiteralPath $PublishExe
if ($ExeInfo.Length -lt 5000000) {
    throw "EXE publish có kích thước bất thường: $($ExeInfo.Length) bytes. Không tạo ZIP."
}
$ExeStream = [IO.File]::OpenRead($PublishExe)
try {
    $Magic = New-Object byte[] 2
    if ($ExeStream.Read($Magic, 0, 2) -ne 2 -or $Magic[0] -ne 0x4D -or $Magic[1] -ne 0x5A) {
        throw 'Tệp publish không có chữ ký PE/MZ hợp lệ.'
    }
} finally { $ExeStream.Dispose() }

$Version = '1.3.8'
$FolderName = "GameAIVietHoa_Portable_PRO_v$Version"
$Dest = Join-Path $Root "release/$FolderName"
$Zip = Join-Path $Root "GameAIVietHoa_Portable_PRO_v${Version}_win-x64.zip"
if (Test-Path -LiteralPath $Dest) { Remove-Item -LiteralPath $Dest -Recurse -Force }
if (Test-Path -LiteralPath $Zip) { Remove-Item -LiteralPath $Zip -Force }
New-Item -ItemType Directory -Force -Path $Dest | Out-Null
Copy-Item (Join-Path $Root 'server.ps1') $Dest
Copy-Item (Join-Path $Root 'www') (Join-Path $Dest 'www') -Recurse
Copy-Item (Join-Path $Root 'Examples') (Join-Path $Dest 'Examples') -Recurse
$Docs = @(
    'README.txt','FREE_AI_CATALOG.md','VERSION.txt','BUILD_VALIDATION.txt',
    'TRANSLATION_QA_RULES.md','CHANGELOG_1.3.3.md','CHANGELOG_1.3.4.md',
    'CHANGELOG_1.3.5.md','CHANGELOG_1.3.6.md','CHANGELOG_1.3.7.md',
    'CHANGELOG_1.3.8.md','START_PORTABLE.bat'
)
foreach ($Doc in $Docs) {
    $Source = Join-Path $Root $Doc
    if (-not (Test-Path -LiteralPath $Source -PathType Leaf)) { throw "Thiếu tài liệu phát hành: $Doc" }
    Copy-Item -LiteralPath $Source -Destination $Dest
}
Copy-Item -LiteralPath $PublishExe -Destination (Join-Path $Dest 'GameAIVietHoa.exe')
$Hash = (Get-FileHash -LiteralPath (Join-Path $Dest 'GameAIVietHoa.exe') -Algorithm SHA256).Hash.ToLowerInvariant()
@(
    "Game AI Viet Hoa Portable PRO $Version",
    'Runtime: win-x64',
    'Framework: .NET 10 self-contained single-file launcher',
    "EXE SHA256: $Hash",
    "EXE bytes: $($ExeInfo.Length)",
    "Built UTC: $([DateTime]::UtcNow.ToString('o'))"
) | Set-Content -LiteralPath (Join-Path $Dest 'BUILD_MANIFEST.txt') -Encoding UTF8
Compress-Archive -Path $Dest -DestinationPath $Zip -CompressionLevel Optimal -Force
if (-not (Test-Path -LiteralPath $Zip -PathType Leaf)) { throw 'Không tạo được ZIP Portable.' }

Add-Type -AssemblyName System.IO.Compression.FileSystem
$Archive = [IO.Compression.ZipFile]::OpenRead($Zip)
try {
    $Entries = @($Archive.Entries | ForEach-Object { $_.FullName })
    $RequiredEntries = @(
        "$FolderName/GameAIVietHoa.exe",
        "$FolderName/server.ps1",
        "$FolderName/www/index.html",
        "$FolderName/www/app.js",
        "$FolderName/BUILD_MANIFEST.txt"
    )
    foreach ($Entry in $RequiredEntries) {
        if ($Entries -notcontains $Entry) { throw "ZIP thiếu thành phần bắt buộc: $Entry" }
    }
} finally { $Archive.Dispose() }
$ZipHash = (Get-FileHash -LiteralPath $Zip -Algorithm SHA256).Hash.ToLowerInvariant()
Write-Host "Đã tạo và xác minh: $Zip" -ForegroundColor Green
Write-Host "EXE SHA256: $Hash"
Write-Host "ZIP SHA256: $ZipHash"
Write-Host "EXE size: $($ExeInfo.Length) bytes"
