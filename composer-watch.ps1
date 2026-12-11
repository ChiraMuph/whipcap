# Meldet, wo das Eingabefeld der Claude-App liegt (UI Automation, nur Position, keine Inhalte).
# Ausgabe je Aenderung: "x y breite hoehe" in physischen Pixeln oder "none".
param([int]$ParentId)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$auto = [System.Windows.Automation.AutomationElement]
$isComposer = New-Object System.Windows.Automation.PropertyCondition($auto::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
$element = $null
$handle = [IntPtr]::Zero
$last = ''
$nextSearch = Get-Date

# Kommandos von der App: Fensterhandle des Claude-Fensters, je Zeile.
# Eigener StreamReader: [Console]::In.ReadLineAsync() wuerde blockieren.
$reader = New-Object System.IO.StreamReader([Console]::OpenStandardInput())
$pending = $reader.ReadLineAsync()

while (Get-Process -Id $ParentId -ErrorAction SilentlyContinue) {
  while ($pending.IsCompleted) {
    if ($null -eq $pending.Result) { exit }
    $next = [IntPtr][long]$pending.Result
    if ($next -ne $handle) { $handle = $next; $element = $null; $nextSearch = Get-Date }
    $pending = $reader.ReadLineAsync()
  }
  if ($handle -ne [IntPtr]::Zero) {
    $line = 'none'
    try {
      if ($element) {
        $c = $element.Current
        if ($c.IsOffscreen -or $c.BoundingRectangle.Width -lt 50) { $element = $null }
      }
    } catch { $element = $null }
    # Teure Suche nur, wenn das gemerkte Element weg ist
    if (-not $element -and (Get-Date) -ge $nextSearch) {
      $nextSearch = (Get-Date).AddMilliseconds(900)
      try {
        $window = $auto::FromHandle($handle)
        $best = $null
        foreach ($e in $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, $isComposer)) {
          $c = $e.Current
          if ($c.ClassName -notlike '*ProseMirror*' -or $c.IsOffscreen) { continue }
          if (-not $best -or $c.BoundingRectangle.Width -gt $best.Current.BoundingRectangle.Width) { $best = $e }
        }
        $element = $best
      } catch { }
    }
    if ($element) {
      try {
        $r = $element.Current.BoundingRectangle
        $line = '{0} {1} {2} {3}' -f [int]$r.X, [int]$r.Y, [int]$r.Width, [int]$r.Height
      } catch { $element = $null }
    }
    if ($line -ne $last) { [Console]::Out.WriteLine($line); [Console]::Out.Flush(); $last = $line }
  }
  Start-Sleep -Milliseconds 150
}
