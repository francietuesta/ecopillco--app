Add-Type -AssemblyName System.Drawing

$green = [System.Drawing.ColorTranslator]::FromHtml('#0C9B4F')
$white = [System.Drawing.Color]::White
$root = Join-Path $PSScriptRoot '..'
$img = Join-Path $root 'assets\images'
$img = [System.IO.Path]::GetFullPath($img)

function New-Canvas([int]$size, [bool]$solid) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  if ($solid) { $g.Clear($green) } else { $g.Clear([System.Drawing.Color]::Transparent) }
  return @($bmp, $g)
}

function Get-SymbolFont([int]$size) {
  $families = @('Segoe UI Symbol', 'Segoe UI Emoji', 'Arial Unicode MS', 'Segoe UI')
  foreach ($name in $families) {
    try {
      $f = New-Object System.Drawing.Font($name, $size, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
      if ($f.Name -eq $name) { return $f }
      $f.Dispose()
    } catch { }
  }
  return New-Object System.Drawing.Font('Segoe UI', $size, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
}

function Draw-Symbol($g, [int]$canvas, [double]$ratio, $color) {
  $font = Get-SymbolFont ([int]($canvas * $ratio))
  $brush = New-Object System.Drawing.SolidBrush($color)
  $fmt = [System.Drawing.StringFormat]::GenericTypographic.Clone()
  $fmt.Alignment = [System.Drawing.StringAlignment]::Near
  $fmt.LineAlignment = [System.Drawing.StringAlignment]::Near
  $text = [string][char]0x267B
  $origin = New-Object System.Drawing.PointF(0, 0)
  $size = $g.MeasureString($text, $font, $origin, $fmt)
  $x = [single](($canvas - $size.Width) / 2)
  $y = [single](($canvas - $size.Height) / 2)
  $g.DrawString($text, $font, $brush, $x, $y, $fmt)
  $brush.Dispose()
  $font.Dispose()
  $fmt.Dispose()
}

function Save-Png($bmp, [string]$path) {
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
}

# 1) Icono principal 1024 (fondo verde + simbolo blanco)
$c = New-Canvas 1024 $true
Draw-Symbol $c[1] 1024 0.62 $white
Save-Png $c[0] (Join-Path $img 'icon.png')
$c[1].Dispose(); $c[0].Dispose()

# 2) Splash (transparente, simbolo blanco)
$c = New-Canvas 1024 $false
Draw-Symbol $c[1] 1024 0.62 $white
Save-Png $c[0] (Join-Path $img 'splash-icon.png')
$c[1].Dispose(); $c[0].Dispose()

# 3) Android foreground (transparente, dentro de la zona segura)
$c = New-Canvas 1024 $false
Draw-Symbol $c[1] 1024 0.44 $white
Save-Png $c[0] (Join-Path $img 'android-icon-foreground.png')
$c[1].Dispose(); $c[0].Dispose()

# 4) Android background (verde solido)
$c = New-Canvas 1024 $true
Save-Png $c[0] (Join-Path $img 'android-icon-background.png')
$c[1].Dispose(); $c[0].Dispose()

# 5) Android monochrome (transparente, simbolo blanco)
$c = New-Canvas 1024 $false
Draw-Symbol $c[1] 1024 0.44 $white
Save-Png $c[0] (Join-Path $img 'android-icon-monochrome.png')
$c[1].Dispose(); $c[0].Dispose()

# 6) Favicon 64
$c = New-Canvas 64 $true
Draw-Symbol $c[1] 64 0.62 $white
Save-Png $c[0] (Join-Path $img 'favicon.png')
$c[1].Dispose(); $c[0].Dispose()

Write-Output "OK: iconos generados en $img"
Get-ChildItem $img -Filter '*.png' | Where-Object { $_.Name -in @('icon.png','splash-icon.png','android-icon-foreground.png','android-icon-background.png','android-icon-monochrome.png','favicon.png') } | Select-Object Name, Length | Format-Table -AutoSize
