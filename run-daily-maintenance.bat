@echo off
cd /d "%~dp0backend"
call venv\Scripts\activate
if not exist logs mkdir logs
>>logs\maintenance.log echo ==== %date% %time% ====
python manage.py maintenance >>logs\maintenance.log 2>&1
set "result=%errorlevel%"
if not "%result%"=="0" >>logs\maintenance.log echo FAILED with exit code %result%
exit /b %result%
