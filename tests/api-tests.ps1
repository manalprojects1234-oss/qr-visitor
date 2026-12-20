<#
  QR Code Visitor Invitation Portal - automated API test suite
  ------------------------------------------------------------------
  Exercises the complete visitor workflow against a running API:
  authentication, CSRF, RBAC, invitation creation, QR generation,
  scanning, check-in/check-out, search/filter/sort, CSV export,
  dashboard statistics and the audit log.

  Usage (with the API running on port 4000):
      powershell -ExecutionPolicy Bypass -File tests\api-tests.ps1

  Note: these are the automated equivalents of the manual test cases
  documented in Appendix C of the report; the TC numbers match.
#>

$ErrorActionPreference = 'Stop'
$base = if ($env:API_BASE) { $env:API_BASE } else { 'http://localhost:4000/api' }
$pass = 0
$fail = 0

function Check($name, $cond, $extra = '') {
  if ($cond) {
    Write-Host "  PASS  $name" -ForegroundColor Green
    $script:pass++
  } else {
    Write-Host "  FAIL  $name  $extra" -ForegroundColor Red
    $script:fail++
  }
}

Write-Host ""
Write-Host "QR Visitor Portal - API test suite" -ForegroundColor Cyan
Write-Host "Target: $base" -ForegroundColor DarkGray
Write-Host ""

# ---------- 0. Bootstrap pre-session CSRF token ----------
$adminSession = $null
$boot = Invoke-RestMethod -Uri "$base/auth/csrf" -SessionVariable adminSession
Check "Pre-session CSRF token issued" ($boot.csrfToken.Length -eq 64)
$adminCsrf = @{ 'x-csrf-token' = $boot.csrfToken }

# ---------- 1. Login as admin ----------
$login = Invoke-RestMethod -Uri "$base/auth/login" -Method Post -ContentType 'application/json' `
  -WebSession $adminSession -Headers $adminCsrf `
  -Body (@{ email = 'admin'; password = 'admin' } | ConvertTo-Json)
Check "TC01 Admin login" ($login.user.role -eq 'admin')
$adminCsrf = @{ 'x-csrf-token' = $login.csrfToken }

# ---------- 2. Invalid login ----------
try {
  Invoke-RestMethod -Uri "$base/auth/login" -Method Post -ContentType 'application/json' `
    -WebSession $adminSession -Headers $adminCsrf `
    -Body (@{ email = 'admin'; password = 'wrong-password' } | ConvertTo-Json) | Out-Null
  Check "TC02 Invalid login rejected" $false
} catch { Check "TC02 Invalid login rejected" ($_.Exception.Response.StatusCode.value__ -eq 401) }

# ---------- 3. Protected route without a session ----------
try {
  Invoke-RestMethod -Uri "$base/dashboard/stats" | Out-Null
  Check "TC03 Protected route blocked" $false
} catch { Check "TC03 Protected route blocked" ($_.Exception.Response.StatusCode.value__ -eq 401) }

# ---------- 4. CSRF enforcement ----------
# PowerShell caches -Headers inside a WebSession, so this uses a dedicated
# session that holds a CSRF cookie but has never sent the matching header.
$csrfProbe = $null
Invoke-RestMethod -Uri "$base/auth/csrf" -SessionVariable csrfProbe | Out-Null
try {
  Invoke-RestMethod -Uri "$base/auth/login" -Method Post -ContentType 'application/json' `
    -WebSession $csrfProbe `
    -Body (@{ email = 'admin'; password = 'admin' } | ConvertTo-Json) | Out-Null
  Check "CSRF token required" $false "request unexpectedly succeeded"
} catch {
  $st = $null; if ($_.Exception.Response) { $st = $_.Exception.Response.StatusCode.value__ }
  Check "CSRF token required" ($st -eq 403) "got status '$st'"
}

# ---------- 5. Create invitation ----------
$today = (Get-Date).ToString('yyyy-MM-dd')
$body = @{
  visitorName         = 'Automated Test Visitor'
  visitorPhone        = '+968 9999 0001'
  visitorEmail        = 'test.visitor@example.com'
  visitorOrganization = 'QA Automation Ltd'
  purpose             = 'End to end verification of the visitor workflow'
  hostName            = 'Dr. Salma Al Riyami'
  department          = 'IT Department'
  visitDate           = $today
} | ConvertTo-Json
$created = Invoke-RestMethod -Uri "$base/invitations" -Method Post -ContentType 'application/json' `
  -WebSession $adminSession -Headers $adminCsrf -Body $body
$inv = $created.invitation
Check "TC05 Create invitation" ($inv.id -gt 0)
Check "TC07 QR token generated" ($inv.qrToken -match '^[a-f0-9]{32}$') $inv.qrToken
Check "QR payload is a pass URL" ($inv.qrPayload -like "*/pass/$($inv.qrToken)")
Check "Initial status is pending" ($inv.status -eq 'pending')

# ---------- 6. Validation on an incomplete form ----------
try {
  Invoke-RestMethod -Uri "$base/invitations" -Method Post -ContentType 'application/json' `
    -WebSession $adminSession -Headers $adminCsrf -Body (@{ visitorName = 'A' } | ConvertTo-Json) | Out-Null
  Check "TC06 Incomplete form rejected" $false
} catch { Check "TC06 Incomplete form rejected" ($_.Exception.Response.StatusCode.value__ -eq 400) }

# ---------- 7. Public visitor pass (no authentication) ----------
$passRes = Invoke-RestMethod -Uri "$base/public/pass/$($inv.qrToken)"
Check "Public visitor pass readable" ($passRes.pass.visitorName -eq 'Automated Test Visitor')

# ---------- 8. Security login ----------
try {
  Invoke-RestMethod -Uri "$base/users" -Method Post -ContentType 'application/json' `
    -WebSession $adminSession -Headers $adminCsrf `
    -Body (@{ name = 'Security Officer'; email = 'security@example.com'; role = 'security'; password = 'Security123' } | ConvertTo-Json) | Out-Null
} catch { }
$secSession = $null
$secBoot = Invoke-RestMethod -Uri "$base/auth/csrf" -SessionVariable secSession
$secLogin = Invoke-RestMethod -Uri "$base/auth/login" -Method Post -ContentType 'application/json' `
  -WebSession $secSession -Headers @{ 'x-csrf-token' = $secBoot.csrfToken } `
  -Body (@{ email = 'security@example.com'; password = 'Security123' } | ConvertTo-Json)
Check "Security login" ($secLogin.user.role -eq 'security')
$secCsrf = @{ 'x-csrf-token' = $secLogin.csrfToken }

# ---------- 9. RBAC ----------
try {
  Invoke-RestMethod -Uri "$base/dashboard/stats" -WebSession $secSession | Out-Null
  Check "TC04 RBAC blocks security from dashboard" $false
} catch { Check "TC04 RBAC blocks security from dashboard" ($_.Exception.Response.StatusCode.value__ -eq 403) }
try {
  Invoke-RestMethod -Uri "$base/invitations/export.csv" -WebSession $secSession | Out-Null
  Check "RBAC blocks security from CSV export" $false
} catch { Check "RBAC blocks security from CSV export" ($_.Exception.Response.StatusCode.value__ -eq 403) }

# ---------- 10. QR verification ----------
$verify = Invoke-RestMethod -Uri "$base/scan/verify" -Method Post -ContentType 'application/json' `
  -WebSession $secSession -Headers $secCsrf -Body (@{ code = $inv.qrPayload } | ConvertTo-Json)
Check "TC08 Valid QR scan resolves invitation" ($verify.outcome -eq 'valid_for_check_in' -and $verify.invitation.id -eq $inv.id) $verify.outcome

$badScan = Invoke-RestMethod -Uri "$base/scan/verify" -Method Post -ContentType 'application/json' `
  -WebSession $secSession -Headers $secCsrf -Body (@{ code = 'ffffffffffffffffffffffffffffffff' } | ConvertTo-Json)
Check "TC09 Invalid QR scan rejected" ($badScan.outcome -eq 'not_found')

# ---------- 11. Check-in ----------
$ci = Invoke-RestMethod -Uri "$base/scan/check-in" -Method Post -ContentType 'application/json' `
  -WebSession $secSession -Headers $secCsrf -Body (@{ invitationId = $inv.id } | ConvertTo-Json)
Check "TC10 Check-in recorded" ($ci.invitation.status -eq 'checked_in' -and $ci.invitation.visit.checkInTime)

# ---------- 12. Duplicate check-in ----------
try {
  Invoke-RestMethod -Uri "$base/scan/check-in" -Method Post -ContentType 'application/json' `
    -WebSession $secSession -Headers $secCsrf -Body (@{ invitationId = $inv.id } | ConvertTo-Json) | Out-Null
  Check "Duplicate check-in blocked" $false
} catch { Check "Duplicate check-in blocked" ($_.Exception.Response.StatusCode.value__ -eq 409) }

# ---------- 13. Re-scan offers check-out ----------
$verify2 = Invoke-RestMethod -Uri "$base/scan/verify" -Method Post -ContentType 'application/json' `
  -WebSession $secSession -Headers $secCsrf -Body (@{ code = $inv.qrToken } | ConvertTo-Json)
Check "Re-scan offers check-out" ($verify2.outcome -eq 'valid_for_check_out')

# ---------- 14. Check-out ----------
$co = Invoke-RestMethod -Uri "$base/scan/check-out" -Method Post -ContentType 'application/json' `
  -WebSession $secSession -Headers $secCsrf -Body (@{ invitationId = $inv.id } | ConvertTo-Json)
Check "TC11 Check-out recorded" ($co.invitation.status -eq 'checked_out' -and $co.invitation.visit.checkOutTime)
Check "Visit duration computed" ($null -ne $co.invitation.visit.durationMinutes)

# ---------- 15. Search / filter / sort ----------
$search = Invoke-RestMethod -Uri "$base/invitations?search=Automated%20Test&pageSize=5" -WebSession $adminSession
Check "TC12 Search finds the record" ($search.total -ge 1 -and $search.items[0].visitor.name -eq 'Automated Test Visitor')

$filtered = Invoke-RestMethod -Uri "$base/invitations?status=checked_out&pageSize=100" -WebSession $adminSession
Check "TC13 Status filter" (($filtered.items | Where-Object { $_.status -ne 'checked_out' }).Count -eq 0)

$sorted = Invoke-RestMethod -Uri "$base/invitations?sortBy=visitor_name&sortDir=asc&pageSize=100" -WebSession $adminSession
$names = $sorted.items | ForEach-Object { $_.visitor.name }
Check "TC14 Sort by visitor name" (($names -join '|') -eq (($names | Sort-Object) -join '|'))

# ---------- 16. Security-scoped listing ----------
$secList = Invoke-RestMethod -Uri "$base/invitations?pageSize=100" -WebSession $secSession
Check "Security sees only active records" ($secList.scopedToActive -eq $true -and (($secList.items | Where-Object { $_.status -notin @('pending', 'checked_in') }).Count -eq 0))

# ---------- 17. Invitation details ----------
$details = Invoke-RestMethod -Uri "$base/invitations/$($inv.id)" -WebSession $adminSession
Check "TC15 Invitation details" ($details.invitation.visitor.organization -eq 'QA Automation Ltd')

# ---------- 18. CSV export ----------
$csvPath = Join-Path $env:TEMP 'vp-export-test.csv'
Invoke-WebRequest -Uri "$base/invitations/export.csv?status=all" -WebSession $adminSession -OutFile $csvPath | Out-Null
$csvText = Get-Content $csvPath -Raw
Check "TC16 CSV export" ($csvText -match 'Visitor Name' -and $csvText -match 'Automated Test Visitor')
Remove-Item $csvPath -ErrorAction SilentlyContinue

# ---------- 19. Dashboard ----------
$stats = (Invoke-RestMethod -Uri "$base/dashboard/stats" -WebSession $adminSession).stats
Check "TC17 Dashboard stats" ($stats.totals.invitations -gt 0 -and $stats.dailyTrend.Count -eq 7 -and $stats.peakHours.Count -gt 0)

# ---------- 20. Visitor directory ----------
$visitors = Invoke-RestMethod -Uri "$base/visitors" -WebSession $adminSession
Check "Visitor directory" ($visitors.total -ge 1)

# ---------- 21. Audit log ----------
$activity = Invoke-RestMethod -Uri "$base/users/activity/log?limit=50" -WebSession $adminSession
$actions = $activity.items | ForEach-Object { $_.action }
Check "Audit log records scans" ($actions -contains 'QR_SCAN' -and $actions -contains 'CHECK_IN' -and $actions -contains 'CHECK_OUT' -and $actions -contains 'LOGIN_SUCCESS')

# ---------- 22. Cancelled invitation ----------
$c2 = Invoke-RestMethod -Uri "$base/invitations" -Method Post -ContentType 'application/json' `
  -WebSession $adminSession -Headers $adminCsrf -Body (@{
    visitorName = 'Cancelled Visitor'; visitorPhone = '+968 9999 0002'
    purpose = 'Invitation that will be cancelled'; visitDate = $today
  } | ConvertTo-Json)
Invoke-RestMethod -Uri "$base/invitations/$($c2.invitation.id)/cancel" -Method Post `
  -WebSession $adminSession -Headers $adminCsrf | Out-Null
$vCancel = Invoke-RestMethod -Uri "$base/scan/verify" -Method Post -ContentType 'application/json' `
  -WebSession $secSession -Headers $secCsrf -Body (@{ code = $c2.invitation.qrToken } | ConvertTo-Json)
Check "Cancelled invitation refused at scanner" ($vCancel.outcome -eq 'cancelled')

# ---------- 23. Expired invitation ----------
$past = (Get-Date).AddDays(-3).ToString('yyyy-MM-dd')
$c3 = Invoke-RestMethod -Uri "$base/invitations" -Method Post -ContentType 'application/json' `
  -WebSession $adminSession -Headers $adminCsrf -Body (@{
    visitorName = 'Expired Visitor'; visitorPhone = '+968 9999 0003'
    purpose = 'Invitation from a past date'; visitDate = $past
  } | ConvertTo-Json)
$vExp = Invoke-RestMethod -Uri "$base/scan/verify" -Method Post -ContentType 'application/json' `
  -WebSession $secSession -Headers $secCsrf -Body (@{ code = $c3.invitation.qrToken } | ConvertTo-Json)
Check "Expired invitation refused at scanner" ($vExp.outcome -eq 'expired') $vExp.outcome

# ---------- 24. Clean up the records this suite created ----------
foreach ($id in @($c2.invitation.id, $c3.invitation.id, $inv.id)) {
  Invoke-RestMethod -Uri "$base/invitations/$id" -Method Delete -WebSession $adminSession -Headers $adminCsrf | Out-Null
}
Check "Cleanup deletes test invitations" $true

$logout = Invoke-RestMethod -Uri "$base/auth/logout" -Method Post -WebSession $adminSession -Headers $adminCsrf
Check "Logout" ($logout.ok -eq $true)

Write-Host ""
Write-Host "==================================" -ForegroundColor Cyan
Write-Host " PASSED: $pass   FAILED: $fail" -ForegroundColor Cyan
Write-Host "==================================" -ForegroundColor Cyan
Write-Host ""
if ($fail -gt 0) { exit 1 }
