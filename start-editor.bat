@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
    echo Node.js was not found. Install the LTS version from https://nodejs.org, then run this file again.
    pause
    exit /b 1
)

rem First run only: install the project packages (the live preview needs them).
if not exist "node_modules\astro\astro.js" (
    echo Installing the project packages. This only happens the first time and can take a few minutes...
    call :runpnpm install
    if errorlevel 1 (
        echo.
        echo The packages could not be installed. Check the message above, then run this file again.
        pause
        exit /b 1
    )
)

rem Open the editor in Firefox once it is ready (runs in the background).
set "EDITOR_URL=http://127.0.0.1:4322"
if defined EDITOR_PORT set "EDITOR_URL=http://127.0.0.1:%EDITOR_PORT%"
start "" /b powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0scripts\editor\open-editor.ps1" -Url "%EDITOR_URL%"

echo Starting the post editor. Keep this window open while you write.
node scripts/editor/server.mjs
if errorlevel 1 (
    echo.
    echo The editor stopped with an error. Check the message above.
    pause
)
exit /b 0

rem Uses pnpm if it is installed, otherwise downloads the pinned version with npx.
:runpnpm
where pnpm >nul 2>&1
if not errorlevel 1 (
    pnpm %*
) else (
    echo pnpm was not found, so it will be fetched with npx for this step.
    call npx --yes pnpm@9.14.4 %*
)
exit /b %errorlevel%
