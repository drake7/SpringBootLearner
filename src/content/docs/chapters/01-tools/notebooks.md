---
title: Notebooks, kernels and Colab
description: When to use a notebook, and what a kernel is.
sidebar: { order: 2 }
---

A `.py` file runs top to bottom. A `.ipynb` notebook runs one cell at a time and shows the output under the cell. That suits experiments, data exploration and teaching. Applications belong in `.py` files.

## Kernels

A **kernel** is the running Python process behind a notebook. It keeps variables in memory between cells, and it belongs to one environment. If an import fails in a notebook but works in the terminal, the notebook is almost always using a different environment.

In VS Code:

1. Install the Jupyter extension.
2. Install the kernel package in your environment: `uv pip install ipykernel`.
3. Open the notebook, choose **Select Kernel**, then **Python Environments**, then your environment.

An environment outside the project folder may not be listed. Register it by name:

```bash
python -m ipykernel install --user --name learning --display-name "Learning (3.12)"
```

:::caution[Cells remember their order]
The kernel runs cells in the order you click them, not the order on the page. A deleted cell's variables are still in memory. Before sharing a notebook, restart the kernel and run everything.
:::

## Google Colab

[Colab](https://colab.research.google.com) is a hosted notebook that needs only a browser. Use it when you want a GPU or can't install anything.

- Change to a GPU under **Runtime**, then **Change runtime type**.
- Sessions are temporary. Files and installed packages disappear when the session ends, so save work to Drive or download it.

## Interview question

<details>
<summary>What is the difference between the interpreter and a kernel?</summary>

The interpreter is the program that runs Python code. A kernel is a long-running process that wraps an interpreter, receives code from a notebook and sends back the results.

</details>
