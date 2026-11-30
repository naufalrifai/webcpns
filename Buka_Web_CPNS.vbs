Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

folder = fso.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = folder

' Jalankan server Python senyap tanpa jendela hitam
shell.Run "pythonw scripts\serve.py", 0, False

WScript.Sleep 600
shell.Run "http://127.0.0.1:8000", 1, False
