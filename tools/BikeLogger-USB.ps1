#requires -Version 5.1
# Windows PowerShell. 一時的な片方向コピー。常駐登録、管理者権限、ネット通信は不要。
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Test-BikeLoggerCourseZip([System.IO.FileInfo]$File) {
    if ($File.Length -gt 73728 -or $File.Length -lt 22) { return $false }
    if ($File.Attributes -band [IO.FileAttributes]::ReparsePoint) { return $false }
    $archive = [IO.Compression.ZipFile]::OpenRead($File.FullName)
    try {
        if ($archive.Entries.Count -ne 1) { return $false }
        $entry = $archive.Entries[0]
        if ($entry.FullName -cne 'course.json' -or $entry.Length -gt 65536) { return $false }
        $reader = [IO.StreamReader]::new($entry.Open(), [Text.Encoding]::UTF8)
        try {
            $buffer = New-Object char[] 65537
            $length = $reader.ReadBlock($buffer,0,$buffer.Length)
            if ($length -gt 65536) { return $false }
            $json = [string]::new($buffer,0,$length)
            $course = ConvertFrom-Json -InputObject $json
        } finally { $reader.Dispose() }
        return ($course.format -ceq 'BikeLogger.Course' -and $course.version -eq 1 -and
            $null -ne $course.plan.goal -and $course.plan.via -is [array] -and $course.plan.via.Count -le 9)
    } finally { $archive.Dispose() }
}

function Find-BikeLoggerPhoneFile($Folder, [string]$Name) {
    foreach ($item in $Folder.Items()) {
        if ($item.Name -eq $Name -or $item.Name -eq [IO.Path]::GetFileNameWithoutExtension($Name)) {
            return $item
        }
    }
}

try {
    $shell = New-Object -ComObject Shell.Application
    $pc = $shell.BrowseForFolder(0,'① PCでコースを保存する専用フォルダーを選択',0x41)
    if ($null -eq $pc) { return }
    $source = $pc.Self.Path
    if ($source -notmatch '^[A-Za-z]:\\' -or !(Test-Path -LiteralPath $source -PathType Container)) {
        throw 'PC内のフォルダーを選んでください。'
    }
    $phone = $shell.BrowseForFolder(0,'② スマホの Documents → BikeLogger または SDカード → bikeloggerLOG を選択',0x40,17)
    if ($null -eq $phone) { return }
    if ($phone.Self.Name -notin @('BikeLogger','bikeloggerLOG') -or $phone.Self.IsFileSystem) {
        throw 'USB接続したスマホ内の BikeLogger または bikeloggerLOG フォルダーを選んでください。'
    }
    Write-Host "PC  $source"
    Write-Host "USB $($phone.Self.Path)"
    if ((Read-Host 'これから新規保存するコースを自動コピーします。開始するには Y を入力') -ne 'Y') { return }

    $seen = @{}
    $stable = @{}
    foreach ($file in Get-ChildItem -LiteralPath $source -File -Filter '*.zip') {
        $seen[$file.Name] = $true
    }
    Write-Host '待機中。PCの選択フォルダーに新しい名前でコースを保存してください。終了は Ctrl+C。'
    while ($true) {
        Start-Sleep -Seconds 2
        foreach ($file in Get-ChildItem -LiteralPath $source -File -Filter '*.zip') {
            $name = $file.Name
            if ($seen.ContainsKey($name)) { continue }
            $stamp = "$($file.Length)-$($file.LastWriteTimeUtc.Ticks)"
            if ($stable[$name] -ne $stamp) { $stable[$name] = $stamp; continue }
            try { $valid = Test-BikeLoggerCourseZip $file }
            catch [System.IO.IOException] { continue }
            catch { $valid = $false }
            $seen[$name] = $true
            if (!$valid) { Write-Host "対象外（スマホ用コース以外） $name"; continue }
            if (Find-BikeLoggerPhoneFile $phone $name) {
                Write-Warning "同名ファイルがあります。上書きせずスキップしました。 $name"
                continue
            }
            $phone.CopyHere($file.FullName,0)
            $found = $false
            for ($i=0; $i -lt 20; $i++) {
                Start-Sleep -Milliseconds 500
                $copied = Find-BikeLoggerPhoneFile $phone $name
                if ($null -ne $copied -and $copied.Size -eq $file.Length) { $found = $true; break }
            }
            if ($found) { Write-Host "スマホ側でファイル名とサイズを確認しました。 $name" }
            else { Write-Warning "転送結果を確認できません。スマホのフォルダーを確認してください。 $name" }
        }
    }
} catch {
    Write-Warning $_.Exception.Message
    [void](Read-Host 'Enter で終了')
}
