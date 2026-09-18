# Things that fail silently on this machine

Windows 10, Git Bash, PowerShell 5.1.19041.7663, no WSL in play. Everything below was **measured on
this workstation on 2026-09-11**, and every entry has one property in common: **it does not error. It
returns something that looks normal and is wrong.**

## Shell

- **⚠ `cmd /c` IN GIT BASH RUNS NOTHING AND HANGS.** MSYS rewrites the single-letter `/c` into a
  drive root before `cmd.exe` sees it, so `cmd.exe` finds no switch and starts an **interactive**
  shell. Measured: `cmd /c "exit 7"` printed the cmd.exe banner and a prompt and sat there until the
  120-second tool timeout; `cmd //c "exit 7"` returns **7** immediately. Write `cmd //c` — not
  because the doubled slash escapes translation, but because `//c` is itself translated, to exactly
  `/c`. Redirecting `< /dev/null` turns the hang into a silent success instead, which is worse.
  **This is a Git Bash problem only.** `.claude/launch.json` spawns the React client with a literal
  `cmd /c` and that is correct — it is executed directly by Windows, where no path translation
  happens. Do not "fix" it to `//c`.
- **⚠ A `grep` PATTERN STARTING WITH `-` IS EATEN AS AN OPTION AND THE FILENAME BECOMES THE PATTERN.**
  There is no usage message. Measured: `grep "-b" file` takes `-b` as `--byte-offset`, takes `file`
  as the pattern, and reads **stdin** — so it hangs on a terminal and exits **1 with no output**
  when stdin is closed. Both `grep` and `grep -v` come back empty and a check built on either goes
  green having done nothing. Use `grep -e "$P"` or `grep -- "$P"`. Be suspicious of any check that
  passes the first time you run it against a tree you know is dirty.
- **`tr -d '[:space:]'` deletes newlines too.** Measured: `printf 'a\nb\n'` through it leaves 2
  characters. Use `tr -d '\r\n'` when you meant line endings.
- **⚠ `node` DOES NOT UNDERSTAND MSYS PATHS AND INVENTS A PLAUSIBLE ONE.** Measured:
  `node -e "path.resolve('/d/x')"` returns **`C:\d\x`** — a real-looking path on the current drive
  that does not exist, reported later as an ordinary `ENOENT` that reads like a missing file rather
  than a mangled one. Pass Windows paths (`D:/Programming/...`) to any native program, node included.
- **A doubled backslash written through a bash heredoc arrives single.** Measured both quoted and
  unquoted: `a\\b` in the heredoc lands as `a\b` in the file. Anything where a backslash is
  load-bearing — a regex, a Windows path, a C# string literal — goes through the file tools, not
  through a heredoc and not through `node -e`.

## PowerShell 5.1

- **No `&&`, `||`, `??`, or ternary.** They are parse errors, not warnings, and the parse error names
  a character offset rather than the operator. Chain with `;` and `if ($?)`.
- **⚠ `[ordered]` HASHTABLES ARE INDEXED BY POSITION WHEN THE KEY IS AN INTEGER.** Measured on an
  empty map: `$h[99] = 'x'` throws `ArgumentOutOfRangeException: index`, and `$h[99]` afterwards
  reads back empty rather than erroring. Any map keyed by a numeric id — an endpoint number, a line
  number — must have string keys.
- **`python` resolves to the Microsoft Store stub** at
  `C:\Users\<you>\AppData\Local\Microsoft\WindowsApps\python.exe`, so `command -v python` and
  `where python` both succeed. Running it prints a Store advertisement instead of a version. There
  is no Python on this machine. Use Node or PowerShell.
- **Stop before `Read-Host`, `Get-Credential` or `Out-GridView`.** Nothing here is interactive; they
  read EOF and the script carries on with an empty answer.

## ⚠ GIT IS BLIND TO MOST OF THIS REPOSITORY

`git ls-files server-dotnet` returns **0**; add `--others --exclude-standard` and it returns **315**.
Both measured 2026-09-11. `the-two-servers.md` covers why; this is what it does to your commands.

**Every sweep built on `git ls-files`, `git diff`, `git status --porcelain` without
`--untracked-files=all`, or "show me what changed" sees none of the .NET port.** A syntax check, a
review pass, a hand-off summary, a pre-commit count — all of them report clean over 251 untracked
`.cs` files. This is not a corner case here; it is the normal state of the biggest codebase in the
tree. Build file lists with `--cached --others --exclude-standard`.

- **`core.ignorecase` is `true` here.** A rename that changes only capitalisation is invisible to
  git, and a namespace, file name or `using` whose case does not match the directory on disk compiles
  and runs on this machine. Whether anything ever builds this on a case-sensitive filesystem is
  **unverified** — `.github/` is untracked and was not read.
- **`git diff --stat` draws an all-minus bar for any heavily-negative change.** The bar is
  proportional, not literal, so a file that merely shrank reads as deleted. Ask with
  `--name-status` or `--diff-filter=D`.

## Asking rather than assuming

**When an instruction has two readings, ask before acting, and name the destination in the sentence
that decides** — which backend, which module, which database. The two backends implement the same
endpoint list, so "fix the appointments check-in" is ambiguous until somebody says which side.
