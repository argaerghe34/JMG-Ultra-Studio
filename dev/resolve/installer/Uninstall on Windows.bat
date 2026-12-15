@echo off
setlocal EnableExtensions
rem JMG Ultra Studio - removes the plugin from DaVinci Resolve Studio. Settings and analysis results stay in
rem %APPDATA%\JMG Ultra Studio - shared with Premiere; delete that folder too if you want them gone.
set "DEST=%PROGRAMDATA%\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins\com.jmgphotography.ultrastudio"
if not exist "%DEST%" (
  echo JMG Ultra Studio isn't installed in Resolve.
  pause & exit /b 0
)
rem the development copy (dev\win\link-dev-resolve.ps1) holds junctions to the code: remove it with unlink-dev-resolve.ps1
if exist "%DEST%\.ultra-studio-dev" (
  echo This is the development copy - run dev\win\unlink-dev-resolve.ps1 instead.
  pause & exit /b 1
)
rmdir /S /Q "%DEST%" >nul 2>&1
if not exist "%DEST%" (
  echo JMG Ultra Studio has been removed from Resolve. Restart Resolve.
  pause & exit /b 0
)
net session >nul 2>&1
if errorlevel 1 (
  echo Windows needs your permission to remove it from Resolve's plugin folder. Click Yes in the window that opens.
  rem the path goes through the environment, so an apostrophe in it can't break the command
  set "SELF=%~f0"
  powershell -NoProfile -Command "try { Start-Process -FilePath $env:SELF -Verb RunAs -ErrorAction Stop; exit 0 } catch { exit 1 }"
  if errorlevel 1 (
    echo Windows didn't give permission, so it wasn't removed. Run this again and click Yes.
    pause & exit /b 1
  )
  exit /b 0
)
echo Couldn't remove it. Quit Resolve and try again.
pause & exit /b 1
