---
title: "并行 I"
description: "用四个进程的输入和输出比较集合通信操作，再看硬件互连和 NCCL 在多卡程序中的作用。"
pubDate: "2026-12-26"
lang: "zh"
series: "CS336"
part: 7
tags: ["CS336", "GPU"]
---

## Building Blocks of Distribution Communication/Computation
### Collective Operations
Collective 是指定的多个设备之间的通信模式

**并行编程**：\
**Setup**：
```
Rank0  Rank1  Rank2  Rank3
```
`Rank`：一个设备（GPU, TPU, ......）\
`World size`：设备总数

**Operations**：每一个操作都会指定这组设备如何传输一定量的数据或计算给另一组设备
- Broadcast, scatter, gather, reduce (foundations)
- **All-gather, reduce-scatter, all-reduce (workhorse)**
- All-to-all (for MoEs)

**Broadcast**：把一个 `rank` 的数据复制到其他 `rank`，一般用于初始化
```python
# Input
rank0 = tensor([0., 1, 2, 3])

# Output
rank0 = tensor([0., 1, 2, 3])
rank1 = tensor([0., 1, 2, 3])
rank2 = tensor([0., 1, 2, 3])
rank3 = tensor([0., 1, 2, 3])
```

**Scatter**：把一个设备的大张量拆到各个设备
```python
# Input
rank0 = tensor([0., 1, 2, 3])

# Output
rank0 = tensor([0.])
rank1 = tensor([1.])
rank2 = tensor([2.])
rank3 = tensor([3.])
```

**Gather**：**Scatter** 的逆操作

**Reduce**：对一组数据应用一些操作
```python
# Input
rank0 = tensor([0.])
rank1 = tensor([1.])
rank2 = tensor([2.])
rank3 = tensor([3.])

# Output
rank0 = tensor([6.])  # Sum of all ranks (0 + 1 + 2 + 3)
```

**All-gather**：和 gather 一致，不过最后拼起来的向量放到所有的设备中

**Reduce-scatter**：
```python
# Input
rank0 = tensor([0., 1, 2, 3])
rank1 = tensor([1., 2, 3, 4])
rank2 = tensor([2., 3, 4, 5])
rank3 = tensor([3., 4, 5, 6])

# Output
rank0 = tensor([6.])  # Sum along dim 0 (0 + 1 + 2 + 3)
rank1 = tensor([10.]) # Sum along dim 1 (1 + 2 + 3 + 4)
rank2 = tensor([14.]) # Sum along dim 2 (2 + 3 + 4 + 5)
rank3 = tensor([18.]) # Sum along dim 3 (3 + 4 + 5 + 6)
```
reduce 和 scatter 的组合

**All-reduce**：Reduce-scatter 以后再用 All-gather

**All-to-all**：每个设备给别的设备发送一些张量
```python
# Input
rank0 = tensor([0., 1, 2, 3])      # send  0 to rank 0,  1 to rank 1,  2 to rank 2,  3 to rank 3
rank1 = tensor([4., 5, 6, 7])      # send  4 to rank 0,  5 to rank 1,  6 to rank 2,  7 to rank 3
rank2 = tensor([8., 9, 10, 11])    # send  8 to rank 0,  9 to rank 1, 10 to rank 2, 11 to rank 3
rank3 = tensor([12., 13, 14, 15])  # send 12 to rank 0, 13 to rank 1, 14 to rank 2, 15 to rank 3

# Output
rank0 = tensor([0, 4, 8, 12])
rank1 = tensor([1, 5, 9, 13])
rank2 = tensor([2, 6, 10, 14])
rank3 = tensor([3, 7, 11, 15])
```
这会对 MoE 训练很有用；对于平衡的分割（也就是上例），这就是矩阵转置
### Hardware

<a class="note-figure" href="/notes/cs336/07-parallelism/01.svg" style="max-width:700px"><img src="/notes/cs336/07-parallelism/01.svg" width="1000" height="850" alt="从集群、节点和 GPU 到计算单元与显存的层次结构" loading="lazy" decoding="async" /></a>

传统的 Ethernet 需要经过 CPU，使用 Remote Direct Memory Access (**RDMA**)可以允许 GPU 直接读写另一个 GPU 的内存，不需要经过 CPU（infiniband 支持 RDMA）
### NVIDIA Collective Communication Library
NCCL 可以把 collective operation 转为在 GPU 间传输的底层数据包
- 检测硬件的拓扑结构
- 优化 GPUs 间的路径
- 启动 GPU 核传输数据

`spawn(collective_operations_main, world_size=4)` 表示把 collective operations 执行多次

```python
def spawn(func: Callable, world_size: int, *args, **kwargs):
    """
    Launches `world_size` processes that each calls `func` on world_size, args, kwargs.
    Note: if we are being traced (inside edtrace), we just run the function directly without multiprocessing and disable distributed functions.
    """
    # Note: assume kwargs are in the same order as what main needs
	# This is the normal code path for multiprocessing
	args = (world_size,) + args + tuple(kwargs.values())
	mp.spawn(func, args=args, nprocs=world_size, join=True)
```
