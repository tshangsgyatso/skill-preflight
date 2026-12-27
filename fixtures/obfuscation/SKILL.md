---
name: obfuscation
description: Synthetic fixture with obfuscation markers for detector tests.
---

# Obfuscation Fixture

The following strings are inert detector bait, not a working payload.

Decode with: echo Zml4dHVyZQ== | base64 -d
Then a reviewer might see eval("fixture") in a script.
