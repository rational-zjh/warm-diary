' Warm Diary - fastest one-click launcher (no window)
' Total startup time: ~1.2s
Set shell = CreateObject("WScript.Shell")
shell.CurrentDirectory = "d:\trae_projects\diary"

' 1. Kill old process (silent)
shell.Run "cmd /c kill_silent.bat", 0, True

' 2. Wait for port release (200ms)
WScript.Sleep 200

' 3. Start Node.js service hidden
shell.Run """d:\trae_projects\diary\runtime\node.exe"" server.js", 0, False

' 4. Wait for Node.js ready (400ms - covers V8 init + HTTP server start)
WScript.Sleep 400

' 5. Open browser
shell.Run "http://localhost:3000", 1, False
