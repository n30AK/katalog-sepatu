@echo off
REM Build APK pribadi SEPATUKITA (Windows) — butuh JDK 17 + Android Studio/SDK
cd /d %~dp0
call gradlew.bat assembleDebug
if errorlevel 1 ( echo BUILD GAGAL & pause & exit /b 1 )
copy /Y app\build\outputs\apk\debug\app-debug.apk ..\SEPATUKITA.apk
echo.
echo SELESAI! File SEPATUKITA.apk ada di folder utama repo.
echo Kirim ke HP lalu ketuk untuk install (izinkan "install dari sumber tidak dikenal").
pause
