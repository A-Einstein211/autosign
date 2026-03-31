; 脚本由 Inno Setup 脚本向导生成。
; 有关创建 Inno Setup 脚本文件的详细信息，请参阅帮助文档！

#define MyAppName "自动签到"
#define MyAppVersion "1.0"
#define MyAppExeName "start.bat"

[Setup]
; 注意：AppId 的值唯一标识此应用程序。不要在其他应用程序的安装程序中使用相同的 AppId 值。
; (若要生成新的 GUID，请在 IDE 中单击 "工具|生成 GUID"。)
AppId={{FC993E0B-C815-4ACA-8750-07F11E5C4E7B}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
;AppVerName={#MyAppName} {#MyAppVersion}
SetupIconFile=H:\mima\crack-bot\1.ico
UninstallDisplayIcon={app}\1.ico
DefaultDirName={userappdata}\{#MyAppName}
DisableProgramGroupPage=yes
LicenseFile=H:\mima\crack-bot\LICENSE.txt
InfoBeforeFile=H:\mima\crack-bot\preinstall.txt
InfoAfterFile=H:\mima\crack-bot\postinstall.txt
; 移除以下行以在管理员安装模式下运行 (为所有用户安装)。
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=commandline
OutputBaseFilename=AutoSignBot_Setup
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "chinesesimp"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "H:\mima\crack-bot\{#MyAppExeName}"; DestDir: "{app}"; Flags: ignoreversion
Source: "H:\mima\crack-bot\ae.js"; DestDir: "{app}"; Flags: ignoreversion
Source: "H:\mima\crack-bot\package.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "H:\mima\crack-bot\package-lock.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "H:\mima\crack-bot\server.js"; DestDir: "{app}"; Flags: ignoreversion
Source: "H:\mima\crack-bot\index.html"; DestDir: "{app}"; Flags: ignoreversion
Source: "H:\mima\crack-bot\1.ico"; DestDir: "{app}"
; 注意：不要在任何共享系统文件上使用 "Flags: ignoreversion" 

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: shellexec postinstall skipifsilent

