---
title: EC2 and SSH
description: Launch a server and log in to it.
sidebar: { order: 2 }
---

A **server** is a computer that listens for requests. Your laptop can be one, but it sleeps, moves between networks and has no fixed address. **EC2** rents you a virtual machine that stays on.

A **port** is a numbered door on a machine. SSH listens on 22, HTTP on 80, HTTPS on 443 and Postgres on 5432. Attackers scan the internet for open ports all day, so open only what you need.

## Launch an instance

In the EC2 console, choose **Launch instance** and set:

| Setting | For a lab |
| --- | --- |
| Name | `fde-lab` |
| Image (AMI) | Ubuntu, latest LTS |
| Instance type | A small one marked free tier eligible |
| Key pair | Create one and download the `.pem` file. You can't download it again |
| Network | Allow SSH from **My IP** |
| Storage | The default |

:::caution[Don't allow SSH from anywhere]
`0.0.0.0/0` means the whole internet. Login attempts start within minutes.
:::

## Connect

SSH (secure shell) gives you an encrypted terminal on another machine. The instance has the public half of the key pair, and you hold the private half.

```bash
chmod 600 fde-lab.pem
ssh -i fde-lab.pem ubuntu@<public-ip>
```

Ubuntu images use the name `ubuntu`. Amazon Linux uses `ec2-user`.

| Error | Likely cause |
| --- | --- |
| `Connection timed out` | Security group, or no public IP |
| `Permission denied (publickey)` | Wrong key or wrong username |
| `Permissions are too open` | Run `chmod 600` on the key |

On Windows with Multipass, a mounted folder can ignore `chmod`. Copy the key into the VM's own disk first, such as `~/.ssh/`.

## Stop or terminate

| Action | Server | Disk | You pay for |
| --- | --- | --- | --- |
| **Stop** | Off, can restart | Kept | Disk |
| **Terminate** | Gone | Deleted by default | Nothing |

A stopped instance usually gets a different public IP when it starts again. For a fixed one, see [Elastic IP](/chapters/12-aws-networking/addresses/#elastic-ip).

:::note[Added: SSH is no longer the default choice]
Session Manager gives you a terminal with no open port and no key files. It's covered under [private subnets](/chapters/12-aws-networking/private-subnets/#session-manager).
:::

## Interview question

<details>
<summary>You launched a web server but the browser can't reach it. What do you check?</summary>

Is the app running and listening on `0.0.0.0`, not `127.0.0.1`? Does the security group allow the port? Does the instance have a public IP? Does its subnet route to an internet gateway? Work outward from the app.

</details>
