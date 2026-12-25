@echo off
rem Opens the site in your browser. The page is served from this PC because Spotify's player
rem does not work from a file opened straight from disk, and Spotify sign-in accepts 127.0.0.1 but not localhost.
cd /d "%~dp0"
start "" "http://127.0.0.1:8765/"
echo.
echo   Music room is running at http://127.0.0.1:8765
echo   Keep this window open while you listen. Close it to stop.
echo.
python -m http.server 8765 --bind 127.0.0.1
