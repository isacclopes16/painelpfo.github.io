# PFO - Video panoramico em janela unica (Windows)
# Somente reproduz o arquivo selecionado neste computador. Nao abre conexoes de rede,
# nao altera configuracoes do Windows e nao instala componentes.
# Execute com Windows PowerShell no PC das quatro TVs, apos desativar Video longo.
$ErrorActionPreference = 'Stop'
if ([Threading.Thread]::CurrentThread.GetApartmentState() -ne 'STA') {
    Write-Host 'Abra no Windows PowerShell com -STA.' -ForegroundColor Yellow
    Read-Host 'Enter para sair' | Out-Null
    exit 1
}
Add-Type -AssemblyName System.Windows.Forms, PresentationFramework, PresentationCore, WindowsBase
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class PFOWallNative {
    [DllImport("user32.dll", SetLastError=true)] public static extern bool SetWindowPos(
        IntPtr hwnd, IntPtr after, int x, int y, int w, int h, uint flags);
    [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);
}
'@
try { [void][PFOWallNative]::SetThreadDpiAwarenessContext([IntPtr](-4)) } catch {}
function Aviso([string]$Texto) {
    [void][System.Windows.MessageBox]::Show($Texto,'Panorama PFO','OK','Information')
}
$monitores = @([System.Windows.Forms.Screen]::AllScreens)
if ($monitores.Count -ne 4) {
    Aviso "O Windows precisa reconhecer exatamente as quatro TVs do painel, em modo Estender. Foram encontrados $($monitores.Count) monitores."
    exit 2
}
$largura = $monitores[0].Bounds.Width
$altura = $monitores[0].Bounds.Height
$x = ($monitores | ForEach-Object {$_.Bounds.Left} | Measure-Object -Minimum).Minimum
$y = ($monitores | ForEach-Object {$_.Bounds.Top} | Measure-Object -Minimum).Minimum
$gradeOk = $true
$slots = @{}
foreach ($m in $monitores) {
    $b = $m.Bounds
    if ($b.Width -ne $largura -or $b.Height -ne $altura -or
        $b.Left -notin @($x,($x+$largura)) -or $b.Top -notin @($y,($y+$altura))) {
        $gradeOk = $false
    }
    $slots["$($b.Left),$($b.Top)"] = $true
}
if (!$gradeOk -or $slots.Count -ne 4) {
    Aviso 'No Windows, abra Configuracoes > Sistema > Tela e organize os quatro monitores em 2 x 2, na ordem fisica, com a mesma resolucao. Este reprodutor nao altera suas telas automaticamente.'
    exit 3
}
$dialogo = New-Object Microsoft.Win32.OpenFileDialog
$dialogo.Title = 'Selecione o video original do OneDrive'
$dialogo.Filter = 'Videos (*.mp4;*.mov;*.wmv;*.avi)|*.mp4;*.mov;*.wmv;*.avi|Todos os arquivos (*.*)|*.*'
$dialogo.CheckFileExists = $true
if ($env:OneDriveCommercial -and (Test-Path -LiteralPath $env:OneDriveCommercial)) {
    $dialogo.InitialDirectory = $env:OneDriveCommercial
}
if ($dialogo.ShowDialog() -ne $true) { exit 0 }
$arquivo = $dialogo.FileName
$window = New-Object System.Windows.Window
$window.Title = 'Panorama PFO - janela unica'
$window.WindowStyle = 'None'
$window.ResizeMode = 'NoResize'
$window.WindowStartupLocation = 'Manual'
$window.ShowInTaskbar = $true
$window.Topmost = $true
$window.Background = [System.Windows.Media.Brushes]::Black
$window.Left = [double]$x
$window.Top = [double]$y
$window.Width = [double]($largura*2)
$window.Height = [double]($altura*2)
$grid = New-Object System.Windows.Controls.Grid
$filme = New-Object System.Windows.Controls.MediaElement
$filme.LoadedBehavior = 'Manual'
$filme.UnloadedBehavior = 'Close'
$filme.Stretch = 'Uniform'
$filme.IsMuted = $true
$filme.ScrubbingEnabled = $false
$filme.HorizontalAlignment = 'Stretch'
$filme.VerticalAlignment = 'Stretch'
[void]$grid.Children.Add($filme)
$mensagem = New-Object System.Windows.Controls.TextBlock
$mensagem.Text = 'Preparando video original... | Esc: encerrar'
$mensagem.FontSize = 34
$mensagem.TextWrapping = 'Wrap'
$mensagem.TextAlignment = 'Center'
$mensagem.Foreground = [System.Windows.Media.Brushes]::White
$mensagem.HorizontalAlignment = 'Center'
$mensagem.VerticalAlignment = 'Center'
$mensagem.Margin = [System.Windows.Thickness]::new(48)
[void]$grid.Children.Add($mensagem)
$window.Content = $grid
$script:reproduzindo = $false
$script:abriu = $false
function Posicionar {
    $hwnd = ([System.Windows.Interop.WindowInteropHelper]::new($window)).Handle
    if ($hwnd -eq [IntPtr]::Zero) { return }
    # TOPMOST e retangulo fisico do desktop virtual. Nenhum registro do Windows e alterado.
    if (![PFOWallNative]::SetWindowPos($hwnd,[IntPtr](-1),[int]$x,[int]$y,[int]($largura*2),[int]($altura*2),0x0040)) {
        throw 'Nao foi possivel posicionar a janela sobre as quatro telas.'
    }
}
$window.Add_SourceInitialized({ Posicionar })
$window.Add_Loaded({
    Posicionar
    $filme.Source = [Uri]::new($arquivo)
    $filme.Play()
    $script:reproduzindo = $true
})
$filme.Add_MediaOpened({
    $script:abriu = $true
    $mensagem.Visibility = 'Collapsed'
    $window.Cursor = [System.Windows.Input.Cursors]::None
    Write-Host ("Resolucao original: {0} x {1} | parede: {2} x {3}" -f $filme.NaturalVideoWidth,$filme.NaturalVideoHeight,($largura*2),($altura*2))
})
$filme.Add_MediaEnded({
    $filme.Position = [TimeSpan]::Zero
    $filme.Play()
})
$filme.Add_MediaFailed({
    $script:reproduzindo = $false
    $mensagem.Text = 'O Windows nao conseguiu reproduzir este formato de video. Confira o codec e a disponibilidade offline. Pressione Esc para sair.'
    $mensagem.Visibility = 'Visible'
    $window.Cursor = [System.Windows.Input.Cursors]::Arrow
})
$window.Add_PreviewKeyDown({
    param($sender,$e)
    if ($e.Key -eq 'Escape') { $e.Handled = $true; $window.Close() }
    elseif ($e.Key -eq 'Space' -and $script:abriu) {
        $e.Handled = $true
        if ($script:reproduzindo) { $filme.Pause(); $script:reproduzindo = $false }
        else { $filme.Play(); $script:reproduzindo = $true }
    }
})
$window.Add_Closed({ $filme.Stop(); $filme.Close() })
Write-Host 'Panorama PFO | Esc: fechar | Espaco: pausar/continuar' -ForegroundColor Green
[void]$window.ShowDialog()
