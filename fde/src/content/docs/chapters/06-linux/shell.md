---
title: Redirection, scripts and environment variables
description: Control output, automate commands and configure programs.
sidebar: { order: 3 }
---

## Redirecting output

A program has two outputs: **standard output** (1) for results and **standard error** (2) for problems.

| Syntax | Effect |
| --- | --- |
| `cmd > out.log` | Write output to a file, replacing it |
| `cmd >> out.log` | Append |
| `cmd 2> err.log` | Errors only |
| `cmd > all.log 2>&1` | Both to one file |
| `cmd1 \| cmd2` | Send output into another command |
| `cmd > /dev/null` | Throw it away |

:::caution[Order matters]
`2>&1` means "send errors to wherever output goes **now**". So `cmd 2>&1 > all.log` leaves errors on the screen.
:::

## Shell scripts

A script is a file of commands.

```bash
#!/usr/bin/env bash
set -euo pipefail

name="${1:-world}"          # first argument, or a default
today="$(date +%F)"         # output of a command
mkdir -p logs

for svc in api worker; do
  echo "$today starting $svc for $name" >> "logs/$svc.log"
done

if [[ -f .env ]]; then
  echo "found .env"
else
  echo "no .env" >&2
  exit 1
fi
```

```bash
chmod +x start.sh
./start.sh Asha
```

- The first line, the **shebang**, says which program runs the script.
- `$(command)` is replaced by the command's output.
- No spaces around `=`. `name = x` tries to run a program called `name`.
- Put variables in double quotes, or a filename with a space becomes two arguments.

:::note[Added: set -euo pipefail]
By default a script carries on after an error. `-e` stops at the first failure, `-u` stops on an undefined variable, and `pipefail` notices a failure in the middle of a pipe. Start every script with it.
:::

## Environment variables

Every process has a set of named values, passed down to its children. They configure a program without changing its code.

```bash
APP_ENV=dev                 # this shell only
export APP_ENV=dev          # this shell and its children
APP_ENV=test python app.py  # just this one command
echo "$APP_ENV"
env | grep APP              # list
unset APP_ENV
```

Without `export`, a Python program you start can't see the variable, because it's a child process.

```python
import os
os.environ.get("APP_ENV", "dev")   # 'dev'
```

`os.environ["APP_ENV"]` raises `KeyError` if it's missing. For a required setting that's better, because the program fails at startup and not halfway through.

`PATH` is the list of folders searched for commands. "Command not found" means the program isn't in any of them.

## .env files

```bash
set -a          # export everything defined from here on
source .env     # run the file in this shell
set +a          # back to normal
```

`source` matters. Running `./file.sh` starts a child process, and a child can't change its parent's variables.

:::caution[Keep secrets out of Git]
Add `.env` to `.gitignore` and commit an `.env.example` with empty values. If a key is ever pushed, replace it. Deleting the file doesn't remove it from history.
:::

## Interview question

<details>
<summary>Why configure an app with environment variables?</summary>

The same build runs in development, test and production with different settings, and secrets stay out of the code. Containers and cloud services all support it.

</details>
