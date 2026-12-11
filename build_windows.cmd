@echo off
setlocal

python -m PyInstaller --noconfirm --clean --onefile --windowed --name NoirStudio --add-data "index.html;." --add-data "styles.css;." --add-data "app.js;." --add-data "video-renderer.js;." app_launcher.py
if errorlevel 1 exit /b %errorlevel%

echo Executable created: dist\NoirStudio.exe
