[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'ReleaseConsumer.psm1') -Force
$module = Get-Module ReleaseConsumer
& $module {
    $script:FixtureSha = 'a' * 40
    $script:FixtureDigest = 'sha256:' + ('b' * 64)
    function Reset-Fixture {
        $script:FixtureRepo = [pscustomobject]@{ id = 1179212752; full_name = 'Xpotato1024/xpotato-site'; owner = [pscustomobject]@{ id = 190472511 } }
        $script:FixtureRun = [pscustomobject]@{
            id = 123; run_attempt = 1; name = 'vNext CI'; path = '.github/workflows/ci.yml'
            event = 'push'; status = 'completed'; conclusion = 'success'; head_sha = $script:FixtureSha; head_branch = 'main'
            repository = [pscustomobject]@{ id = 1179212752; full_name = 'Xpotato1024/xpotato-site' }
            pull_requests = @([pscustomobject]@{ head = [pscustomobject]@{ sha = $script:FixtureSha; repo = [pscustomobject]@{ id = 1179212752 } }; base = [pscustomobject]@{ ref = 'main' } })
        }
        $script:FixtureJobs = [pscustomobject]@{ jobs = @([pscustomobject]@{ name = 'producer'; status = 'completed'; conclusion = 'success' }) }
        $script:FixtureArtifact = [pscustomobject]@{ id = 456; name = 'site-release-123-1'; expired = $false; expires_at = [DateTimeOffset]::UtcNow.AddDays(30).ToString('o'); digest = $script:FixtureDigest; size_in_bytes = 1234 }
        $script:FixtureMissing = $false
    }
    $originalApi = ${function:Invoke-GitHubJson}
    function Invoke-GitHubJson {
        param($Client, $Path)
        $prefix = '/repos/' + (Get-LiveReleaseRepository)
        if ($Path -ceq $prefix) { return $script:FixtureRepo }
        if ($Path -ceq "$prefix/actions/runs/123/attempts/1") { return $script:FixtureRun }
        if ($Path -ceq "$prefix/actions/runs/123") { throw 'Mutable latest-attempt endpoint is forbidden by this fixture' }
        if ($Path -ceq "$prefix/actions/runs/123/attempts/1/jobs?per_page=100") { return $script:FixtureJobs }
        if ($Path -ceq "$prefix/actions/runs/123/artifacts?per_page=100&page=1") { return [pscustomobject]@{ artifacts = @(if (-not $script:FixtureMissing) { $script:FixtureArtifact }) } }
        throw "Unexpected fixture API path: $Path"
    }
    $client = [System.Net.Http.HttpClient]::new()
    function Check-Fixture {
        param([string]$Name, [scriptblock]$Mutate, [bool]$Reject = $true, [string]$Mode = 'Production')
        Reset-Fixture
        & $Mutate
        $rejected = $false
        try { $null = Get-GitHubRunContext -Mode $Mode -RunId '123' -RunAttempt 1 -ArtifactId '456' -SourceSha $script:FixtureSha -ExpectedDigest $script:FixtureDigest -Client $client }
        catch { $rejected = $true }
        if ($rejected -ne $Reject) { throw "Metadata fixture failed: $Name; rejected=$rejected" }
        $script:FixtureCount++
    }
    function Check-ReleaseProof {
        param([string]$ProducerSlug, [string]$RouteSlug, [string]$ProofSlug, [bool]$Reject)
        $record = [pscustomobject]@{
            schemaVersion = 1; releaseContract = 'xpotato-site-release-v1'; repository = $ProducerSlug
            sourceSha = $script:FixtureSha; serverAuthoritySha = '1a40b7fb990c19dcbc0650d2a0424590682f0c7f'
            workflowName = 'vNext CI'; workflowPath = '.github/workflows/ci.yml'; workflowRunId = '123'
            workflowRunAttempt = 1; gitRef = 'refs/heads/main'; event = 'push'; producerOs = 'Linux'
            nodeVersion = '22.18.0'; npmVersion = '11.19.0'; wranglerVersion = '4.151.3'
            wranglerConfigPath = 'apps/site/wrangler.jsonc'; productionEligible = $true
            validation = [pscustomobject]@{ source = 'PASS'; final = 'PASS'; reference = "https://github.com/$ProofSlug/actions/runs/123/attempts/1" }
        }
        $context = [pscustomobject]@{
            LiveRepository = $RouteSlug; Mode = 'Candidate'; SourceSha = $script:FixtureSha
            RunId = '123'; RunAttempt = 1; Event = 'push'; HeadBranch = 'main'; ProductionEligible = $true
        }
        $rejected = $false
        try { $null = Assert-ReleaseRecord $record $context } catch { $rejected = $true }
        if ($rejected -ne $Reject) { throw "Release proof fixture failed: $ProducerSlug / $RouteSlug / $ProofSlug" }
        $script:FixtureCount++
    }
    try {
        $script:FixtureCount = 0
        Check-Fixture 'successful selected attempt survives a newer attempt' {} $false
        Check-Fixture 'same-run main candidate' { $script:FixtureRun.status = 'in_progress'; $script:FixtureRun.conclusion = $null } $false 'Candidate'
        Check-Fixture 'same-repository PR candidate' { $script:FixtureRun.event = 'pull_request'; $script:FixtureRun.head_branch = 'feature'; $script:FixtureRun.status = 'in_progress'; $script:FixtureRun.conclusion = $null } $false 'Candidate'
        Check-Fixture 'PR cannot become production' { $script:FixtureRun.event = 'pull_request' }
        Check-Fixture 'incomplete production run' { $script:FixtureRun.status = 'in_progress' }
        Check-Fixture 'failed production run' { $script:FixtureRun.conclusion = 'failure' }
        Check-Fixture 'wrong branch' { $script:FixtureRun.head_branch = 'feature' }
        Check-Fixture 'wrong event' { $script:FixtureRun.event = 'workflow_dispatch' }
        Check-Fixture 'source mismatch' { $script:FixtureRun.head_sha = 'c' * 40 }
        Check-Fixture 'run mismatch' { $script:FixtureRun.id = 124 }
        Check-Fixture 'attempt mismatch' { $script:FixtureRun.run_attempt = 2 }
        Check-Fixture 'repository mismatch' { $script:FixtureRun.repository.full_name = 'other/repo' }
        Check-Fixture 'repository run mismatched stable ID' { $script:FixtureRun.repository.id = 1179212753 }
        Check-Fixture 'live slug reuse with mismatched stable ID' { $script:FixtureRepo.id = 1179212753 }
        Check-Fixture 'live owner mismatched despite matching repo ID' { $script:FixtureRepo.owner.id = 362107190 }
        Check-Fixture 'workflow path mismatch' { $script:FixtureRun.path = '.github/workflows/other.yml' }
        Check-Fixture 'workflow name mismatch' { $script:FixtureRun.name = 'Other CI' }
        Check-Fixture 'producer failed' { $script:FixtureJobs.jobs[0].conclusion = 'failure' }
        Check-Fixture 'producer not finished' { $script:FixtureJobs.jobs[0].status = 'in_progress' }
        Check-Fixture 'artifact ID mismatch' { $script:FixtureArtifact.id = 457 }
        Check-Fixture 'missing artifact' { $script:FixtureMissing = $true }
        Check-Fixture 'digest mismatch' { $script:FixtureArtifact.digest = 'sha256:' + ('c' * 64) }
        Check-Fixture 'expired flag' { $script:FixtureArtifact.expired = $true }
        Check-Fixture 'expiry date elapsed' { $script:FixtureArtifact.expires_at = [DateTimeOffset]::UtcNow.AddDays(-1).ToString('o') }
        Check-Fixture 'artifact attempt mismatch' { $script:FixtureArtifact.name = 'site-release-123-2' }
        Check-Fixture 'fork PR rejected' { $script:FixtureRun.event = 'pull_request'; $script:FixtureRun.pull_requests[0].head.repo.id = 1179212753 } $true 'Candidate'
        Check-Fixture 'PR source association mismatch' { $script:FixtureRun.event = 'pull_request'; $script:FixtureRun.pull_requests[0].head.sha = 'c' * 40 } $true 'Candidate'
        Check-Fixture 'PR wrong base' { $script:FixtureRun.event = 'pull_request'; $script:FixtureRun.pull_requests[0].base.ref = 'other' } $true 'Candidate'
        $saved = @{}
        foreach ($key in @('GITHUB_ACTIONS', 'GITHUB_REPOSITORY', 'GITHUB_REPOSITORY_ID', 'GITHUB_REPOSITORY_OWNER_ID')) {
            $saved[$key] = [Environment]::GetEnvironmentVariable($key)
        }
        try {
            $env:GITHUB_ACTIONS = 'true'
            $env:GITHUB_REPOSITORY = 'xpotato-site/xpotato-site'
            $env:GITHUB_REPOSITORY_ID = '1179212752'
            $env:GITHUB_REPOSITORY_OWNER_ID = '362107190'
            $organization = {
                $script:FixtureRepo.full_name = 'xpotato-site/xpotato-site'
                $script:FixtureRepo.owner.id = 362107190
                $script:FixtureRun.repository.full_name = 'xpotato-site/xpotato-site'
            }
            Check-Fixture 'organization candidate uses destination API route' $organization $false 'Candidate'
            Check-Fixture 'organization production still blocked' $organization $true 'Production'
            Check-Fixture 'legacy run identity is not relabeled by destination route' {
                $script:FixtureRepo.full_name = 'xpotato-site/xpotato-site'
                $script:FixtureRepo.owner.id = 362107190
            } $true 'Candidate'
            $env:GITHUB_REPOSITORY_OWNER_ID = '190472511'
            Check-Fixture 'destination runner with old owner ID fails closed' $organization $true 'Candidate'
        } finally {
            foreach ($key in $saved.Keys) { [Environment]::SetEnvironmentVariable([string]$key, $saved[$key]) }
        }
        Check-ReleaseProof 'Xpotato1024/xpotato-site' 'Xpotato1024/xpotato-site' 'Xpotato1024/xpotato-site' $false
        Check-ReleaseProof 'xpotato-site/xpotato-site' 'xpotato-site/xpotato-site' 'xpotato-site/xpotato-site' $false
        Check-ReleaseProof 'Xpotato1024/xpotato-site' 'xpotato-site/xpotato-site' 'Xpotato1024/xpotato-site' $true
        Check-ReleaseProof 'xpotato-site/xpotato-site' 'xpotato-site/xpotato-site' 'Xpotato1024/xpotato-site' $true
        Write-Output "Metadata fixtures PASS: $($script:FixtureCount); network/build count=0"
    } finally {
        $client.Dispose()
        ${function:Invoke-GitHubJson} = $originalApi
    }
}
