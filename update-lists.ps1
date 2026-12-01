# Создаёт data\files.json: списки фотографий и музыки из папок. Запускать после добавления или удаления файлов.
# В терминале VS Code:  powershell -ExecutionPolicy Bypass -File update-lists.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$limitMB = 25   # Cloudflare не принимает файлы больше 25 МБ
function List($dir, $ext) {
  $p = Join-Path $root $dir
  if (-not (Test-Path -LiteralPath $p)) { return ,@() }
  $files = Get-ChildItem -LiteralPath $p -File | Where-Object { $ext -contains $_.Extension.ToLower() } | Sort-Object Name
  foreach ($f in $files) { if ($f.Length -gt $limitMB * 1MB) { Write-Warning ("Файл больше {0} МБ, Cloudflare его не примет: {1}\{2}" -f $limitMB, $dir, $f.Name) } }
  return ,@($files | ForEach-Object { $_.Name })
}
$img = ".jpg", ".jpeg", ".png", ".webp", ".gif"
$data = [ordered]@{
  photos   = (List "photos" $img)
  myPhotos = (List "my-photos" $img)
  music    = (List "music" (".mp3", ".m4a", ".ogg", ".wav"))
}
$dataDir = Join-Path $root "data"
if (-not (Test-Path -LiteralPath $dataDir)) { New-Item -ItemType Directory -Path $dataDir | Out-Null }
$json = $data | ConvertTo-Json -Depth 3
[System.IO.File]::WriteAllText((Join-Path $dataDir "files.json"), $json, (New-Object System.Text.UTF8Encoding $false))
Write-Host ("Готово. Фото: {0}, мои фото: {1}, музыка: {2}" -f $data.photos.Count, $data.myPhotos.Count, $data.music.Count)
if ($data.photos.Count -eq 0) { Write-Warning "В папке photos нет подходящих файлов (jpg, jpeg, png, webp, gif)." }

# История: data\story.txt (для photos) и data\story-mine.txt (для my-photos).
# Новые фото дописываются пустыми блоками в конец; порядок блоков = порядок показа; уже написанное не трогается.
function Sync-Story($fileName, $photos) {
  $path = Join-Path $dataDir $fileName
  $enc = New-Object System.Text.UTF8Encoding $false
  $exists = Test-Path -LiteralPath $path
  $help = "Блок на каждое фото. Порядок блоков не влияет на случайный порядок показа.`r`n" +
          "Формат блока (строки с двойной решёткой в начале строки считаются началом блока):`r`n" +
          "   ## имя_файла.jpg | подпись под фото (необязательно)`r`n" +
          "   @seal   (печать, необязательно)`r`n" +
          "   @until 2027-01-01   (скрыто до даты, необязательно)`r`n" +
          "   Заголовок записки`r`n" +
          "   Текст записки, можно в несколько строк.`r`n"
  $text = if ($exists) { [System.IO.File]::ReadAllText($path, $enc) } else { $help }
  $have = @()
  foreach ($line in ($text -split '\r?\n')) { if ($line -match '^##\s+(.+?)\s*(\|.*)?$') { $have += $Matches[1].Trim() } }
  $added = @($photos | Where-Object { $have -cnotcontains $_ })
  foreach ($n in $added) { $text = $text.TrimEnd() + "`r`n`r`n## " + $n + "`r`n" }
  if ($added.Count -gt 0 -or -not $exists) { [System.IO.File]::WriteAllText($path, $text, $enc) }
  Write-Host ("{0}: блоков в истории {1}, добавлено новых {2}" -f $fileName, $have.Count, $added.Count)
  foreach ($m in @($have | Where-Object { $photos -cnotcontains $_ })) { Write-Warning ("{0}: такого файла нет (проверь имя и регистр букв): {1}" -f $fileName, $m) }
  foreach ($d in @($have | Group-Object -CaseSensitive | Where-Object { $_.Count -gt 1 })) { Write-Warning ("{0}: фото указано дважды: {1}" -f $fileName, $d.Name) }
}
if ($data.photos.Count -gt 0) { Sync-Story "story.txt" $data.photos }
if ($data.myPhotos.Count -gt 0) { Sync-Story "story-mine.txt" $data.myPhotos }
