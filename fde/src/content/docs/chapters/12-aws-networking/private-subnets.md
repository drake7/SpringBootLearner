---
title: Private subnets, NAT and Session Manager
description: Keep servers off the internet, and still update and reach them.
sidebar: { order: 3 }
---

Put databases and application servers in private subnets. Nobody can attack an address they can't reach. That leaves two problems: the server still needs updates, and you still need to log in.

## NAT gateway: out, but not in

A **NAT gateway** lets private machines start connections to the internet. It replaces their private address with its own public one, and passes replies back. A connection started from outside has nowhere to go.

Two pieces, in two different places:

1. The **NAT gateway** goes in the **public** subnet, with an Elastic IP. It needs the internet gateway to work.
2. The **private** subnet's route table sends `0.0.0.0/0` to the NAT gateway.

| Subnet | `0.0.0.0/0` goes to |
| --- | --- |
| Public | Internet gateway |
| Private | NAT gateway |

:::caution[The usual mistake]
Putting the NAT gateway in the private subnet. It then sends traffic to itself and nothing works.
:::

| | Internet gateway | NAT gateway |
| --- | --- | --- |
| Connections in | Yes | No |
| Connections out | Yes | Yes |
| Machine needs a public IP | Yes | No |
| Cost | Free, apart from data | Hourly, plus every GB |

In US regions a NAT gateway costs $0.045 an hour, about $33 a month before data, even when idle ([pricing](https://aws.amazon.com/vpc/pricing/)). Delete it after a lab, then release its Elastic IP.

:::note[Zonal and regional]
The standard NAT gateway lives in one zone, so production setups use one per zone. Since November 2025 there's also a [regional NAT gateway](https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateways-regional.html) that spreads across zones by itself and needs no public subnet. You're billed for each zone it's active in.
:::

:::note[Added: VPC endpoints]
Traffic to S3 doesn't need to go through NAT. A **gateway endpoint** for S3 is free and keeps it inside AWS. This is one of the easiest savings on a bill.
:::

## Getting in

### The old way: a bastion

A small server in the public subnet that you SSH into first, then hop to the private one. It works, but it's one more machine to patch, with an open port and keys to manage.

### Session Manager

AWS Systems Manager opens a terminal in your browser or CLI. The server runs an **agent** that calls **out** to AWS and waits for work. There's no inbound port, no public IP and no key file, and every session can be logged.

It needs three things:

1. **The agent.** Already on Amazon Linux and Ubuntu images from AWS.
2. **A role.** In IAM, create a role for EC2 with the policy `AmazonSSMManagedInstanceCore`, and attach it to the instance.
3. **A way out**, through a NAT gateway or VPC endpoints.

```bash
aws ssm start-session --target i-0123456789abcdef0
```

### If the instance doesn't appear

Check in this order:

- Is the role attached, with the right policy? The instance may need a reboot to pick it up quickly.
- Does the private subnet's route table point to the NAT gateway?
- Is the NAT gateway in a public subnet, and does its state say Available?
- Does the security group allow **outbound** HTTPS on 443?

No inbound rule is needed. If someone suggests opening port 22, they're solving a different problem.

## A sensible default layout

| Part | Subnet | Allows in |
| --- | --- | --- |
| Load balancer | Public | 443 from anywhere |
| App server | Private | App port, from the load balancer's security group |
| Database | Private | 5432, from the app's security group |

## Clean up after a lab

Terminate the instances, delete the NAT gateway, release the Elastic IP, then delete the VPC. The order matters, because AWS won't delete something still in use.

## Interview questions

<details>
<summary>How does a server in a private subnet download updates?</summary>

Its route table sends internet traffic to a NAT gateway in a public subnet, which forwards it through the internet gateway. Replies come back the same way. Nothing outside can start a connection.

</details>

<details>
<summary>How would you give a developer access to a private server?</summary>

Session Manager, with an IAM policy for who may connect to which instances. No open ports or shared keys, access ends when the permission does, and there's an audit trail.

</details>
