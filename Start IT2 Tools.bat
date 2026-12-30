@echo off
rem Serves IT2 Tools on http://localhost:8127 and opens it in the default browser.
cd /d "%~dp0"
start "" http://localhost:8127/
node serve.mjs 8127
