@echo off
cd /d "%~dp0backend"
if not exist venv (python -m venv venv)
call venv\Scripts\activate
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py seed_demo
cd /d "%~dp0frontend"
call npm install
echo.
echo SETUP DONE. Now run start-backend.bat and start-frontend.bat (two separate windows).
pause
