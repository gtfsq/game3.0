@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo   字轨 · 以字为刃
echo   正在起本地服务 http://127.0.0.1:5188/
echo   关掉这个窗口就会停止服务。
echo.
start "" http://127.0.0.1:5188/
node tools/serve.mjs
pause
