# PFO - Panorama local v2: um MediaPlayer, quatro quadrantes.
# Nao altera configuracoes do Windows, nao envia arquivos e nao instala componentes.
$ErrorActionPreference = 'Stop'
if ([Threading.Thread]::CurrentThread.GetApartmentState() -ne 'STA') {
    Write-Host 'Abra no Windows PowerShell com -STA.' -ForegroundColor Yellow
    exit 1
}
Add-Type -AssemblyName System.Windows.Forms, PresentationFramework, PresentationCore, WindowsBase
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class PFOWallV2 {
    [DllImport("user32.dll", SetLastError=true)] public static extern bool SetWindowPos(
        IntPtr hwnd, IntPtr after, int x, int y, int w, int h, uint flags);
    [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr value);
}
'@
try { [void][PFOWallV2]::SetThreadDpiAwarenessContext([IntPtr](-4)) } catch {}
$monitores = @([System.Windows.Forms.Screen]::AllScreens)
if ($monitores.Count -ne 4) {
    [void][System.Windows.MessageBox]::Show("O Windows reconhece $($monitores.Count) monitores. Conecte as quatro TVs em modo Estender.",'Panorama PFO')
    exit 2
}
# Nao exige grade retangular perfeita. Posicao central define esquerda/direita,
# depois cima/baixo, independentemente dos espacamentos e deslocamentos.
$porX = @($monitores | Sort-Object { $_.Bounds.Left + $_.Bounds.Width / 2 })
$esquerda = @($porX[0..1] | Sort-Object { $_.Bounds.Top + $_.Bounds.Height / 2 })
$direita = @($porX[2..3] | Sort-Object { $_.Bounds.Top + $_.Bounds.Height / 2 })
$ordem = @($esquerda[0],$direita[0],$esquerda[1],$direita[1])
$nomes = @('Superior esquerda','Superior direita','Inferior esquerda','Inferior direita')
Write-Host 'Parede PFO v2 - dispositivos detectados:' -ForegroundColor Green
for ($i=0; $i -lt 4; $i++) {
    Write-Host ("{0} - {1} - {2} - {3}x{4} em ({5},{6})" -f ($i+1),$nomes[$i],$ordem[$i].DeviceName,
        $ordem[$i].Bounds.Width,$ordem[$i].Bounds.Height,$ordem[$i].Bounds.Left,$ordem[$i].Bounds.Top)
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
# Uma unica linha do tempo e um unico MediaPlayer para todas as janelas.
$player = New-Object System.Windows.Media.MediaPlayer
$player.IsMuted = $true
$player.Volume = 0
$player.ScrubbingEnabled = $false
$desenhoVideo = New-Object System.Windows.Media.VideoDrawing
$desenhoVideo.Player = $player
# Coordenadas logicas comuns: quadrantes 16:9, sem reprocessar o arquivo.
# O video mantem a proporcao no painel e cada pincel mostra so a sua parte.
$w = 1920.0
$h = 1080.0
$ww = 2*$w
$hh = 2*$h
$grupo = New-Object System.Windows.Media.DrawingGroup
$fundo = [System.Windows.Media.GeometryDrawing]::new(
    [System.Windows.Media.Brushes]::Black,$null,
    [System.Windows.Media.RectangleGeometry]::new([System.Windows.Rect]::new(0,0,$ww,$hh)))
[void]$grupo.Children.Add($fundo)
$desenhoVideo.Rect = [System.Windows.Rect]::new(0,0,$ww,$hh)
[void]$grupo.Children.Add($desenhoVideo)
$script:janelas = New-Object System.Collections.ArrayList
$script:encerrando = $false
$script:reproduzindo = $false
$script:abriu = $false
$script:dispatcher = [System.Windows.Threading.Dispatcher]::CurrentDispatcher
function Encerrar {
    if ($script:encerrando) { return }
    $script:encerrando = $true
    try { $player.Stop(); $player.Close() } catch {}
    foreach ($item in @($script:janelas)) { try { $item.Janela.Close() } catch {} }
    $script:dispatcher.BeginInvokeShutdown([System.Windows.Threading.DispatcherPriority]::Normal)
}
function Posicionar($janela) {
    $b = $janela.Tag
    $hwnd = ([System.Windows.Interop.WindowInteropHelper]::new($janela)).Handle
    if ($hwnd -eq [IntPtr]::Zero) { return }
    [void][PFOWallV2]::SetWindowPos($hwnd,[IntPtr](-1),$b.Left,$b.Top,$b.Width,$b.Height,0x0040)
}
for ($i=0; $i -lt 4; $i++) {
    $b = $ordem[$i].Bounds
    $janela = New-Object System.Windows.Window
    $janela.Title = "Panorama PFO - TV $($i+1)"
    $janela.WindowStyle = 'None'
    $janela.ResizeMode = 'NoResize'
    $janela.WindowStartupLocation = 'Manual'
    $janela.ShowInTaskbar = $true
    $janela.Topmost = $true
    $janela.Background = [System.Windows.Media.Brushes]::Black
    $janela.Left = [double]$b.Left
    $janela.Top = [double]$b.Top
    $janela.Width = [double]$b.Width
    $janela.Height = [double]$b.Height
    $janela.Tag = $b
    $grid = New-Object System.Windows.Controls.Grid
    $brush = New-Object System.Windows.Media.DrawingBrush
    $brush.Drawing = $grupo
    $brush.ViewboxUnits = 'Absolute'
    $brush.Viewbox = [System.Windows.Rect]::new(($i%2)*$w,[Math]::Floor($i/2)*$h,$w,$h)
    $brush.Stretch = 'Fill'
    $brush.TileMode = 'None'
    $rect = New-Object System.Windows.Shapes.Rectangle
    $rect.Fill = $brush
    $rect.HorizontalAlignment = 'Stretch'
    $rect.VerticalAlignment = 'Stretch'
    [void]$grid.Children.Add($rect)
    $mensagem = New-Object System.Windows.Controls.TextBlock
    $mensagem.Text = "TV $($i+1) - $($nomes[$i]) - Preparando video original..."
    $mensagem.FontSize = 30
    $mensagem.TextWrapping = 'Wrap'
    $mensagem.TextAlignment = 'Center'
    $mensagem.Foreground = [System.Windows.Media.Brushes]::White
    $mensagem.HorizontalAlignment = 'Center'
    $mensagem.VerticalAlignment = 'Center'
    $mensagem.Margin = [System.Windows.Thickness]::new(30)
    [void]$grid.Children.Add($mensagem)
    $janela.Content = $grid
    $janela.Add_SourceInitialized({param($sender,$e) Posicionar $sender})
    $janela.Add_Loaded({param($sender,$e) Posicionar $sender})
    $janela.Add_PreviewKeyDown({
        param($sender,$e)
        if ($e.Key -eq 'Escape') { $e.Handled = $true; Encerrar }
        elseif ($e.Key -eq 'Space' -and $script:abriu) {
            $e.Handled = $true
            if ($script:reproduzindo) { $player.Pause(); $script:reproduzindo = $false }
            else { $player.Play(); $script:reproduzindo = $true }
        }
    })
    $janela.Add_Closed({ Encerrar })
    [void]$script:janelas.Add([pscustomobject]@{Janela=$janela; Mensagem=$mensagem})
}
$player.Add_MediaOpened({
    $vw = [double]$player.NaturalVideoWidth
    $vh = [double]$player.NaturalVideoHeight
    if ($vw -le 0 -or $vh -le 0) {
        foreach ($item in $script:janelas) { $item.Mensagem.Text = 'Arquivo sem imagem de video. Esc para sair.' }
        $player.Pause()
        return
    }
    $escala = [Math]::Min($ww/$vw,$hh/$vh)
    $dw = $vw*$escala
    $dh = $vh*$escala
    $desenhoVideo.Rect = [System.Windows.Rect]::new(($ww-$dw)/2,($hh-$dh)/2,$dw,$dh)
    $script:abriu = $true
    foreach ($item in $script:janelas) {
        $item.Mensagem.Visibility = 'Collapsed'
        $item.Janela.Cursor = [System.Windows.Input.Cursors]::None
    }
    Write-Host ("Arquivo original: {0} x {1}. Um unico relogio para todas as TVs." -f $vw,$vh) -ForegroundColor Green
})
$player.Add_MediaEnded({
    if (!$script:encerrando) { $player.Position = [TimeSpan]::Zero; $player.Play() }
})
$player.Add_MediaFailed({
    $script:reproduzindo = $false
    foreach ($item in $script:janelas) {
        $item.Mensagem.Text = 'O Windows nao conseguiu abrir este codec de video. Verifique o arquivo offline. Esc para sair.'
        $item.Mensagem.Visibility = 'Visible'
        $item.Janela.Cursor = [System.Windows.Input.Cursors]::Arrow
    }
})
try {
    foreach ($item in $script:janelas) { $item.Janela.Show() }
    foreach ($item in $script:janelas) { Posicionar $item.Janela }
    [void]$script:janelas[0].Janela.Activate()
    $player.Open([Uri]::new($arquivo))
    $player.Play()
    $script:reproduzindo = $true
    Write-Host 'Esc: fechar as quatro janelas. Espaco: pausar/continuar.' -ForegroundColor Green
    [System.Windows.Threading.Dispatcher]::Run()
} catch {
    Encerrar
    throw
}
