@echo off
chcp 65001 >nul
cd /d "%~dp0"
title GAME AI VIET HOA - PORTABLE PRO
where powershell.exe >nul 2>nul
if errorlevel 1 (
  echo Khong tim thay Windows PowerShell. Ung dung yeu cau Windows 10/11 co PowerShell 5.1.
  pause
  exit /b 1
)
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
if errorlevel 1 (
  echo.
  echo Ung dung dung do co loi. Hay doc thong bao trong cua so nay.
  pause
)
