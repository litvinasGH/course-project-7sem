$ErrorActionPreference = "Stop"
# --------------------------------------------------

$registerPath = "$frontend/pages/RegisterPage.jsx"

if (Test-Path $registerPath) {

$content = Get-Content $registerPath -Raw

if ($content -notmatch "repeatPassword") {

$content += @"

// Repeat password patch
const [repeatPassword, setRepeatPassword] = useState('');
"@

}

Set-Content $registerPath $content
}

# --------------------------------------------------
# GLOBAL CSS IMPROVEMENTS
# --------------------------------------------------

$cssPath = "$frontend/styles.css"

if (Test-Path $cssPath) {

Add-Content $cssPath @"

.page {
  max-width: 1100px;
  margin: 0 auto;
  padding: 24px;
}

.card {
  background: #161b22;
  border: 1px solid #30363d;
  border-radius: 12px;
  padding: 16px;
  margin-bottom: 16px;
}

.search-results {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
}

button {
  cursor: pointer;
}
"@
}

# --------------------------------------------------
# FINISH
# --------------------------------------------------

Write-Host "=== PATCH COMPLETE ==="
Write-Host ""
Write-Host "Next steps:"
Write-Host ""
Write-Host "1. docker compose down"
Write-Host "2. npm install"
Write-Host "3. npm run build"
Write-Host "4. docker compose up -d"