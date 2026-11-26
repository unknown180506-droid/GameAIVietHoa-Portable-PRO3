# Game AI Viet Hoa Portable Pro 1.3.8
# Built-in Windows PowerShell 5.1 + .NET only. No Python, Node, pip, npm, or URLACL required.
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$WebRoot = Join-Path $Root 'www'
$Port = 8765
$MaxBodyBytes = 12MB

function Read-HttpRequest($Stream) {
    $HeaderStream = [IO.MemoryStream]::new()
    $a = 0; $b = 0; $c = 0; $d = 0
    while ($HeaderStream.Length -lt 65536) {
        $v = $Stream.ReadByte()
        if ($v -lt 0) { break }
        $HeaderStream.WriteByte([byte]$v)
        $a = $b; $b = $c; $c = $d; $d = $v
        if ($a -eq 13 -and $b -eq 10 -and $c -eq 13 -and $d -eq 10) { break }
    }
    $HeaderText = [Text.Encoding]::ASCII.GetString($HeaderStream.ToArray())
    $HeaderStream.Dispose()
    if (-not $HeaderText.EndsWith("`r`n`r`n")) { throw 'HTTP header không hoàn chỉnh.' }
    $Lines = $HeaderText.Substring(0, $HeaderText.Length - 4) -split "`r`n"
    $First = $Lines[0].Trim() -split '\s+'
    if ($First.Count -lt 2) { throw 'HTTP request line không hợp lệ.' }
    $Headers = @{}
    for ($i = 1; $i -lt $Lines.Count; $i++) {
        $Colon = $Lines[$i].IndexOf(':')
        if ($Colon -gt 0) { $Headers[$Lines[$i].Substring(0, $Colon).Trim().ToLowerInvariant()] = $Lines[$i].Substring($Colon + 1).Trim() }
    }
    $Length = 0
    if ($Headers.ContainsKey('content-length')) { if ($Headers['content-length'] -notmatch '^\d+$') { throw 'Content-Length không hợp lệ.' }; $Length = [int]$Headers['content-length'] }
    if ($Length -gt $MaxBodyBytes) { throw 'Request vượt quá giới hạn 12 MB.' }
    $BodyBytes = New-Object byte[] $Length
    $Read = 0
    while ($Read -lt $Length) {
        $n = $Stream.Read($BodyBytes, $Read, $Length - $Read)
        if ($n -le 0) { throw 'HTTP body bị ngắt giữa chừng.' }
        $Read += $n
    }
    $PathPart = ($First[1] -split '\?', 2)[0]
    $Path = [Uri]::UnescapeDataString($PathPart)
    return @{ Method = $First[0].ToUpperInvariant(); Path = $Path; Headers = $Headers; Body = [Text.Encoding]::UTF8.GetString($BodyBytes) }
}

function Write-HttpResponse($Client, [int]$Status, [string]$ContentType, [byte[]]$Bytes) {
    $Reason = switch ($Status) { 200 { 'OK' } 400 { 'Bad Request' } 403 { 'Forbidden' } 404 { 'Not Found' } 405 { 'Method Not Allowed' } 413 { 'Payload Too Large' } 500 { 'Internal Server Error' } default { 'OK' } }
    $Headers = "HTTP/1.1 $Status $Reason`r`nContent-Type: $ContentType`r`nContent-Length: $($Bytes.Length)`r`nConnection: close`r`nCache-Control: no-store`r`nX-Content-Type-Options: nosniff`r`nReferrer-Policy: no-referrer`r`nContent-Security-Policy: default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`r`n`r`n"
    $HeaderBytes = [Text.Encoding]::ASCII.GetBytes($Headers)
    $Stream = $Client.GetStream()
    $Stream.Write($HeaderBytes, 0, $HeaderBytes.Length)
    if ($Bytes.Length -gt 0) { $Stream.Write($Bytes, 0, $Bytes.Length) }
    $Stream.Flush()
}

function Write-Json($Client, [int]$Status, $Value) {
    $Json = ConvertTo-Json -InputObject $Value -Depth 40 -Compress
    Write-HttpResponse $Client $Status 'application/json; charset=utf-8' ([Text.Encoding]::UTF8.GetBytes($Json))
}

function Invoke-JsonApi([string]$Uri, [hashtable]$Headers, $Payload, [string]$Method = 'POST') {
    $Req = [System.Net.WebRequest]::Create($Uri)
    $Req.Method = $Method
    $Req.Accept = 'application/json'
    $Req.Timeout = 180000
    $Req.ReadWriteTimeout = 180000
    if ($Uri -like 'https://api.x.ai/v1/responses*' -or $Uri -like 'https://api.openai.com/v1/responses*') { $Req.Timeout = 900000; $Req.ReadWriteTimeout = 900000 }
    foreach ($Name in $Headers.Keys) { $Req.Headers[$Name] = [string]$Headers[$Name] }
    if ($Method -ne 'GET') {
        $Req.ContentType = 'application/json; charset=utf-8'
        $BodyBytes = [Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject $Payload -Depth 40 -Compress))
        $Req.ContentLength = $BodyBytes.Length
        $OutStream = $Req.GetRequestStream()
        try { $OutStream.Write($BodyBytes, 0, $BodyBytes.Length) } finally { $OutStream.Dispose() }
    }
    try {
        $Response = $Req.GetResponse()
        try {
            $Reader = [IO.StreamReader]::new($Response.GetResponseStream(), [Text.Encoding]::UTF8)
            try { $Text = $Reader.ReadToEnd() } finally { $Reader.Dispose() }
        } finally { $Response.Dispose() }
    } catch [Net.WebException] {
        $WebException = $_.Exception
        $ErrText = $WebException.Message
        if ($WebException.Response) {
            try {
                $ErrorReader = [IO.StreamReader]::new($WebException.Response.GetResponseStream(), [Text.Encoding]::UTF8)
                try { $ErrBody = $ErrorReader.ReadToEnd() } finally { $ErrorReader.Dispose() }
                if ($ErrBody) { $ErrText = $ErrBody }
                $Code = [int]$WebException.Response.StatusCode
                throw "HTTP $Code — $ErrText"
            } finally { $WebException.Response.Dispose() }
        }
        throw $ErrText
    }
    try { return ($Text | ConvertFrom-Json) }
    catch { throw "API trả về dữ liệu không phải JSON: $($Text.Substring(0, [Math]::Min(700, $Text.Length)))" }
}

function Get-ModelText($Data, [string]$Provider) {
    switch ($Provider) {
        'gemini' { $Text = (@($Data.candidates[0].content.parts | ForEach-Object { if ($_.text) { [string]$_.text } }) -join '') }
        'gemini_paid' { $Text = (@($Data.candidates[0].content.parts | ForEach-Object { if ($_.text) { [string]$_.text } }) -join '') }
        'anthropic' { $Text = (@($Data.content | ForEach-Object { if ($_.type -eq 'text' -and $_.text) { [string]$_.text } }) -join '') }
        'openai' {
            if ($Data.status -and $Data.status -ne 'completed') { throw "OpenAI Responses API chưa hoàn tất (status=$($Data.status)); hãy giảm số chuỗi mỗi lô hoặc tăng giới hạn đầu ra." }
            if ($Data.error) { throw "OpenAI API error: $($Data.error.message)" }
            $Text = (@($Data.output | ForEach-Object { if ($_.type -eq 'message') { @($_.content | ForEach-Object { if ($_.type -eq 'output_text' -and $_.text) { [string]$_.text } }) -join '' } }) -join '')
        }
        'cohere' { $Text = (@($Data.message.content | ForEach-Object { if ($_.text) { [string]$_.text } }) -join '') }
        'xai' {
            if ($Data.status -and $Data.status -ne 'completed') { throw "Grok Responses API chưa hoàn tất (status=$($Data.status)); hãy giảm số chuỗi mỗi lô hoặc tăng giới hạn đầu ra." }
            if ($Data.error) { throw "Grok API error: $($Data.error.message)" }
            $Text = (@($Data.output | ForEach-Object { if ($_.type -eq 'message') { @($_.content | ForEach-Object { if ($_.type -eq 'output_text' -and $_.text) { [string]$_.text } }) -join '' } }) -join '')
        }
        'ollama' { $Text = [string]$Data.message.content }
        default { $Text = [string]$Data.choices[0].message.content }
    }
    if ([string]::IsNullOrWhiteSpace($Text)) { throw "Nhà cung cấp $Provider không trả về văn bản. Kiểm tra model, hạn mức và API key." }
    return $Text
}

function Invoke-TranslationModel($Body) {
    $Provider = [string]$Body.provider
    $Model = [string]$Body.model
    $ApiKey = [string]$Body.apiKey
    $SystemPrompt = [string]$Body.systemPrompt
    $UserPrompt = [string]$Body.userPrompt
    $Temperature = 0.2
    if ($null -ne $Body.temperature) { $Temperature = [double]$Body.temperature }
    if ([string]::IsNullOrWhiteSpace($Model)) { throw 'Chưa nhập Model ID.' }

    switch ($Provider) {
        'gemini' {
            if (-not $ApiKey) { throw 'Gemini cần API key từ Google AI Studio.' }
            # Snapshot checked 2026-11-26 against the official Gemini model and pricing catalogs.
            $FreeGemini = @('gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite')
            if ($Model -notin $FreeGemini) { throw 'Đã chặn model Gemini ngoài danh sách Free Tier đã xác minh. Hãy tải lại danh sách model hoặc xem tài liệu giá hiện hành.' }
            $Uri = 'https://generativelanguage.googleapis.com/v1beta/models/' + [Uri]::EscapeDataString($Model) + ':generateContent'
            $Headers = @{ 'x-goog-api-key' = $ApiKey }
            $Payload = @{ systemInstruction = @{ parts = @(@{ text = $SystemPrompt }) }; contents = @(@{ role = 'user'; parts = @(@{ text = $UserPrompt }) }); generationConfig = @{ temperature = $Temperature; responseMimeType = 'text/plain' } }
        }
        'gemini_paid' {
            if (-not $ApiKey) { throw 'Gemini Paid API cần API key.' }
            if ($Model -match '^(gemini-3\.8-flash|gemini-3\.6-flash|gemini-3\.5-flash-lite|gemini-3\.1-flash-lite)$') { throw 'Model này thuộc nhóm Free; hãy chọn Google Gemini Free.' }
            $Uri = 'https://generativelanguage.googleapis.com/v1beta/models/' + [Uri]::EscapeDataString($Model) + ':generateContent'
            $Headers = @{ 'x-goog-api-key' = $ApiKey }
            $Payload = @{ systemInstruction = @{ parts = @(@{ text = $SystemPrompt }) }; contents = @(@{ role = 'user'; parts = @(@{ text = $UserPrompt }) }); generationConfig = @{ temperature = $Temperature; responseMimeType = 'text/plain' } }
        }
        'anthropic' {
            if (-not $ApiKey) { throw 'Claude API cần Anthropic API key.' }
            $Uri = 'https://api.anthropic.com/v1/messages'
            $Headers = @{ 'x-api-key' = $ApiKey; 'anthropic-version' = '2023-06-01' }
            # Claude Sonnet 5.5 API no longer accepts sampling parameters such as temperature.
            $Payload = @{ model = $Model; max_tokens = 8192; system = $SystemPrompt; messages = @(@{ role = 'user'; content = $UserPrompt }) }
        }
        'openai' {
            if (-not $ApiKey) { throw 'OpenAI API cần API key.' }
            # GPT-6 reasoning models use Responses; omit temperature/top_p and do not store request data.
            $Uri = 'https://api.openai.com/v1/responses'
            $Headers = @{ Authorization = "Bearer $ApiKey" }
            $Payload = @{ model = $Model; input = @(@{ role = 'developer'; content = $SystemPrompt }, @{ role = 'user'; content = $UserPrompt }); store = $false; max_output_tokens = 8192 }
            if ($Model -match '^(gpt-6|o[0-9])') { $Payload.reasoning = @{ effort = 'high' } }
        }
        'xai' {
            if (-not $ApiKey) { throw 'xAI API cần API key.' }
            # Grok 4.7 uses the recommended Responses API; keep prompts un-stored and use documented sampling defaults.
            $Uri = 'https://api.x.ai/v1/responses'
            $Headers = @{ Authorization = "Bearer $ApiKey" }
            $Payload = @{ model = $Model; input = @(@{ role = 'system'; content = $SystemPrompt }, @{ role = 'user'; content = $UserPrompt }); store = $false; max_output_tokens = 8192; reasoning = @{ effort = 'high' }; temperature = 0.7; top_p = 0.95 }
        }
        'openrouter' {
            if (-not $ApiKey) { throw 'OpenRouter cần API key. Chọn openrouter/free hoặc model có hậu tố :free.' }
            if ($Model -ne 'openrouter/free' -and -not $Model.EndsWith(':free', [StringComparison]::OrdinalIgnoreCase)) { throw 'Đã chặn model có thể tính phí. Chỉ chấp nhận openrouter/free hoặc model kết thúc bằng :free.' }
            $Uri = 'https://openrouter.ai/api/v1/chat/completions'
            $Headers = @{ Authorization = "Bearer $ApiKey"; 'HTTP-Referer' = 'http://127.0.0.1:8765'; 'X-Title' = 'Game AI Viet Hoa Portable Pro' }
            $Payload = @{ model = $Model; temperature = $Temperature; messages = @(@{ role = 'system'; content = $SystemPrompt }, @{ role = 'user'; content = $UserPrompt }) }
        }
        'cloudflare' {
            if (-not $ApiKey) { throw 'Cloudflare cần API token.' }
            if (-not $Body.accountId) { throw 'Cloudflare cần Account ID.' }
            if ($Model -ne '@cf/google/gemma-4-26b-a4b-it') { throw 'Bản Free chỉ bật @cf/google/gemma-4-26b-a4b-it. Không nhập model khác.' }
            $AccountId = [string]$Body.accountId
            if ($AccountId -notmatch '^[a-fA-F0-9]{20,40}$') { throw 'Account ID Cloudflare không hợp lệ.' }
            $Uri = "https://api.cloudflare.com/client/v4/accounts/$AccountId/ai/v1/chat/completions"
            $Headers = @{ Authorization = "Bearer $ApiKey" }
            $Payload = @{ model = $Model; temperature = $Temperature; messages = @(@{ role = 'system'; content = $SystemPrompt }, @{ role = 'user'; content = $UserPrompt }) }
        }
        'cohere' {
            if (-not $ApiKey) { throw 'Cohere cần API key.' }
            if ($Model -ne 'command-a-plus-05-2026') { throw 'Ứng dụng chỉ cho phép Command A+ miễn phí; các model Cohere khác bị chặn.' }
            $Uri = 'https://api.cohere.com/v2/chat'
            $Headers = @{ Authorization = "Bearer $ApiKey"; 'X-Client-Name' = 'Game AI Viet Hoa Portable Pro' }
            $Payload = @{ model = $Model; temperature = $Temperature; messages = @(@{ role = 'system'; content = $SystemPrompt }, @{ role = 'user'; content = $UserPrompt }) }
        }
        'ollama' {
            $Uri = 'http://127.0.0.1:11434/api/chat'
            $Payload = @{ model = $Model; stream = $false; messages = @(@{ role = 'system'; content = $SystemPrompt }, @{ role = 'user'; content = $UserPrompt }); options = @{ temperature = $Temperature } }
            $Headers = @{}
        }
        default { throw 'Nhà cung cấp không nằm trong danh sách miễn phí.' }
    }
    $Data = Invoke-JsonApi $Uri $Headers $Payload 'POST'
    return (Get-ModelText $Data $Provider)
}

function Get-Models($Body) {
    $Provider = [string]$Body.provider
    $Key = [string]$Body.apiKey
    switch ($Provider) {
        'gemini' {
            if (-not $Key) { throw 'Nhập Gemini API key trước khi tải model.' }
            $Data = Invoke-JsonApi 'https://generativelanguage.googleapis.com/v1beta/models' @{ 'x-goog-api-key' = $Key } $null 'GET'
            $FreeGemini = @('gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite')
            $Items = @($Data.models | Where-Object { $_.supportedGenerationMethods -contains 'generateContent' } | ForEach-Object {
                $Id = [string]$_.name
                if ($Id.StartsWith('models/')) { $Id = $Id.Substring(7) }
                if ($FreeGemini -contains $Id) { [pscustomobject]@{ id = $Id; label = [string]$_.displayName } }
            })
            return @{ models = $Items }
        }
        'gemini_paid' {
            if (-not $Key) { throw 'Nhập Gemini API key trước khi tải model.' }
            $Data = Invoke-JsonApi 'https://generativelanguage.googleapis.com/v1beta/models' @{ 'x-goog-api-key' = $Key } $null 'GET'
            $FreeGemini = @('gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite')
            $Items = @($Data.models | Where-Object { $_.supportedGenerationMethods -contains 'generateContent' } | ForEach-Object { $Id = [string]$_.name; if ($Id.StartsWith('models/')) { $Id = $Id.Substring(7) }; if ($Id -notin $FreeGemini) { [pscustomobject]@{ id = $Id; label = [string]$_.displayName + ' — paid/billing status depends on project' } } })
            return @{ models = $Items }
        }
        'anthropic' {
            if (-not $Key) { throw 'Nhập Anthropic API key trước khi tải model.' }
            $Data = Invoke-JsonApi 'https://api.anthropic.com/v1/models' @{ 'x-api-key' = $Key; 'anthropic-version' = '2023-06-01' } $null 'GET'
            return @{ models = @($Data.data | ForEach-Object { [pscustomobject]@{ id = [string]$_.id; label = [string]$_.display_name } }) }
        }
        'openai' {
            if (-not $Key) { throw 'Nhập OpenAI API key trước khi tải model.' }
            $Data = Invoke-JsonApi 'https://api.openai.com/v1/models' @{ Authorization = "Bearer $Key" } $null 'GET'
            return @{ models = @($Data.data | Where-Object { $_.id -match '^(gpt-|o[0-9])' } | ForEach-Object { [pscustomobject]@{ id = [string]$_.id; label = [string]$_.id } }) }
        }
        'xai' {
            if (-not $Key) { throw 'Nhập xAI API key trước khi tải model.' }
            $Data = Invoke-JsonApi 'https://api.x.ai/v1/models' @{ Authorization = "Bearer $Key" } $null 'GET'
            $ModelItems = if ($Data.data) { $Data.data } elseif ($Data.models) { $Data.models } else { @() }
            return @{ models = @($ModelItems | ForEach-Object { $Id = if ($_.id) { [string]$_.id } else { [string]$_.name }; if ($Id) { [pscustomobject]@{ id = $Id; label = $Id } } }) }
        }
        'openrouter' {
            if (-not $Key) { throw 'Nhập OpenRouter API key trước khi tải model.' }
            $Data = Invoke-JsonApi 'https://openrouter.ai/api/v1/models' @{ Authorization = "Bearer $Key" } $null 'GET'
            $Items = @($Data.data | Where-Object { ([string]$_.id).EndsWith(':free') -and [string]$_.pricing.prompt -eq '0' -and [string]$_.pricing.completion -eq '0' -and ($_.architecture.output_modalities -contains 'text') } | ForEach-Object { [pscustomobject]@{ id = [string]$_.id; label = [string]$_.name } })
            return @{ models = @(@{ id = 'openrouter/free'; label = 'Auto route — free models' }) + $Items }
        }
        'ollama' {
            $Data = Invoke-JsonApi 'http://127.0.0.1:11434/api/tags' @{} $null 'GET'
            $Items = @($Data.models | ForEach-Object { [pscustomobject]@{ id = [string]$_.name; label = [string]$_.name } })
            return @{ models = $Items }
        }
        'cohere' { return @{ models = @([pscustomobject]@{ id = 'command-a-plus-05-2026'; label = 'Command A+ — free until rate limits' }) } }
        'cloudflare' { return @{ models = @([pscustomobject]@{ id = '@cf/google/gemma-4-26b-a4b-it'; label = 'Google Gemma 4 26B A4B — Workers Free eligible' }) } }
        default { throw 'Provider không hợp lệ.' }
    }
}

function Get-StaticFile([string]$Path) {
    switch ($Path) {
        '/' { $File = Join-Path $WebRoot 'index.html'; $Type = 'text/html; charset=utf-8' }
        '/app.js' { $File = Join-Path $WebRoot 'app.js'; $Type = 'text/javascript; charset=utf-8' }
        '/styles.css' { $File = Join-Path $WebRoot 'styles.css'; $Type = 'text/css; charset=utf-8' }
        default { return $null }
    }
    if (-not (Test-Path -LiteralPath $File -PathType Leaf)) { return $null }
    return @{ bytes = [IO.File]::ReadAllBytes($File); type = $Type }
}

$Listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $Port)
try { $Listener.Start() } catch { Write-Host "Không thể mở cổng $Port. Hãy đóng ứng dụng đang dùng cổng này rồi chạy lại." -ForegroundColor Red; Read-Host 'Nhấn Enter để thoát'; exit 1 }
$Url = "http://127.0.0.1:$Port/"
Write-Host ''
Write-Host '====================================================' -ForegroundColor DarkCyan
Write-Host '  GAME AI VIỆT HÓA - PORTABLE PRO 1.3.8' -ForegroundColor Cyan
Write-Host '====================================================' -ForegroundColor DarkCyan
Write-Host "  Local URL: $Url" -ForegroundColor Green
Write-Host '  No Python / Node / npm / internet package required.' -ForegroundColor Gray
Write-Host '  API keys are kept in the browser page memory only.' -ForegroundColor Gray
Write-Host '  Local API rejects cross-origin requests.' -ForegroundColor Gray
Write-Host '  Close this window to stop the local server.' -ForegroundColor Gray
Write-Host ''
Start-Process $Url

try {
    while ($true) {
        $Client = $Listener.AcceptTcpClient()
        try {
            $Client.ReceiveTimeout = 190000
            $Client.SendTimeout = 190000
            $Stream = $Client.GetStream()
            $Request = Read-HttpRequest $Stream
            $HostHeader = [string]$Request.Headers['host']
            if ($HostHeader -notin @('127.0.0.1:8765','localhost:8765')) { throw 'Từ chối Host không hợp lệ.' }
            $OriginHeader = [string]$Request.Headers['origin']
            if ($OriginHeader -and $OriginHeader -notin @('http://127.0.0.1:8765','http://localhost:8765')) { throw 'Từ chối yêu cầu cross-origin.' }
            $FetchSite = [string]$Request.Headers['sec-fetch-site']
            if ($FetchSite -and $FetchSite -notin @('same-origin','none')) { throw 'Từ chối yêu cầu không cùng origin.' }
            $Path = $Request.Path
            if ($Request.Method -eq 'GET') {
                $Static = Get-StaticFile $Path
                if ($Static) { Write-HttpResponse $Client 200 $Static.type $Static.bytes }
                else { Write-Json $Client 404 @{ error = 'Không tìm thấy tài nguyên.' } }
            } elseif ($Request.Method -eq 'POST' -and $Path.StartsWith('/api/')) {
                if ([string]::IsNullOrWhiteSpace($Request.Body)) { throw 'Request body rỗng.' }
                $Body = $Request.Body | ConvertFrom-Json
                switch ($Path) {
                    '/api/translate' { $Content = Invoke-TranslationModel $Body; Write-Json $Client 200 @{ content = $Content } }
                    '/api/test' {
                        $TestBody = [pscustomobject]@{ provider = $Body.provider; model = $Body.model; apiKey = $Body.apiKey; accountId = $Body.accountId; temperature = 0.1; systemPrompt = 'You are a connection test. Reply with exactly READY.'; userPrompt = 'Reply with exactly READY.' }
                        $Content = Invoke-TranslationModel $TestBody
                        Write-Json $Client 200 @{ ok = $true; content = $Content.Trim() }
                    }
                    '/api/models' { Write-Json $Client 200 (Get-Models $Body) }
                    default { Write-Json $Client 404 @{ error = 'API route không tồn tại.' } }
                }
            } else { Write-Json $Client 405 @{ error = 'Method không được hỗ trợ.' } }
        } catch {
            try { Write-Json $Client 500 @{ error = $_.Exception.Message } } catch { }
        } finally {
            try { $Client.Close() } catch { }
        }
    }
} finally {
    $Listener.Stop()
}
