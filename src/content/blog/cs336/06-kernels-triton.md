---
title: "Kernels & Triton"
description: "从 GPU 性能测量入手，用 Triton 编写逐元素运算、Softmax 和归约内核。"
pubDate: "2026-12-26"
lang: "zh"
series: "CS336"
part: 6
tags: ["CS336", "GPU"]
---

## Review of GPU

<a class="note-figure" href="/notes/cs336/06-kernels-triton/01.png" style="max-width:514px"><img src="/notes/cs336/06-kernels-triton/01.png" width="1189" height="933" alt="GPU 中的 SM、L1、L2 和 HBM" loading="lazy" decoding="async" /></a>

注意 L1 在 SM 里

[线程块](/blog/cs336/09-threads/#thread-block)很重要的一点是共享某一部分数据，这样省去了读写 HBM 的代价。提供的抽象就是一堆线程块，我们可以指定给哪个线程块传入哪些数据，执行什么指令。但是由于性能对硬件很敏感，我们不仅要知道抽象，还需要知道一些底层的东西

线程块和[线程束](/blog/cs336/05-gpu-tpu/#warp)没有关系，线程束只约定了其内部的线程必须在 SM 上执行相同指令（每个周期都执行完全相同的指令）\
控制分歧是，一个 wrap 内需要执行不同的指令(`if A, else B`)，必须顺序执行：
```
| AAAAAAAAA....................... |
| .........BBBBBBBBBBBBBBBBBBBBBBB |
```
SM 能**运行多个线程束并且可以无代价的切换他们**（比如一个线程束需要**等读取完 HBM 才能继续**，这时就能立刻**切换到别的线程束**去执行其他的操作比如张量运算）

（线程束）占用率：一个线程最多只能用 255 个寄存器，这是因为 SM 的寄存器有限，每个线程用的多了，线程的数量就少了，就会降低**占用率**。不过这不一定越大越好，线程少但是能做更多事未必是坏事。

**Bank Conflicts**：Shared Memory 被分为 32 个 bank(4 bytes)。每个时钟周期，一个 bank 只能被一个线程访问（导致串行）

注意，线程块是**被调度到 SM 上执行的**，抽象允许我们定义多个线程块，但是实际上执行的只是最多 SM 个数个线程块，剩余的线程块要等到下一个时钟周期才会继续执行
## Benchmarking and Profiling
*(完成 A2 再补全)*
## Triton
CUDA 指定每个线程的功能，而 Triton(OpenAI)指定每个线程块的功能，对刚入门并行编程这块是足够强大的。\
**模型是：将数据加载到 shared memory，处理数据，然后写回全局内存**

```python
def triton_gelu(x: torch.Tensor):
	# Check input
	assert x.is_cuda
	assert x.is_contiguous()
	# Allocate output tensor
	y = torch.empty_like(x)
	# Determine grid (elements divided into blocks)
	# | T T T T T T T T | T T T T T T T T | T T T T T T T T | T T T T T T T T |
	# | Block 0 | Block 1 | Block 2 | Block 3 |
	num_elements = x.numel()
	BLOCK_SIZE = 1024 # Number of threads
	num_blocks = triton.cdiv(num_elements, BLOCK_SIZE)
	# Launch the kernel
	kernel = triton_gelu_kernel[(num_blocks,)](x, y, num_elements, BLOCK_SIZE=BLOCK_SIZE)
	# Write out PTX (look at this later)
	output_ptx("triton_gelu", kernel)
	return y
```
Triton 是显式的读写，所以 Triton 的操作都是 `void`，没有返回值而是**直接对数据操作**\
`kernel = triton_gelu_kernel[(num_blocks,)](x, y, num_elements, BLOCK_SIZE=BLOCK_SIZE)`：方括号表示 grid 的形状，`x` 就是输入向量，`y` 就是输出向量（逐元素 GeLU 的值放在这里，而不是返回）

```python
@triton.jit
def triton_gelu_kernel(x_ptr, y_ptr, num_elements, BLOCK_SIZE: tl.constexpr):
    # Input starts at `x_ptr`
    # Output starts at `y_ptr`
    # | T T T T T T T T | T T T T T T T T | T T T T T T T T | T T T T T T T T |
    # |    Block 0      |    Block 1      |     Block 2      |    Block 3     |
    pid = tl.program_id(axis=0)      # Identifies the block
    start = pid * BLOCK_SIZE         # Starting index of this block
    # Indices where this thread block should operate
    offsets = start + tl.arange(0, BLOCK_SIZE)
    # 数据可能填不满最后一个 Block, 需要掩码
    mask = offsets < num_elements
    # Read from HBM
    x = tl.load(x_ptr + offsets, mask=mask) # 在寄存器或shared memory
    # Compute GeLU
    a = 0.79788456 * (x + 0.044715 * x * x * x)
    exp = tl.exp(2 * a)
    tanh = (exp - 1) / (exp + 1)
    y = 0.5 * x * (1 + tanh)
    # Store to HBM
    tl.store(y_ptr + offsets, y, mask=mask)
```
**虽然这里没有循环之类的东西，但是 `[(num_blocks,)]` 就会使得 GPU 开 `num_blocks` 个 `pid` 不同的 `block`（只是决定执行，而不是同时执行）**，所以说需要 `pid = tl.program_id(axis=0)` 告诉 block 的编号

*PTX*（待补充）

```python
def triton_softmax(x: torch.Tensor):
    # Allocate output tensor
    y = torch.empty_like(x)
    # Determine grid
    M, N = x.shape                          # Number of rows x number of columns
    block_size = triton.next_power_of_2(N)  # Each block contains all the columns
    num_blocks = M                          # Each block is a row
    # Launch kernel
    triton_softmax_kernel[(M,)](
        x_ptr=x, y_ptr=y,
        x_row_stride=x.stride(0), y_row_stride=y.stride(0),
        num_cols=N, BLOCK_SIZE=block_size
    )
    return y
```
这里不是逐元素的，而且由于每个块之间共享数据，所以一个行使用一个块

```python
@triton.jit
def triton_softmax_kernel(x_ptr, y_ptr, x_row_stride, y_row_stride, num_cols, BLOCK_SIZE: tl.constexpr):
    assert num_cols <= BLOCK_SIZE
    # Process each row independently
    row_idx = tl.program_id(0)
    col_offsets = tl.arange(0, BLOCK_SIZE)
    # Read from global memory
    x_start_ptr = x_ptr + row_idx * x_row_stride
    x_ptrs = x_start_ptr + col_offsets
    x_row = tl.load(x_ptrs, mask=col_offsets < num_cols, other=float("-inf"))
    # Compute
    x_row = x_row - tl.max(x_row, axis=0)
    numerator = tl.exp(x_row)
    denominator = tl.sum(numerator, axis=0)
    y_row = numerator / denominator
    # Write back to global memory
    y_start_ptr = y_ptr + row_idx * y_row_stride
    y_ptrs = y_start_ptr + col_offsets
    tl.store(y_ptrs, y_row, mask=col_offsets < num_cols)
```

显然的，现实世界中通常行数大于 `block_size`，以下是解决方法：
- 把列拆为 tiles
- 每个线程会遍历这些 tiles 并计算总和
- 对每个线程计算总和

<a class="note-figure" href="/notes/cs336/06-kernels-triton/02.png" style="max-width:678px"><img src="/notes/cs336/06-kernels-triton/02.png" width="1077" height="871" alt="线程块内并行归约的过程" loading="lazy" decoding="async" /></a>

每一个线程都有一个**累加器**，我们相当于是把一个行向量变成一个矩阵，然后**一个线程负责一个列，最终再把所有线程的累加器的值加起来**，就得到整个行向量的和了

```python
@triton.jit
def row_sum_kernel(x_ptr, out_ptr, N, BLOCK_SIZE: tl.constexpr):
    row = tl.program_id(0)  # Which row are we processing?
    # Accumulator for each thread
    # One row: T1 T2 T3 T4 | T1 T2 T3 T4 | T1 T2 T3 T4 (N = 12, BLOCK_SIZE = 4)
    acc = tl.zeros([BLOCK_SIZE], dtype=tl.float32)
    # Loop over tiles
    for start in range(0, N, BLOCK_SIZE):
        cols = start + tl.arange(0, BLOCK_SIZE)
        mask = cols < N
        x = tl.load(x_ptr + row * N + cols, mask=mask, other=0.0)
        acc += x
    # Final reduction from BLOCK_SIZE (all threads) to a scalar
    result = tl.sum(acc, axis=0)
    tl.store(out_ptr + row, result)
```

分块(Tilling)的内容在《CSAPP》中
