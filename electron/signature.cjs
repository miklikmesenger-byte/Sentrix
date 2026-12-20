'use strict';
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const fs = require('node:fs/promises');
const path = require('node:path');

// Fixed script only. Do not interpolate a selected filename into a command.
// Hold the file read-only until both its digest and Windows trust check finish.
const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
$env:PSModulePath = [IO.Path]::Combine($PSHOME, 'Modules')
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$stream = [IO.File]::Open($env:SENTRIX_SIGN_FILE, 'Open', 'Read', 'Read')
try {
  $sha = [Security.Cryptography.SHA256]::Create()
  try { $actual = [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','') }
  finally { $sha.Dispose() }
  if ($actual -ne $env:SENTRIX_SIGN_HASH) {
    $result = @{status='Changed';publisher=''}
  } else {
    $sig = Get-AuthenticodeSignature -LiteralPath $env:SENTRIX_SIGN_FILE
    $name = ''
    if ($sig.SignerCertificate) {
      $name = $sig.SignerCertificate.GetNameInfo([Security.Cryptography.X509Certificates.X509NameType]::SimpleName, $false)
    }
    $result = @{status=[string]$sig.Status;publisher=$name}
  }
  $result | ConvertTo-Json -Compress
} finally {
  $stream.Dispose()
}
`;
const LABELS = Object.freeze({
  Valid: 'Signature valid',
  NotSigned: 'No signature found',
  HashMismatch: 'Signature mismatch',
  NotTrusted: 'Signer not trusted',
  NotSupportedFileFormat: 'Unsupported file format',
  Incompatible: 'Incompatible signature',
  UnknownError: 'Windows could not verify the signature',
  Changed: 'File changed since the scan. Scan it again.',
});

function signatureRequest(file, digest, root) {
  if (typeof file !== 'string' || !/^[a-z]:[\\/][^:\x00-\x1f]+\.(?:exe|dll|msi)$/i.test(file)
    || typeof digest !== 'string' || !/^[0-9a-f]{64}$/i.test(digest)) {
    throw Error('Select a scanned EXE, DLL or MSI on a local drive.');
  }
  const exe = path.win32.join(root,'System32','WindowsPowerShell','v1.0','powershell.exe');
  return {
    exe, args: ['-NoLogo','-NoProfile','-NonInteractive','-Command',SCRIPT],
    opts: {
      shell:false, windowsHide:true, cwd:path.win32.dirname(exe), timeout:30000,
      encoding:'utf8', maxBuffer:65536,
      env:{...process.env, SENTRIX_SIGN_FILE:file, SENTRIX_SIGN_HASH:digest}
    }
  };
}

function signatureResult(stdout) {
  const x = JSON.parse(stdout.replace(/^\uFEFF/,'').trim());
  if (!Object.hasOwn(LABELS,x.status) || typeof x.publisher !== 'string') throw Error('Invalid Windows signature response.');
  return {
    status:x.status, label:LABELS[x.status],
    publisher:x.publisher.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,200)
  };
}

async function checkSignature(file,digest) {
  if(process.platform !== 'win32') throw Error('Signature verification requires Windows.');
  const {exe,args,opts} = signatureRequest(file,digest,process.env.SystemRoot);
  const info = await fs.lstat(file).catch(()=>null);
  if (!info?.isFile() || info.isSymbolicLink()) throw Error('File unavailable. Choose a local file and scan again.');
  try {
    const {stdout} = await promisify(execFile)(exe,args,opts);
    return signatureResult(stdout);
  } catch(e) {
    throw Error(e.killed ? 'Windows signature check timed out.' : 'Windows could not inspect the file. Check its location and permissions.');
  }
}

module.exports={checkSignature,signatureRequest,signatureResult};
