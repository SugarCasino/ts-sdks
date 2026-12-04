---
'@sugarcasino/codemod': patch
---

Harden target and file name handling.

- Refuse a symbolic link as a single-file target: the Codemod engine would write through it to a file outside the repository whose Git state was never checked. Pass the file it points to.
- The clean-file Git check reads file names literally, so an untracked or modified file named like a Git pathspec (for example `:(top)app.ts`) is no longer reported as clean.
- `--print` output and migration warnings replace control characters in file names with `?`, so a crafted name cannot rewrite the terminal. The Codemod engine's own diff header still prints the raw name.
