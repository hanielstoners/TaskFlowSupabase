@echo off
cd /d "%~dp0"
where git >nul 2>nul
if errorlevel 1 (
  echo Git is not installed. Get it from https://git-scm.com/download/win , install it, then run this again.
  goto end
)
set CODE=
for /f %%i in ('curl -s -o nul -w "%%{http_code}" https://github.com/hanielstoners/TaskFlowSupabase') do set CODE=%%i
if not "%CODE%"=="200" goto push
echo.
echo WARNING: your GitHub repository is PUBLIC.
echo Your tasks in database.json would be visible to everyone on the internet.
echo To make it private: GitHub, your repository, Settings, Danger Zone, Change visibility.
echo.
set /p GO=Type YES to push anyway, or just press Enter to cancel: 
if /i not "%GO%"=="YES" goto end
:push
echo Saving and pushing TaskFlow, including database.json...
git add -A
git commit -m "Update TaskFlow code and data"
git remote remove origin >nul 2>nul
git remote add origin https://github.com/hanielstoners/TaskFlowSupabase.git
git branch -M main
git push -u origin main
echo.
echo If a sign-in window appeared, log in to GitHub there and the push will finish.
:end
echo.
echo Press any key to close this window.
pause >nul
