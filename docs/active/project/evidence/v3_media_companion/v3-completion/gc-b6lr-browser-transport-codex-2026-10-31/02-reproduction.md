# Reproduction

The checkpoint reproduced the defects without Chrome, Cookie, Runtime or
network actions.

```json
{"seenPort":0,"contextHasPages":false,"nestedContextHasPages":true}
```

The first field proves the dynamic-CDP branch polls zero. The remaining fields
prove that the returned Windows context is the control wrapper rather than the
native context expected by the runner.

Resolving the real candidate shape with a configured Windows Chrome and WSL
`/tmp` roots returned:

```json
{"ok":false,"codes":["B6_BROWSER_PATH_CONVERSION_FAILED"],"transport":"windows_cdp"}
```

The submitted focused suite was rerun and passed `23/23`; this confirms the
false-green is in oracle coverage rather than nondeterministic test failure.
