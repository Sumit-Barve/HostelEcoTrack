param([Parameter(Mandatory)][ValidateSet('Warden','MessAdmin')][string]$Role)
$ErrorActionPreference='Stop'
$name=Read-Host 'Name'
$email=Read-Host 'Synthetic email address'
$secret=Read-Host 'Local password (12 to 128 characters)' -AsSecureString
$OutputEncoding=[Text.UTF8Encoding]::new($false)
try {
  $credential=[System.Management.Automation.PSCredential]::new('local',$secret)
  @{name=$name;email=$email;role=$Role;password=$credential.GetNetworkCredential().Password} |
    ConvertTo-Json -Compress | node "$PSScriptRoot\dist\provision.js"
  if($LASTEXITCODE){throw 'Account not created'}
} finally { $secret.Dispose() }
