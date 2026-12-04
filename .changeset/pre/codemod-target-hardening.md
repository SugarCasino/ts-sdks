---
'@sugarcasino/codemod': patch
---

Harden how targets and file names are handled.

- A single-file target that is a symbolic link is refused. The Codemod engine writes through the link, which could change a file outside the repository whose Git state was never checked. Pass the file it points to instead.
- The clean-file Git check treats the file name literally, so an untracked or modified file whose name looks like a Git pathspec (for example `:(top)app.ts`) is no longer reported as clean.
- `--print` output and migration warnings replace control characters in file names with `?`, so a crafted file name cannot move the cursor or rewrite earlier terminal lines. The Codemod engine's own diff header still prints the name as is.
