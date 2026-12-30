---
title: Files, users and permissions
description: Find your way around a server and control who can do what.
sidebar: { order: 1 }
---

Most servers and containers run Linux, so you'll need it to deploy or debug anything.

## Get a Linux machine

Multipass runs a full Ubuntu virtual machine on Windows, macOS or Linux.

```bash
multipass launch --name fde --cpus 2 --memory 2G --disk 10G
multipass shell fde          # log in. "exit" to leave
multipass list
multipass stop fde
multipass delete fde && multipass purge
```

With no version given you get the latest **LTS** release: long-term support, the kind servers use.

To share a folder with the VM:

```bash
multipass set local.privileged-mounts=true   # needed on Windows
multipass mount ~/code fde:/home/ubuntu/share
```

## The file system

There are no drive letters. Everything hangs off one root, `/`.

| Path | Holds |
| --- | --- |
| `/home/ubuntu` | Your files. `~` is short for it |
| `/root` | The root user's home |
| `/etc` | System configuration |
| `/var/log` | Logs |
| `/usr/bin` | Installed programs |
| `/tmp` | Temporary files, cleared from time to time |

A path starting with `/` is absolute. Anything else is relative to where you are.

| Command | Does |
| --- | --- |
| `pwd` | Shows where you are |
| `ls -la` | Lists everything, with details and hidden files |
| `cd ..`, `cd ~`, `cd -` | Up one, home, previous folder |
| `mkdir -p app/logs` | Makes nested folders |
| `cp -r src dest` | Copies a folder |
| `mv old new` | Moves or renames |
| `rm file`, `rm -r folder` | Deletes. There's no recycle bin |
| `cat f`, `less f`, `tail -f f` | Prints, pages, follows a file |
| `nano f` | Edits. Ctrl+X, Y, Enter to save |

Names starting with a dot, such as `.env`, are hidden from plain `ls`.

:::note[Added: search]
`grep -rn "ERROR" logs/` finds text in files. `find . -name "*.log"` finds files by name.
:::

## Users and groups

Every user has a number (UID), one **primary group**, and any number of **supplementary groups**.

```bash
whoami
id                             # your UID and groups
getent passwd ubuntu           # the user's account record
getent group sudo              # who's in a group

sudo adduser fdeapp            # create a user
sudo groupadd engineers        # create a group
sudo usermod -aG engineers fdeapp   # add the user to the group
```

:::caution[Don't forget the a]
`usermod -G` without `-a` **replaces** the user's groups. You can remove your own `sudo` access that way.
:::

**root** has UID 0 and can do anything. `sudo` runs one command as root, if your user is allowed to. `sudo -l` shows what you're allowed. `sudo -u fdeapp whoami` runs a command as another user.

Run applications as their own ordinary user, not as root. If the app is broken into, the attacker gets only that user's access.

## Permissions

```text
-rw-r--r-- 1 ubuntu engineers 120 Nov 15 10:00 a.txt
```

The first character is the type: `-` file, `d` directory. Then come three groups of three: **owner**, **group**, **others**. Each is read, write, execute.

| Letter | Number | On a file | On a directory |
| --- | --- | --- | --- |
| `r` | 4 | Read it | List names |
| `w` | 2 | Change it | Add or delete files |
| `x` | 1 | Run it | Enter it |

Add the numbers for each group: `rwx` is 7, `rw-` is 6, `r-x` is 5, `r--` is 4.

```bash
chmod u+x start.sh       # let the owner run it
chmod 640 config.yml     # owner rw, group r, others nothing
chmod -R 750 scripts/    # a folder and everything in it
sudo chown fdeapp a.txt  # change owner
sudo chgrp engineers a.txt   # change group
sudo chown fdeapp:engineers a.txt   # both
```

`777` lets everyone change the file. It's never the right fix.

## Interview questions

<details>
<summary>What does chmod 600 mean, and where have you seen it?</summary>

Only the owner can read and write. SSH refuses to use a private key with looser permissions.

</details>

<details>
<summary>A service gets "Permission denied" on a file it should read. What do you check?</summary>

Which user the service runs as, the file's owner and mode with `ls -l`, then every parent directory, because it needs `x` on each one to get through.

</details>
