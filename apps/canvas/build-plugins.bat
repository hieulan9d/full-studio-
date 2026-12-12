@echo off
setlocal enabledelayedexpansion
rem Build tat ca plugin canvas (export, html, markdown, svg, panorama, sticky-note, director-desk) va canvas-agent.
rem Chay nhieu lan duoc: plugin nao da co file .js trong app\web\public\plugins\ se duoc bo qua.
cd /d "%~dp0"

set "BUILT=0"
set "SDK_READY=0"

for %%P in (export html markdown svg panorama sticky-note director-desk) do (
    if not exist "app\web\public\plugins\%%P.js" (
        if "!SDK_READY!"=="0" (
            echo Dang cai dat plugin SDK...
            call npm --prefix app\plugins\canvas\sdk install || exit /b 1
            set "SDK_READY=1"
        )
        echo Dang build plugin %%P...
        if "%%P"=="director-desk" (
            call npm --prefix app\plugins\canvas\%%P install --legacy-peer-deps || exit /b 1
        ) else (
            call npm --prefix app\plugins\canvas\%%P install || exit /b 1
        )
        call npm --prefix app\plugins\canvas\%%P run build || exit /b 1
        set "BUILT=1"
    )
)

if not exist "app\canvas-agent\dist\index.js" (
    echo Dang build canvas-agent...
    call npm --prefix app\canvas-agent install || exit /b 1
    call npm --prefix app\canvas-agent run build || exit /b 1
)

if "%BUILT%"=="1" (
    rem web\dist chua co plugin moi: xoa de app.bat build lai ban web
    if exist app\web\dist rmdir /s /q app\web\dist
)

exit /b 0
