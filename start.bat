@echo off
title 自动签到机器人 - 启动器
cd /d %~dp0

echo ========================================
echo     自动签到机器人 启动中...
echo ========================================
echo.

:: 1. 检查 Node.js
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [错误] 未检测到 Node.js，请先安装 Node.js。
    echo 下载地址: https://nodejs.org/
    pause
    exit /b 1
)
echo [√] Node.js 已安装

:: 2. 检查依赖
if not exist "node_modules\" (
    echo [提示] 正在自动安装依赖，请稍候...
    call npm install
    if %errorlevel% neq 0 (
        echo [错误] 依赖安装失败，请检查网络后重试。
        pause
        exit /b 1
    )
    echo [√] 依赖安装完成
) else (
    echo [√] 依赖已存在
)

:: 3. 检查配置文件
if not exist "config.json" (
    echo [提示] 未检测到配置文件，请在网页中填写后保存。
) else (
    echo [√] 配置文件已存在
)

:: 4. 启动服务（后台运行）
echo [启动] 正在启动本地服务...
start /min node server.js

:: 等待服务启动
timeout /t 2 /nobreak >nul

:: 5. 打开浏览器
echo [启动] 正在打开配置页面...
start http://localhost:3000

echo.
echo 服务已启动，浏览器将自动打开配置页面。
echo 关闭此窗口不会停止服务，如需停止请关闭 Node.js 进程或重启电脑。
echo.
pause