@echo off
setlocal
title Opening xQc AI Game Studio...
cd /d "%~dp0studio-template" || exit /b 1
node -e "const [major]=process.versions.node.split('.').map(Number);process.exit(major>=20 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 20 or newer before starting Studio.
  pause
  exit /b 1
)
if not exist "node_modules\vite\bin\vite.js" (
  echo Installing Studio dependencies once...
  call npm ci --no-audit --no-fund
  if errorlevel 1 (
    call npm install --no-audit --no-fund
    if errorlevel 1 (
      pause
      exit /b 1
    )
  )
)
node -e "fetch('http://127.0.0.1:5173/api/health',{redirect:'error',signal:AbortSignal.timeout(1500)}).then(r=>process.exit(r.ok?0:1)).catch(()=>fetch('http://127.0.0.1:5173/',{redirect:'error',signal:AbortSignal.timeout(1500)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1)))" >nul 2>&1
if not errorlevel 1 (
  if /i "%BROWSER%"=="none" exit /b 0
  start "" "http://127.0.0.1:5173/"
  exit /b 0
)
call npm run dev -- --open
if errorlevel 1 pause
