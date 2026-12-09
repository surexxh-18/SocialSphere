@echo off
setlocal
cd /d "%~dp0"

echo ==================================================
echo   CircleConnect - Offline LAN Messaging Launcher
echo ==================================================
echo.

powershell -NoProfile -Command "$ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.PrefixOrigin -ne 'WellKnown' -and $_.IPAddress -notlike '169.254.*' } | Select-Object -ExpandProperty IPAddress; if ($ips) { foreach ($ip in $ips) { Write-Host ('  LAN URL (Android / Friends): http://' + $ip + ':3000') } } else { Write-Host '  No active Wi-Fi/Hotspot IPv4 address detected.' }"
echo   Local URL (This Laptop):     http://localhost:3000
echo.

powershell -NoProfile -Command "try { $r = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/health' -TimeoutSec 2; if ($r.status -eq 'ok') { exit 0 } else { exit 1 } } catch { exit 1 }"
if %errorlevel% equ 0 (
    echo CircleConnect is already running. Opening browser...
    start "" "http://localhost:3000"
    echo.
    pause
    exit /b 0
)

powershell -NoProfile -Command "$c = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue; if ($c) { exit 0 } else { exit 1 }"
if %errorlevel% equ 0 (
    echo [ERROR] Port 3000 is already in use by another program.
    echo Close that program or change PORT in backend\.env, then try again.
    echo.
    pause
    exit /b 1
)

echo Starting CircleConnect server...
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for ($i=0; $i -lt 30; $i++) { Start-Sleep -Milliseconds 500; try { $r = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/health' -TimeoutSec 1; if ($r.status -eq 'ok') { Start-Process 'http://localhost:3000'; break } } catch {} }"

call npm start
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] CircleConnect server exited with code %errorlevel%.
    pause
    exit /b %errorlevel%
)

pause

