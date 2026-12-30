---
title: Python, uv and environments
description: The tools the course uses, and how to keep projects from breaking each other.
sidebar: { order: 1 }
---

## CLI, editor and IDE

| Tool | What it does | Example |
| --- | --- | --- |
| CLI (terminal) | Runs commands as text | PowerShell, Bash, zsh |
| Editor | Edits files | Nano, Notepad |
| Full IDE | Editor, debugger and tools for one language | PyCharm, IntelliJ |
| Extensible editor | Editor plus terminal, debugger and extensions | VS Code |

VS Code is the course default because one window covers editing, running and debugging. Learn the terminal early anyway. Servers usually have no screen to click on.

## Why virtual environments

Project A needs version 1 of a library and project B needs version 2. With one shared Python, one of them breaks. A **virtual environment** is a folder with its own Python and its own packages, so each project gets what it needs.

| Tool | Notes |
| --- | --- |
| `venv` + `pip` | Built into Python |
| Conda | Also manages non-Python packages. Comes with Anaconda (large) or Miniconda (small) |
| `uv` | Fast. Installs Python versions, creates environments and manages packages |

## Install uv

```bash
# macOS and Linux
curl -LsSf https://astral.sh/uv/install.sh | sh
```

```powershell
# Windows PowerShell
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```

Open a new terminal and check it with `uv --version`.

## Local environment

Create it inside the project. This is the right default for real work.

```bash
cd my-project
uv venv --python 3.12       # creates .venv
source .venv/bin/activate   # macOS and Linux
.venv\Scripts\activate      # Windows
uv pip install requests
deactivate
```

## Shared environment

For learning, you may prefer one environment used by many folders. Put it somewhere central and activate it by path.

```bash
uv venv ~/envs/learning --python 3.12
source ~/envs/learning/bin/activate
```

It saves disk space and setup time. The cost is that nobody can tell which project needs which package, so don't do this for anything you ship.

:::note[Added: let uv manage the project]
For a real project, `uv init` and `uv add requests` go further. They record dependencies in `pyproject.toml` and exact versions in `uv.lock`, so `uv sync` rebuilds the same environment anywhere. `uv run main.py` runs inside it without activating anything.

If you know Java, `pyproject.toml` plays the role of `pom.xml`.
:::

## Interview questions

<details>
<summary>Why not install packages into the system Python?</summary>

Projects would share versions and conflict, and on Linux and macOS you could break tools the operating system relies on.

</details>

<details>
<summary>Should .venv go into Git?</summary>

No. It's large and specific to one machine. Commit the dependency file and the lock file, and rebuild the environment from those.

</details>
