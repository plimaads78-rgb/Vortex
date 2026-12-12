; Instalador do Vortex (Inno Setup 6)
; Gerado automaticamente pelo GitHub Actions — veja .github/workflows/build.yml

#ifndef AppVersion
  #define AppVersion "1.8.1"
#endif

[Setup]
AppId={{8F3C2A51-6D2B-4E8A-9C11-5B7E2D4A9F10}
AppName=Vortex
AppVersion={#AppVersion}
AppVerName=Vortex {#AppVersion}
AppPublisher=Vortex
DefaultDirName={autopf}\Vortex
DefaultGroupName=Vortex
DisableProgramGroupPage=yes
OutputDir=..\Output
OutputBaseFilename=Vortex-Setup-{#AppVersion}
SetupIconFile=..\assets\vortex.ico
UninstallDisplayIcon={app}\Vortex.exe
UninstallDisplayName=Vortex
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequiredOverridesAllowed=dialog
CloseApplications=force
RestartApplications=no
; avisa o Windows para recarregar ícones e associações ao terminar (some o ícone antigo do cache)
ChangesAssociations=yes

[Languages]
Name: "ptbr"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
Name: "autostart"; Description: "Iniciar o Vortex junto com o Windows"; GroupDescription: "Opções:"; Flags: unchecked

[Files]
Source: "..\dist\Vortex\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\assets\vortex.ico"; DestDir: "{app}"; DestName: "Vortex.ico"; Flags: ignoreversion
Source: "..\bin\MicrosoftEdgeWebview2Setup.exe"; DestDir: "{tmp}"; Flags: deleteafterinstall; Check: not WebView2Installed

[InstallDelete]
; restos das versões de testes (interface antiga em Qt)
Type: filesandordirs; Name: "{app}\_internal\PySide6"
Type: filesandordirs; Name: "{app}\_internal\shiboken6"

[Icons]
; O ícone vem de um arquivo próprio (caminho novo = o Windows não reaproveita o ícone antigo guardado em cache).
Name: "{autoprograms}\Vortex"; Filename: "{app}\Vortex.exe"; IconFilename: "{app}\Vortex.ico"
Name: "{autoprograms}\Vortex - extensão do navegador"; Filename: "{app}\extension"
Name: "{autodesktop}\Vortex"; Filename: "{app}\Vortex.exe"; IconFilename: "{app}\Vortex.ico"; Tasks: desktopicon
; desinstalador fácil de achar, na própria pasta do programa
Name: "{app}\Desinstalar Vortex"; Filename: "{uninstallexe}"; IconFilename: "{app}\Vortex.ico"
; instalar a extensão em outros navegadores (o Tor Browser é portátil: o Vortex encontra a pasta ou pergunta)
Name: "{app}\Instalar Vortex no Tor Browser"; Filename: "{app}\Vortex.exe"; Parameters: "--browsers tor"; IconFilename: "{app}\Vortex.ico"
Name: "{autoprograms}\Vortex - instalar no Tor Browser"; Filename: "{app}\Vortex.exe"; Parameters: "--browsers tor"; IconFilename: "{app}\Vortex.ico"
Name: "{autoprograms}\Vortex - instalar nos navegadores"; Filename: "{app}\Vortex.exe"; Parameters: "--browsers"; IconFilename: "{app}\Vortex.ico"

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "Vortex"; ValueData: """{app}\Vortex.exe"" --minimized"; Tasks: autostart; Flags: uninsdeletevalue

[Run]
Filename: "{tmp}\MicrosoftEdgeWebview2Setup.exe"; Parameters: "/silent /install"; StatusMsg: "Instalando o Microsoft Edge WebView2 (necessário para a interface)…"; Flags: waituntilterminated; Check: not WebView2Installed
Filename: "{sys}\ie4uinit.exe"; Parameters: "-show"; Flags: runhidden runasoriginaluser skipifdoesntexist; StatusMsg: "Atualizando os ícones do Windows…"
Filename: "{app}\Vortex.exe"; Parameters: "--installed"; Description: "Abrir o Vortex agora"; Flags: nowait postinstall skipifsilent
; atualização feita pelo próprio Vortex (instalador silencioso com /UPDATE): reabre o programa e mostra as novidades
Filename: "{app}\Vortex.exe"; Parameters: "--updated"; Flags: nowait runasoriginaluser; Check: IsUpdateMode

[UninstallRun]
Filename: "{cmd}"; Parameters: "/C taskkill /IM Vortex.exe /F"; Flags: runhidden; RunOnceId: "KillVortex"

[Code]
const
  WV2_KEY = 'Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';

function IsUpdateMode(): Boolean;
var
  I: Integer;
begin
  Result := False;
  for I := 1 to ParamCount do
    if CompareText(ParamStr(I), '/UPDATE') = 0 then
      Result := True;
end;

function WebView2Installed(): Boolean;
var
  V: String;
begin
  Result :=
    (RegQueryStringValue(HKLM, 'SOFTWARE\WOW6432Node\' + WV2_KEY, 'pv', V) and (V <> '') and (V <> '0.0.0.0')) or
    (RegQueryStringValue(HKLM, 'SOFTWARE\' + WV2_KEY, 'pv', V) and (V <> '') and (V <> '0.0.0.0')) or
    (RegQueryStringValue(HKCU, 'Software\' + WV2_KEY, 'pv', V) and (V <> '') and (V <> '0.0.0.0'));
end;

const
  UNINST_KEY = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{8F3C2A51-6D2B-4E8A-9C11-5B7E2D4A9F10}_is1';

var
  { atualização na mesma pasta: os arquivos são trocados no lugar, sem desinstalar antes (desinstalar apagava o
    Vortex.exe por um instante e o Windows tirava o Vortex fixado da barra de tarefas) }
  SameUpgrade: Boolean;

function SameDir(A, B: String): Boolean;
begin
  Result := CompareText(AddBackslash(Trim(RemoveQuotes(A))), AddBackslash(Trim(RemoveQuotes(B)))) = 0;
end;

{ Remove uma instalação anterior (de qualquer versão, "para todos" ou "só para mim") antes de instalar a nova.
  Configurações e histórico ficam: o desinstalador só apaga dados quando o usuário pede, e em modo silencioso nunca pede. }
procedure RemoveOldInstall(RootKey: Integer; Where: String);
var
  S, Loc: String;
  Code, I: Integer;
begin
  if not RegQueryStringValue(RootKey, UNINST_KEY, 'UninstallString', S) then
    exit;
  if RegQueryStringValue(RootKey, UNINST_KEY, 'InstallLocation', Loc) and SameDir(Loc, ExpandConstant('{app}')) then
  begin
    Log('Mesma pasta (' + Where + '): atualização no lugar, sem desinstalar.');
    SameUpgrade := True;
    exit;
  end;
  S := RemoveQuotes(S);
  if not FileExists(S) then
  begin
    RegDeleteKeyIncludingSubkeys(RootKey, UNINST_KEY);
    exit;
  end;
  Log('Removendo instalação anterior (' + Where + '): ' + S);
  WizardForm.StatusLabel.Caption := 'Removendo a versão anterior do Vortex…';
  Exec(S, '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART', '', SW_HIDE, ewWaitUntilTerminated, Code);
  { o desinstalador do Inno se copia para a pasta TEMP e continua rodando: espera ele terminar de verdade }
  I := 0;
  while RegKeyExists(RootKey, UNINST_KEY) and (I < 240) do
  begin
    Sleep(250);
    I := I + 1;
  end;
end;

procedure RemoveStaleShortcuts();
begin
  if not SameUpgrade then
  begin
    { troca de "para todos" para "só para mim" (ou o contrário): os atalhos da outra instalação saem }
    DeleteFile(ExpandConstant('{userdesktop}\Vortex.lnk'));
    DeleteFile(ExpandConstant('{commondesktop}\Vortex.lnk'));
    DeleteFile(ExpandConstant('{userprograms}\Vortex.lnk'));
    DeleteFile(ExpandConstant('{commonprograms}\Vortex.lnk'));
  end;
  DeleteFile(ExpandConstant('{userprograms}\Vortex - extensão do navegador.lnk'));
  DeleteFile(ExpandConstant('{commonprograms}\Vortex - extensão do navegador.lnk'));
  DeleteFile(ExpandConstant('{userprograms}\Vortex - instalar no Tor Browser.lnk'));
  DeleteFile(ExpandConstant('{userprograms}\Vortex - instalar nos navegadores.lnk'));
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Code: Integer;
begin
  Exec(ExpandConstant('{cmd}'), '/C taskkill /IM Vortex.exe /F', '', SW_HIDE, ewWaitUntilTerminated, Code);
  SameUpgrade := False;
  if IsWin64 then
    RemoveOldInstall(HKLM64, 'todos os usuários');
  RemoveOldInstall(HKLM32, 'todos os usuários (32 bits)');
  RemoveOldInstall(HKCU, 'somente este usuário');
  RemoveStaleShortcuts();
  Result := '';
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  Legacy: String;
begin
  if (CurUninstallStep = usPostUninstall) and (not UninstallSilent) then
  begin
    if MsgBox('Apagar também as configurações e o histórico de downloads do Vortex?' #13#10 #13#10 +
              'Seus arquivos baixados NÃO serão apagados.', mbConfirmation, MB_YESNO) = IDYES then
    begin
      DelTree(ExpandConstant('{userappdata}\VortexDownloader'), True, True, True);
      Legacy := ExpandConstant('{userappdata}\Vortex');
      DeleteFile(Legacy + '\settings.json');
      DeleteFile(Legacy + '\downloads.json');
      RemoveDir(Legacy);
    end;
  end;
end;
