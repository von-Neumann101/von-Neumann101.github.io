---
title: "资源核算"
description: "从一次矩阵乘法的 FLOPs 算起，估算混合精度训练的显存需求，并用算术强度判断瓶颈在计算还是带宽。"
pubDate: "2026-12-26"
lang: "zh"
series: "CS336"
part: 2
tags: ["CS336"]
---

最大化效率

Pytorch 创建的张量默认为 float32，实际上，深度学习并不需要这么高的精度

bfloat16 和 float16 有相同的位数，但是指数位更多（可以表示更大的数，但是精度更小）

混合精度训练：
- 使用 bf16 作为参数、激活值、梯度的精度
- 使用 fp32 作为优化器状态

FLOPs 指的是总浮点运算量，FLOPS 指的是每秒浮点运算次数\
以 Linear Model（矩阵乘法）为例，$Y=X_{B\times D}W_{D\times K}$\
$B$ 是数据点数量，$D$ 是维度数，$K$ 是输出数量\
$\text{FLOPs}=2 BDK$

MFU：模型的 FLOPs 利用率，也就是真正的 FLOPS/承诺的 FLOPS\
一般大于 0.5 就很不错了，如果是矩阵乘法主导，这个值会更高

CSAPP 里讲过，计算要不断读写内存（这是显然的，因为深度学习的参数很多）。此外，内存的带宽也非常重要

**算术强度**：每从内存读取或写入 1 Byte 数据，能对这些数据做多少运算？\
读取 100 MB 数据，能对这些数据执行 1 GFLOP 运算，那么强度为 10 FLOP/Byte\
**加速器强度**：传输 1 Byte 数据所需的时间够完成多少次浮点运算？\
GPU 每秒最多 100 TFLOPs 运算，每秒最多从显存传输 2 TB 数据，那么 50 FLOP/Byte 意味着 GPU 每从显存传输 1 Byte 数据，就要做 50 次运算使得满负荷

真正的速度是运算速度和传输速度的最小值

<a class="note-figure" href="/notes/cs336/02-resource-accounting/01.webp" style="max-width:558px"><img src="/notes/cs336/02-resource-accounting/01.webp" width="1400" height="1167" alt="Roofline 模型中带宽和算力对峰值吞吐量的限制" loading="lazy" decoding="async" /></a>

内存问题的解决：\
梯度累积：\
大的 Batch Size 可以提高训练的稳定性（但是有一个临界点），但是激活函数消耗的内存会随着 batch size 的增长而增长\
设置一个 micro batch，在多个 micro batch 内，累积梯度。在经过 batch size/micro batch size 步，更新参数并把梯度归零\
比如 Batch size = 64，但是 GPU 一次算不了 64 个，把 64 个样本划为 8 个 Micro batch，把每一个 Micro Batch（一共 8 个）的梯度求平均，就等价于大 Batch（梯度的线性性）

激活值检查点(trade-off)\
反向传播的时候每一层只需要他自己的输入激活值，考虑到这一点，我们可以不保存所有的激活值（需要的时候通过前项计算），这样能减少内存占用

<a class="note-figure" href="/notes/cs336/02-resource-accounting/02.png" style="max-width:730px"><img src="/notes/cs336/02-resource-accounting/02.png" width="1127" height="316" alt="按需重算激活值的示例" loading="lazy" decoding="async" /></a>
