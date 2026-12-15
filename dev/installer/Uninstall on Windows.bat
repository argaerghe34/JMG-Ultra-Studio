@echo off
rem JMG Ultra Studio - removes the panel from Premiere Pro. Settings and analysis results stay in
rem %APPDATA%\JMG Ultra Studio (delete that folder too if you want them gone).
set "DEST=%APPDATA%\Adobe\CEP\extensions\JMGUltraStudio"
rem a development link (dev\win\link-dev.ps1) is removed with dev\win\unlink-dev.ps1, never deleted from here
dir /AL /B "%APPDATA%\Adobe\CEP\extensions" 2>nul | findstr /X /I /C:"JMGUltraStudio" >nul && ( echo This is a development link - run dev\win\unlink-dev.ps1 instead. & pause & exit /b 1 )
if exist "%DEST%\.git" ( echo This is a development copy - remove it by hand. & pause & exit /b 1 )
if exist "%DEST%" ( rmdir /S /Q "%DEST%" & echo JMG Ultra Studio has been removed. Restart Premiere Pro. ) else ( echo JMG Ultra Studio isn't installed. )
pause
