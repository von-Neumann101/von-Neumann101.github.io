---
title: "线程与线程块"
description: "用向量加法和求和两个例子，说明一个线程负责哪些数据，以及同一线程块内如何协作。"
pubDate: "2026-12-26"
lang: "zh"
series: "CS336"
part: 9
tags: ["CS336", "GPU"]
---

## 线程
### Thread
程序规定许多操作（也就是指令），而线程(Thread)是执行这些操作的执行单元。
```python
x = [10, 20, 30, 40]
y = [0, 0, 0, 0]

for i in range(4):
    y[i] = x[i] + 1
```
对于这样的程序，线程可以按照顺序，依次完成四次计算

<a class="note-figure" href="/notes/cs336/09-threads/01.png" style="max-width:394px"><img src="/notes/cs336/09-threads/01.png" width="604" height="327" alt="同一个线程逐项执行向量加法" loading="lazy" decoding="async" /></a>

并不是说一个线程只能执行一个循环体内的指令。它可以连续执行很多条指令，完成很多次计算。

由于没有依赖性（这一点在 CSAPP 里也有所体现），我们可以让多个不同的线程执行工作：

<a class="note-figure" href="/notes/cs336/09-threads/02.png" style="max-width:596px"><img src="/notes/cs336/09-threads/02.png" width="976" height="518" alt="四个线程分别处理不同的向量元素" loading="lazy" decoding="async" /></a>

这就是 GPU 的一个重要特点：我们可以创建大量逻辑线程，让 GPU 硬件调度它们执行不同的数据计算。

<a class="note-figure" href="/notes/cs336/09-threads/03.png" style="max-width:270px"><img src="/notes/cs336/09-threads/03.png" width="365" height="434" alt="内核、线程和 GPU 硬件的分工" loading="lazy" decoding="async" /></a>
### Thread Block
我们希望计算 8 个数的总和，可以安排 8 个线程，每个线程负责一个数（读取）

<a class="note-figure" href="/notes/cs336/09-threads/04.png" style="max-width:590px"><img src="/notes/cs336/09-threads/04.png" width="938" height="553" alt="线程块利用共享内存进行归约" loading="lazy" decoding="async" /></a>

然后线程分别计算向量两个数的和，再把相邻的部分和相加，得到总和

Thread Block 是一组可以协作的线程
