@echo off
setlocal
cd /d "%~dp0"
where dotnet >nul 2>nul
if errorlevel 1 (
  echo .NET 10 SDK is required only to BUILD the EXE.
  echo End users do NOT need .NET or Python when using the published ZIP.
  echo Install .NET 10 SDK from https://dotnet.microsoft.com/download/dotnet/10.0
  pause
  exit /b 1
)
dotnet publish Launcher\GameAIVietHoa.Launcher.csproj -c Release -r win-x64 --self-contained true -o publish
if errorlevel 1 (echo Build failed.& pause & exit /b 1)
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0BUILD_PORTABLE_PACKAGE.ps1"
if errorlevel 1 (echo Packaging failed.& pause & exit /b 1)
echo.
echo Created GameAIVietHoa_Portable_PRO_v1.3.8_win-x64.zip
pause
