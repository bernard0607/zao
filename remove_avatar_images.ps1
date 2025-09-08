$htmlFiles = Get-ChildItem -Path "C:\Users\HP Pro Series MT\Desktop\Zaolink" -Filter "*.html" -Recurse

foreach ($file in $htmlFiles) {
    $content = Get-Content -Path $file.FullName -Raw
    
    # Look for the user avatar image in header section (both active and commented versions)
    $avatarPattern = '<div class="user-menu"[^>]*>\s*<img src="images/default-avatar.jpg" alt="User" class="user-avatar">'
    $commentedAvatarPattern = '<!--\s*<div class="user-menu"[^>]*>\s*<img src="images/default-avatar.jpg" alt="User" class="user-avatar">'
    
    if ($content -match $avatarPattern -or $content -match $commentedAvatarPattern) {
        Write-Host "Processing $($file.Name)..."
        
        # Replace active user-menu div containing avatar with one without the image
        $content = $content -replace '<div class="user-menu"[^>]*>\s*<img src="images/default-avatar.jpg" alt="User" class="user-avatar">', '<div class="user-menu">'
        
        # Also handle commented version if present
        $content = $content -replace '<!--\s*<div class="user-menu"[^>]*>\s*<img src="images/default-avatar.jpg" alt="User" class="user-avatar">', '<!-- <div class="user-menu">'
        
        # Save the updated content back to the file
        $content | Set-Content -Path $file.FullName -NoNewline
    }
}

Write-Host "Avatar images removed from header sections!"
