@echo off
chcp 65001 >nul
title DocAssist - lancement
cd /d "%~dp0"

echo.
echo  === DocAssist ===
echo.

if not exist "backend\venv\Scripts\python.exe" (
    echo  [ERREUR] Environnement Python introuvable : backend\venv
    echo  Creez-le avec : python -m venv backend\venv ^&^& backend\venv\Scripts\pip install -r backend\requirements.txt
    pause
    exit /b 1
)

if not exist "backend\.env" (
    echo  [ATTENTION] backend\.env est absent : l'API ne demarrera pas sans ses cles.
)

if not exist "frontend\node_modules" (
    echo  Installation des dependances du frontend...
    pushd frontend
    call npm install
    popd
)

echo  Demarrage de l'API     : http://localhost:8000  (docs : /docs)
start "DocAssist - Backend" cmd /k "cd /d "%~dp0backend" && venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000"

echo  Demarrage du frontend  : http://localhost:5173
start "DocAssist - Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"

rem Leave both servers a few seconds to start, then open the app.
timeout /t 6 /nobreak >nul
start "" http://localhost:5173

echo.
echo  Les deux serveurs tournent dans leurs propres fenetres.
echo  Fermez ces fenetres (ou Ctrl+C dedans) pour les arreter.
echo.
timeout /t 4 >nul
