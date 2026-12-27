---
title: Accounts, budgets and IAM
description: Set up an AWS account safely before building anything.
sidebar: { order: 1 }
---

A cloud provider rents you servers, storage and databases by the hour or by use. You skip buying hardware, and you can also run up a bill by forgetting something. So set limits first.

## The root user

The email you sign up with is the **root user**. It can do everything, including closing the account. Turn on MFA, set up billing alerts and one admin identity, then put root away.

## A budget

In **Billing and Cost Management**, open **Budgets** and create a monthly cost budget, for example $5. Add alerts at 20%, 50% and 100% to your email.

:::caution[A budget doesn't stop spending]
It only sends alerts. You can attach a budget action that applies a restrictive policy, but nothing is switched off by default. The habit that saves money is deleting what you made when a lab ends.
:::

## IAM

**Identity and Access Management** decides who can do what.

| Term | Meaning | Think of |
| --- | --- | --- |
| **User** | A person or program with long-term credentials | An employee |
| **Group** | Users who share permissions | A department |
| **Policy** | A JSON document listing allowed and denied actions | The rules |
| **Role** | Permissions that someone or something takes on for a while | A visitor's badge |

A role has two parts: a **trust policy** saying who may take it on, and permission policies saying what it can then do. AWS services use roles. For example, a server with a role can read a storage bucket with no stored password.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject"],
      "Resource": "arn:aws:s3:::fde-lab-photos/*"
    }
  ]
}
```

Everything is denied unless a policy allows it, and an explicit **Deny** always wins.

**Least privilege** means granting only what the job needs. Start narrow and add when something is refused.

:::note[Added: people should use temporary credentials]
AWS now recommends that people sign in through **IAM Identity Center** and that workloads use roles. IAM users with permanent keys still exist, but a leaked permanent key works until someone notices.
:::

## MFA

A password can be stolen. **Multi-factor authentication** also asks for something you have: a passkey, a hardware key, or a code from an authenticator app. Turn it on for root and for every person who can sign in to the console.

## The command line

Install the AWS CLI v2, then sign in:

```bash
aws --version
aws login                      # browser sign-in, temporary credentials (CLI 2.32+)
aws sts get-caller-identity    # who am I?
aws s3 ls
```

`aws configure` is the older way. It stores an access key and secret in `~/.aws/credentials`. If you use it, never commit or share that file.

Choose a **region** near your users, such as `ca-west-1` or `ca-central-1` in Canada. Most resources live in one region. If something you made has vanished from the console, check the region selector first.

## Interview questions

<details>
<summary>What is the difference between an IAM user and a role?</summary>

A user has permanent credentials and belongs to one identity. A role has none of its own: a trusted identity takes it on and gets credentials that expire.

</details>

<details>
<summary>How should an app on a server get access to a bucket?</summary>

Attach a role to the server. The SDK picks up temporary credentials by itself. Never put access keys in the code or on the disk.

</details>
