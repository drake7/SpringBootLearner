---
title: IP addresses and CIDR
description: Public and private addresses, and how to read a /24.
sidebar: { order: 1 }
---

## Private and public addresses

At home, your router gives each device a **private** address such as `192.168.1.20`. Your internet provider gives the router one **public** address. When your laptop opens a website, the router swaps in the public address and passes the reply back to the right device. That's **network address translation**, or NAT.

| | Private | Public |
| --- | --- | --- |
| Unique | Within one network | Across the internet |
| Reachable from the internet | No | Yes, if a firewall allows it |
| Reused | Millions of homes use the same ones | Never at the same time |

IPv4 has about 4.3 billion addresses, fewer than the number of devices. Sharing one public address is how the internet kept growing. IPv6 has enough for everything.

Three ranges are reserved for private networks:

| Range | Addresses |
| --- | --- |
| `10.0.0.0/8` | 16,777,216 |
| `172.16.0.0/12` | 1,048,576 |
| `192.168.0.0/16` | 65,536 |

`127.0.0.1` is always "this machine".

## Static addresses

Most public addresses change from time to time. A **static** one doesn't. You need one when somebody else must list your address in their firewall.

### Elastic IP

A static public address on AWS, which you attach to an instance and can move to another. AWS charges for public IPv4 addresses, including Elastic IPs you've reserved and aren't using. Release them when you finish.

For a website, use a domain name instead. It can point to a new address without anyone noticing.

## CIDR

An IPv4 address is **32 bits**, written as four numbers from 0 to 255, 8 bits each. In `10.0.1.0/24`, the `/24` says the first 24 bits are fixed. The other 8 are free, so there are 2⁸ = 256 addresses.

**Bigger number, smaller network.**

| CIDR | Free bits | Addresses | Typical use |
| --- | --- | --- | --- |
| `/32` | 0 | 1 | One machine in a firewall rule |
| `/28` | 4 | 16 | Smallest AWS subnet |
| `/24` | 8 | 256 | One subnet |
| `/16` | 16 | 65,536 | A whole VPC, and the largest allowed |
| `/0` | 32 | All of them | "Anywhere" |

```python
import ipaddress

net = ipaddress.ip_network("10.0.1.0/24")
net.num_addresses                                  # 256
str(net[0]), str(net[-1])                          # ('10.0.1.0', '10.0.1.255')
ipaddress.ip_address("10.0.2.9") in net            # False
net.subnet_of(ipaddress.ip_network("10.0.0.0/16")) # True
```

AWS keeps **five** addresses in every subnet: the first four and the last. A `/24` gives you 251.

## Interview questions

<details>
<summary>How many usable addresses does a /26 subnet have in AWS?</summary>

32 − 26 = 6 free bits, so 64 addresses. Take away 5 and you have 59.

</details>

<details>
<summary>What does 0.0.0.0/0 mean?</summary>

Every IPv4 address. In a route it means "everything not matched by a more specific route". As the source in a firewall rule it means "allow anyone".

</details>
