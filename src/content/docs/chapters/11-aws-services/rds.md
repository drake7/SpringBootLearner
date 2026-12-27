---
title: RDS databases
description: A managed Postgres, and how to connect to it safely.
sidebar: { order: 2 }
---

You could install Postgres on an EC2 instance. Then patching, backups, failover and disk space are your job. **RDS** runs the database for you.

| | Postgres on EC2 | RDS |
| --- | --- | --- |
| Operating system and patches | You | AWS |
| Backups and restore | You | Automatic, to a chosen point in time |
| Failover | You build it | One setting |
| Schema, queries, indexes | You | You |
| Log in to the machine | Yes | No |

## Multi-AZ and read replicas

An **Availability Zone** is one or more separate data centres in a region.

- **Multi-AZ** keeps a standby copy in another zone, updated in step. If the main one fails, AWS switches over and the address stays the same. It's for **staying up**.
- A **read replica** is a separate copy you can query, slightly behind. It's for **handling more reads**.

In the basic Multi-AZ setup you can't read from the standby. It's just waiting. Skip Multi-AZ for a lab, since it roughly doubles the cost.

:::caution[Replication isn't a backup]
Delete a table by mistake and the standby deletes it too. Only backups bring it back.
:::

## Create one for a lab

1. In RDS, choose **Create database**, then PostgreSQL and the free tier or sandbox template.
2. Pick a small instance and set a username and password.
3. For **Public access**, choose **No** if your app runs in the same network. Choose **Yes** only to connect from your laptop.
4. After a few minutes, copy the **endpoint**. That's the host name.

## Let traffic in

A **security group** is a firewall around the instance. It blocks incoming traffic until you add a rule.

| Type | Port | Source |
| --- | --- | --- |
| PostgreSQL | 5432 | Your IP as `203.0.113.7/32`, or your app's security group |

`/32` means exactly one address. Using the app's **security group** as the source is best in production, because it keeps working when servers are replaced.

A connection that **times out** is almost always the security group or the network. A **rejected password** means the network is fine.

## Connect

```bash
psql "host=<endpoint> port=5432 dbname=postgres user=fdeadmin sslmode=require"
```

```sql
CREATE TABLE work_orders (
  id         SERIAL PRIMARY KEY,
  machine    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'open',
  photo_key  TEXT
);

INSERT INTO work_orders (machine, photo_key)
VALUES ('M-1', 'work-orders/1024/photo.jpg');

SELECT * FROM work_orders WHERE status = 'open';
```

The table stores the S3 key, not the photo.

In an application, read the password from Secrets Manager or an environment variable, and always pass values as parameters:

```py
cur.execute("SELECT * FROM work_orders WHERE id = %s", (order_id,))
```

Building SQL with an f-string lets a user inject their own commands.

Delete the database when you finish. It costs money by the hour. A **stopped** RDS instance starts itself again after seven days.

## Interview question

<details>
<summary>What is the difference between Multi-AZ and a read replica?</summary>

Multi-AZ is for availability: a synchronous standby that takes over by itself. A read replica is for scale: an asynchronous copy that serves reads and can be slightly out of date.

</details>
