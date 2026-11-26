'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
let checks = 0;
function assert(condition, message) {
  checks++;
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`PASS: ${message}`);
}
function read(rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }
const workflow = read('.github/workflows/build-windows-portable.yml');
const packageScript = read('BUILD_PORTABLE_PACKAGE.ps1');
const project = read('Launcher/GameAIVietHoa.Launcher.csproj');
const bat = read('BUILD_PORTABLE_EXE.bat');
const version = read('VERSION.txt');
assert(workflow.includes("dotnet-version: '10.0.x'"), '.NET 10 SDK is pinned in CI');
assert(workflow.includes("runs-on: windows-latest"), 'EXE is built on a Windows runner');
assert(workflow.includes('node tests/smoke.js'), 'translation smoke tests run in CI');
assert(workflow.includes('node tests/build-config-check.js'), 'packaging configuration test runs in CI');
assert(workflow.includes('actions/upload-artifact@v4'), 'portable ZIP is uploaded as a workflow artifact');
assert(workflow.includes('gh release create'), 'tag builds publish a GitHub Release');
assert(workflow.includes('SHA256SUMS.txt'), 'CI emits a SHA-256 checksum');
assert(project.includes('<RuntimeIdentifier>win-x64</RuntimeIdentifier>'), 'launcher targets Windows x64');
assert(project.includes('<SelfContained>true</SelfContained>'), 'launcher is self-contained');
assert(project.includes('<PublishSingleFile>true</PublishSingleFile>'), 'launcher is published as a single file');
assert(packageScript.includes('GameAIVietHoa.exe'), 'portable package contains the EXE');
assert(packageScript.includes('www/index.html') || packageScript.includes("'www'"), 'portable package contains web UI');
assert(packageScript.includes('Get-FileHash'), 'package manifest records executable SHA-256');
assert(bat.includes('BUILD_PORTABLE_PACKAGE.ps1'), 'local Windows build invokes package assembler');
assert(version.includes('1.3.8'), 'version metadata matches 1.3.8');
console.log(`PASS: ${checks} build configuration assertions.`);
