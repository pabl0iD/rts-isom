@echo off
rem Gra z kolega przez internet: serwer gry + darmowy tunel Cloudflare
cd /d "%~dp0"
where node >nul 2>nul || (echo Zainstaluj najpierw Node.js LTS ze strony https://nodejs.org & pause & exit /b 1)
node tools\graj-z-kolega.mjs
pause
