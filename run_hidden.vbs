' 暖日日记 - 一键启动（无黑窗）
' 自动识别脚本所在目录，克隆到任何路径都能直接双击运行
Option Explicit

Dim fso, shell, q, dir, nodeExe
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
q = Chr(34)

' 1. 用脚本所在目录作为工作目录，避免写死绝对路径
dir = fso.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = dir

' 2. 优先使用随项目附带的 node，没有则用系统 PATH 里的 node
If fso.FileExists(dir & "\runtime\node.exe") Then
    nodeExe = dir & "\runtime\node.exe"
Else
    nodeExe = "node"
End If

' 3. 先关掉旧进程（静默），避免端口被占用
If fso.FileExists(dir & "\kill_silent.bat") Then
    shell.Run "cmd /c kill_silent.bat", 0, True
End If

' 4. 等待端口释放
WScript.Sleep 200

' 5. 后台启动 Node 服务（隐藏窗口）
shell.Run q & nodeExe & q & " " & q & dir & "\server.js" & q, 0, False

' 6. 等待服务就绪后打开浏览器
WScript.Sleep 400
shell.Run "http://localhost:3000", 1, False
