$htmlFiles = Get-ChildItem -Path "C:\Users\HP Pro Series MT\Desktop\Zaolink" -Filter "*.html" -Recurse
$logoImagePattern = '<div class="logo">\s*<a href="index.html">\s*<img src="images/zaolink-logo.png" alt="Zaolink Logo" class="logo-img">\s*<span class="logo-text">Zaolink</span>\s*</a>\s*</div>'
$newLogoContent = '<div class="logo">' + "`r`n" + '                    <h1>Zaolink</h1>' + "`r`n" + '                </div>'

foreach ($file in $htmlFiles) {
    $content = Get-Content -Path $file.FullName -Raw
    if ($content -match $logoImagePattern) {
        Write-Host "Updating $($file.Name)..."
        $content = $content -replace $logoImagePattern, $newLogoContent
        $content | Set-Content -Path $file.FullName -NoNewline
    }
}

Write-Host "Logo update completed!"
