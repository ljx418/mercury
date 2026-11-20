# GC-B6L-R6 Reproduction

Production source before R6:

```js
spawnSync("powershell.exe", ["-Command", script], {
  env: { ...process.env, NAVIA_B6_SCRATCH_ACL_TARGET: root },
})
```

PowerShell script:

```powershell
$target=$env:NAVIA_B6_SCRATCH_ACL_TARGET
```

Observed on the actual host:

```text
without WSLENV: target is null
with WSLENV declaration: target is the supplied value
```

The sealed preparation returned `prepared:false`, stable code
`B6_BROWSER_SCRATCH_ACL_INVALID`, cleanup `ok:true`, and no machine authority.
The publisher correctly refused to create a package because candidate lock and
precommit did not exist.
