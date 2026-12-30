---
title: Lambda and API Gateway
description: Run code only when something happens.
sidebar: { order: 3 }
---

When a photo lands in S3, check it. You could run a server that looks every minute, but you'd pay for it all day to do a few seconds of work.

**Lambda** runs a function when an event occurs, then goes away. You pay for requests and running time. This is **serverless**: there are still servers, but you don't manage them.

| | EC2 | Lambda |
| --- | --- | --- |
| Runs | Until you stop it | Only while handling an event |
| You pay | By the hour, busy or idle | By request and duration |
| Scaling | You set it up | Automatic |
| Time limit | None | 30 minutes for a standard function |
| Good for | Steady load, long jobs | Short, uneven or event-driven work |

:::note[The limit changed recently]
It was 15 minutes for years, so you'll still see that number in articles and some AWS documentation. AWS raised it to [30 minutes](https://aws.amazon.com/blogs/compute/announcing-30-minute-timeout-for-on-demand-aws-lambda-event-functions/) in late 2026. The default for a new function is just 3 seconds, so set it yourself.
:::

## The handler

Every Python Lambda has the same shape:

```python
def lambda_handler(event, context):
    records = event.get("Records", [])
    keys = [r["s3"]["object"]["key"] for r in records]
    print("New uploads:", keys)       # goes to CloudWatch Logs
    return {"count": len(keys)}

lambda_handler({"Records": [{"s3": {"object": {"key": "a.jpg"}}}]}, None)   # {'count': 1}
```

- `event` is a dictionary describing what happened. Its layout depends on the source.
- `context` has details such as the time remaining.

Keys arrive URL-encoded, so a space becomes `+`. Decode with `urllib.parse.unquote_plus`.

## Trigger it from S3

1. Create the function with a current Python runtime.
2. Choose **Add trigger**, pick S3 and your bucket, and select **All object create events**.
3. Limit it to a prefix such as `uploads/`.
4. Upload a file, then open the **Monitor** tab and go to **CloudWatch Logs**.

**CloudWatch** collects logs and metrics from AWS services. It's the first place to look when a function misbehaves.

The function's **execution role** decides what it can touch. Logging works by default. Reading the file needs `s3:GetObject`.

:::caution[The endless loop]
A function that writes to the bucket that triggers it will trigger itself, over and over, at your expense. Write to a different bucket.
:::

## Put an API in front

**API Gateway** gives your function a public URL. The request arrives as an event, and your return value becomes the response.

This function reports whether an uploaded image is a PNG or JPEG, by looking at its first bytes. That's more reliable than trusting the file extension.

```python
import base64, json

SIGNATURES = {b"\x89PNG\r\n\x1a\n": "png", b"\xff\xd8\xff": "jpeg"}

def image_type(data):
    return next((name for sig, name in SIGNATURES.items() if data.startswith(sig)), "unknown")

def api_handler(event, context):
    try:
        body = json.loads(event.get("body") or "{}")
        data = base64.b64decode(body["image"], validate=True)
    except (KeyError, ValueError):
        return {"statusCode": 400, "body": json.dumps({"error": "send base64 in 'image'"})}
    return {"statusCode": 200, "body": json.dumps({"type": image_type(data), "bytes": len(data)})}

api_handler({"body": "{}"}, None)["statusCode"]   # 400
```

JSON can't hold raw bytes, so the image is sent as **Base64**: the bytes written as plain text. It's encoding, not encryption, and it makes the data about a third larger. Lambda accepts at most 6 MB per request, so send big files to S3 with a presigned URL.

Test it:

```bash
curl -X POST "$INVOKE_URL/analyze" \
  -H "Content-Type: application/json" \
  -d "{\"image\": \"$(base64 < photo.png | tr -d '\n')\"}"
```

A 404 usually means the route or stage name is missing from the URL. The route must be open to the public only if you mean it to be. Add an authoriser otherwise.

## A quick front end with Streamlit

Streamlit builds a web page from a Python script. It suits demos and internal tools.

```py
import base64, os, requests, streamlit as st

file = st.file_uploader("Choose an image", type=["png", "jpg", "jpeg"])
if file and st.button("Analyse"):
    payload = {"image": base64.b64encode(file.getvalue()).decode("ascii")}
    r = requests.post(os.environ["API_URL"], json=payload, timeout=30)
    st.json(r.json())
```

Run it with `streamlit run app.py`. The path of a request is: browser, Streamlit, API Gateway, Lambda.

## When the code needs big libraries

A ZIP upload is limited to 250 MB unpacked, which many machine learning libraries exceed. Package the function as a **container image** instead, up to 10 GB, and store it in **ECR**, Amazon's registry for container images.

```dockerfile
FROM public.ecr.aws/lambda/python:3.13
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY app.py .
CMD ["app.lambda_handler"]
```

Build for the same processor type as the function. An image built on an Apple silicon Mac is ARM by default.

## Interview questions

<details>
<summary>What is a cold start?</summary>

The delay when AWS sets up a new environment before running your code. Load models and open connections outside the handler so later calls reuse them. Smaller packages start faster, and provisioned concurrency keeps some ready.

</details>

<details>
<summary>Why must an event-driven function be idempotent?</summary>

S3 and other sources can deliver the same event twice, and failed runs are retried. Processing it twice must be harmless. For example, record the object key and skip it if it's already done.

</details>
