---
title: Processes, jobs and signals
description: See what's running, keep it running, and stop it cleanly.
sidebar: { order: 2 }
---

## Look at processes

Each process has an ID (**PID**) and a parent (**PPID**). A command you type is a child of your shell.

```bash
ps -ef                     # every process, with parents
ps aux | grep loop.py      # find one, with CPU and memory
top                        # live view. htop is nicer
ss -tlnp                   # which process is listening on which port
```

`ss` answers "port 8000 is already in use".

## Foreground and background

```bash
python loop.py        # foreground: holds your terminal
python loop.py &      # background: prints the job number and PID
jobs                  # jobs started from this shell
fg %1                 # bring job 1 back
```

- **Ctrl+C** interrupts the foreground program.
- **Ctrl+Z** suspends it. It's paused, not finished. `bg` resumes it in the background and `fg` in the foreground.

A background job usually dies when you close the terminal. `nohup` prevents that:

```bash
nohup python loop.py > app.log 2>&1 &
```

It ignores the hang-up signal. Without a redirect, output goes to `nohup.out`.

:::note[Added: use systemd for real services]
`nohup` is fine for a quick job. A service should be managed by **systemd**, which restarts it after a crash or reboot. `systemctl status myapp` shows its state and `journalctl -u myapp -f` follows its logs.
:::

## Signals

A signal is a short notice sent to a process.

| Signal | Number | Sent by | Meaning | Can be caught |
| --- | --- | --- | --- | --- |
| SIGHUP | 1 | Closing the terminal | Hang up. Many services reload config | Yes |
| SIGINT | 2 | Ctrl+C | Interrupt | Yes |
| SIGTERM | 15 | `kill PID` | Please stop | Yes |
| SIGTSTP | 20 | Ctrl+Z | Pause | Yes |
| SIGKILL | 9 | `kill -9 PID` | Stop now | **No** |

Despite its name, `kill` just sends a signal.

:::caution[kill -9 is the last resort]
The process gets no chance to finish a write, close connections or release a lock. Send plain `kill` first and give it a few seconds.
:::

## Shut down cleanly

Catch the signal, stop taking new work, finish what's in progress, then exit.

```py
import signal, time

running = True

def stop(signum, frame):
    global running
    print(f"got {signal.Signals(signum).name}, finishing up", flush=True)
    running = False

signal.signal(signal.SIGTERM, stop)
signal.signal(signal.SIGINT, stop)

while running:
    time.sleep(1)          # one unit of work

print("connections closed", flush=True)
```

The handler only sets a flag. The loop does the cleanup, so nothing is cut off halfway.

This matters in containers. `docker stop` and Kubernetes send SIGTERM, wait a while (10 and 30 seconds by default), then send SIGKILL.

`flush=True` is there because Python holds back output when it's going to a file, so the last lines can be lost.

## Interview questions

<details>
<summary>What is the difference between kill and kill -9?</summary>

`kill` sends SIGTERM, which a program can catch to clean up. `kill -9` sends SIGKILL, which the kernel acts on directly, so the program can't react.

</details>

<details>
<summary>What is a zombie process?</summary>

One that has finished but whose parent hasn't collected its exit status. It uses no CPU or memory beyond an entry in the process table. The fix is in the parent.

</details>
