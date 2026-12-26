---
title: "GPU & TPU"
description: "从线程束和显存层次出发，结合算子融合、合并访存和分块计算，理解 FlashAttention 如何减少数据搬运。"
pubDate: "2026-12-26"
lang: "zh"
series: "CS336"
part: 5
tags: ["CS336", "GPU"]
---

## GPUs
### Hardware
#### 执行单元

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/01.png" style="max-width:585px"><img src="/notes/cs336/05-gpu-tpu/01.png" width="1122" height="563" alt="CPU 与 GPU 中计算、控制和缓存的面积对比" loading="lazy" decoding="async" /></a>
<a class="note-figure" href="/notes/cs336/05-gpu-tpu/02.png" style="max-width:700px"><img src="/notes/cs336/05-gpu-tpu/02.png" width="1654" height="742" alt="流式多处理器与 GPU 芯片布局" loading="lazy" decoding="async" /></a>

GPU 的基本单位是 SM(Streaming Multiprocessor)。他们每一个都能被单独编程，并可以独立执行不同的任务
#### 内存

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/03.png" style="max-width:318px"><img src="/notes/cs336/05-gpu-tpu/03.png" width="553" height="311" alt="各级 GPU 存储的访问延迟" loading="lazy" decoding="async" /></a>

这里的 Global memory 就是常说的显存（和 CPU 的内存是类似的）。注意这里的 Shared Memory 并不是一种缓存。这里允许同一个 [Thread Block](/blog/cs336/09-threads/#thread-block) 中多个线程共同读写的存储空间

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/04.png" style="max-width:476px"><img src="/notes/cs336/05-gpu-tpu/04.png" width="553" height="311" alt="显卡电路板与显存位置" loading="lazy" decoding="async" /></a>
<a class="note-figure" href="/notes/cs336/05-gpu-tpu/05.png" style="max-width:700px"><img src="/notes/cs336/05-gpu-tpu/05.png" width="1146" height="682" alt="GPU 芯片的计算和存储单元分布" loading="lazy" decoding="async" /></a>
### Software
#### Execution model
三个重要的部分：
- **Threads**：并行的轻量化模块。遵循 SIMT 规则，即**允许每个线程有不同的输入，但是他们必须执行相同的指令**（这是因为如果每个线程都在执行不同的指令，可编程性虽然提高了，但是任务分配会极其困难，导致极低的效率）
- **Blocks**：一组线程。一个[线程块](/blog/cs336/09-threads/#thread-block)保证运行在单个 SM 上， 使用其 Shared Memory
- <span id="warp">**Warp**</span>：调度的单位。线程总是以 Warp 为单位执行，其中每个 Warp 包含 32 个编号连续的线程（线程编号**可以决定线程执行哪些操作**）
#### Memory model
Device code 指的是在 GPU 上执行的代码，与之对应的是 Host Code 即在 CPU 上执行的代码。grid 指的是一次 Kernel 启动所创建的所有 Block 的集合

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/06.png" style="max-width:677px"><img src="/notes/cs336/05-gpu-tpu/06.png" width="1290" height="648" alt="网格、线程块与各级存储的对应关系" loading="lazy" decoding="async" /></a>

每个层级都有一个内存，不同的共享等级也不同
### GPU 的优点
SM 是可以无限拓展的，当然前提是内存能放所需的数据\
GPU 中的线程是非常轻量化的，可以很容易的停止（某些任务如果停滞不前或者有某种降低吞吐量的特性，GPU 会进行任务切换）

不过，内存和通信和现在 GPU 的计算速度的差距在逐渐变大：

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/07.png" style="max-width:626px"><img src="/notes/cs336/05-gpu-tpu/07.png" width="1337" height="683" alt="计算吞吐量与通信带宽的增长趋势" loading="lazy" decoding="async" /></a>
## TPUs
### Side Thread
控制单元更小，矩阵计算单元更大（有一个专门进行矩阵乘法的电路）

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/08.png" style="max-width:672px"><img src="/notes/cs336/05-gpu-tpu/08.png" width="1333" height="668" alt="TPU 的矩阵乘法单元和存储单元" loading="lazy" decoding="async" /></a>

从 TPU 对应到 GPU: https://jax-ml.github.io/scaling-book/gpus/

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/09.png" style="max-width:634px"><img src="/notes/cs336/05-gpu-tpu/09.png" width="677" height="208" alt="GPU 与 TPU 的硬件参数对比" loading="lazy" decoding="async" /></a>

TPU 只做大的矩阵运算（这也是核心数远远少于 GPU 导致的）
## Making ML workloads fast on a GPU

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/10.png" style="max-width:534px"><img src="/notes/cs336/05-gpu-tpu/10.png" width="1108" height="690" alt="算术强度对稠密和稀疏矩阵乘法的限制" loading="lazy" decoding="async" /></a>
### Control divergence
同一个 **Warp** 内，如果不同线程需要执行不同分支，GPU 通常会分时执行这些分支，并在执行某个分支时屏蔽不属于该分支的线程。

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/11.png" style="max-width:730px"><img src="/notes/cs336/05-gpu-tpu/11.png" width="1298" height="421" alt="同一线程束中不同分支的执行顺序" loading="lazy" decoding="async" /></a>
### Low percision computation
使用低精度可以减少需要搬运的位数，进而提高了内存搬运速度\
可以使得速度翻倍：

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/12.png" style="max-width:556px"><img src="/notes/cs336/05-gpu-tpu/12.png" width="1231" height="694" alt="不同精度下 ReLU 的数据搬运量" loading="lazy" decoding="async" /></a>

不同的运算需要的精度是不同的，必须要仔细考虑（指数类运算需要的进度要更高，但是矩阵乘法就可以低精度）

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/13.png" style="max-width:539px"><img src="/notes/cs336/05-gpu-tpu/13.png" width="756" height="479" alt="各类算子对浮点精度和范围的要求" loading="lazy" decoding="async" /></a>

MXFP8

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/14.png" style="max-width:628px"><img src="/notes/cs336/05-gpu-tpu/14.png" width="829" height="384" alt="FP8 与 MXFP8 的缩放因子" loading="lazy" decoding="async" /></a>

**缩放因子**的存在是由于低精度的数据
- 极其容易下溢或上溢，需要人为让他们到达正确的位置
- 有效位数不多，先放大可以提高有效位数利用率

一个小方格是一个 FP8 数据，相同颜色的块使用一个缩放因子。MXFP8 不让一个缩放因子管所有的块，这样会更加具有精度（如果不同激活值差距很大的话，强行让一个满足要求，别的数据则不行了），同时不会太增加内存传输

**转置的矩阵仍然是转置前的缩放因子的利用方式**。比如缩放因子用于一个矩阵的一行，转置以后缩放因子还是只用于一个矩阵的一行，然而这不对。所以我们备份一个转置版本：

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/15.png" style="max-width:538px"><img src="/notes/cs336/05-gpu-tpu/15.png" width="704" height="468" alt="前向与反向计算使用矩阵及其转置" loading="lazy" decoding="async" /></a>

实际实现：

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/16.png" style="max-width:636px"><img src="/notes/cs336/05-gpu-tpu/16.png" width="872" height="497" alt="低精度训练中各张量的存储和转换" loading="lazy" decoding="async" /></a>

**训练后量化**：训练阶段用足够的参数量和数值精度获得模型能力，部署阶段再尽可能降低表示与计算精度，从而在有限硬件资源中保留更多模型能力。
### Operator fusion

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/17.png" style="max-width:730px"><img src="/notes/cs336/05-gpu-tpu/17.png" width="1357" height="647" alt="融合前后内存读写次数的变化" loading="lazy" decoding="async" /></a>

原来我们每次计算都要：先把 A 取出放入 GPU 计算得到 B，再取出 B 放入 GPU 计算得到 C......，这需要很多内存开销。我们最好在 GPU 里一次就能把 A 变成 B 再变成 C

这里的每一个箭头可以看做一次内存读取，这会耗费巨大的成本：

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/18.png" style="max-width:656px"><img src="/notes/cs336/05-gpu-tpu/18.png" width="1134" height="713" alt="计算图中的数据依赖与中间结果" loading="lazy" decoding="async" /></a>

所以我们计算出来的结果要在线程里复用，不再放回内存，而是存在高级内存里快速调用（这其实是废话，当然要复用了，所以，这里具体的做法是 triling）\
实际上，对于简单的操作，Pytorch 和 Jax 等编译器会把他们融合到一起。但是高级版本需要人为改进
### Recomputation
Recap：

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/19.png" style="max-width:670px"><img src="/notes/cs336/05-gpu-tpu/19.png" width="1317" height="688" alt="反向传播需要保存的中间激活值" loading="lazy" decoding="async" /></a>

**Example**：

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/20.png" style="max-width:340px"><img src="/notes/cs336/05-gpu-tpu/20.png" width="707" height="721" alt="连续 Sigmoid 运算的读写开销" loading="lazy" decoding="async" /></a>

这里的算术强度极低（sigmoid 可以很快计算），为了防止内存的读写，我们不再保存激活值，而是反向传播的时候也进行一次前向传播计算需要的激活值

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/21.png" style="max-width:400px"><img src="/notes/cs336/05-gpu-tpu/21.png" width="815" height="717" alt="用重计算减少中间结果的存储" loading="lazy" decoding="async" /></a>
### Memory coalescing and DRAM
这里和 CSAPP 说的缓存的空间局部性很像，但是这里是**主动要求**这种空间局部性的。\
比如线程 0 要求 0~3 的内存地址，线程 1 要求 4~7 的内存地址，线程 4 要求 8~11 的内存地址，**当 GPU 发现这些请求落在相邻区域**，就可以**通过一次内存事务**（内存系统完成一次数据传输请求的过程）取出需要的所有数据。或者说，线程 0 需要的数据是要付出代价的，但是这使得线程 1 和 4 不需要负出额外代价就能得到数据。\
所以，读取良好空间局部性的数据可以减少内存访问的成本

矩阵乘法中尤其重要

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/22.png" style="max-width:439px"><img src="/notes/cs336/05-gpu-tpu/22.png" width="717" height="551" alt="相邻线程的合并访存" loading="lazy" decoding="async" /></a>
### Tiling
完全是《CSAPP》里矩阵分块的思想

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/23.png" style="max-width:612px"><img src="/notes/cs336/05-gpu-tpu/23.png" width="850" height="368" alt="矩阵乘法的分块及数据复用" loading="lazy" decoding="async" /></a>

放到 shared memory 里的数据可以被复用。如果我们一次取太多数据，我们没法把所有数据都放到高级内存里，只能放到内存中，这样会显著增加内存存取的消耗。\
此外，这种方法可以配合之前的算子融合（也是同理，压缩的计算图中的中间变量需要存入高级内存，否则也无法加速）

块大小需要仔细的调整：对于(b)的情况，会浪费很多

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/24.png" style="max-width:700px"><img src="/notes/cs336/05-gpu-tpu/24.png" width="1477" height="461" alt="分块尺寸对计算量的影响" loading="lazy" decoding="async" /></a>

Pytorch 里有一个编译器选项为 `max auto tune`，打开后 Pytorch 会在你的矩阵上尝试各种大小的分块，找到最快的分块

注意这里，GPU 一次取多个数据：

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/25.png" style="max-width:517px"><img src="/notes/cs336/05-gpu-tpu/25.png" width="1192" height="510" alt="对齐与未对齐的数据布局" loading="lazy" decoding="async" /></a>

这也可能是下面这段话的由来：

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/26.png" style="max-width:555px"><img src="/notes/cs336/05-gpu-tpu/26.png" width="1306" height="462" alt="调整词表大小以匹配硬件对齐" loading="lazy" decoding="async" /></a>

进行了一些移动，从而对其了大量的数据块
### Matrix mystery

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/27.png" style="max-width:685px"><img src="/notes/cs336/05-gpu-tpu/27.png" width="1122" height="744" alt="矩阵维度变化时的吞吐量起伏" loading="lazy" decoding="async" /></a>

横轴指的是相乘的两个方阵的大小，纵轴是吞吐量
- 粉色：要为每次内存读取做足够多的工作量，才能使得计算单元饱和
- 黄色：分的块较大可以减少内存访问次数，所以总体上涨
- 绿色：分块需要对齐
  <a class="note-figure" href="/notes/cs336/05-gpu-tpu/28.png" style="max-width:629px"><img src="/notes/cs336/05-gpu-tpu/28.png" width="859" height="642" alt="矩阵分块尺寸与实测 FLOPS" loading="lazy" decoding="async" /></a>
  这里 1792 到 1793 会有显著下降（橙色线）这是由于行列各多了一个，所以原本需要的块（大小为 $256\times 128$）数从 98 变为 120 了，同时，**A100 有 108 个 SM**，这使得 98 和 120 有本质不同的执行区别——多一个周期
## Flash Attention
Recap：

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/29.png" style="max-width:730px"><img src="/notes/cs336/05-gpu-tpu/29.png" width="1502" height="683" alt="标准注意力的中间矩阵" loading="lazy" decoding="async" /></a>

论文里只说了进行了分块和重计算
### 分块
#### 1

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/30.png" style="max-width:730px"><img src="/notes/cs336/05-gpu-tpu/30.png" width="1155" height="644" alt="FlashAttention 的分块计算和内存层次" loading="lazy" decoding="async" /></a>

只是对矩阵乘法进行分块而已
#### 2
普通 softmax：

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/31.png" style="max-width:660px"><img src="/notes/cs336/05-gpu-tpu/31.png" width="938" height="506" alt="常规稳定 Softmax 算法" loading="lazy" decoding="async" /></a>

Online softmax：

<a class="note-figure" href="/notes/cs336/05-gpu-tpu/32.png" style="max-width:700px"><img src="/notes/cs336/05-gpu-tpu/32.png" width="993" height="317" alt="在线 Softmax 的逐项更新" loading="lazy" decoding="async" /></a> 在寻找最大值的同时，顺便计算 softmax 分母中的指数和。同时，由于这种显式的递推存在，我们甚至可以分块计算 softmax

能分块计算 softmax 本身并不是什么很厉害，最重要的是：**本来由于 softmax，只能让 QK 算完以后才能进行 V，现在把这个分块的通道打通了，整个都能进行分块了**\
**Example**：计算 $\text{softmax}([1,2,3,4])$\
分块 $X_1=[1,2],X_2=[3,4]$
- 原来的算法：分别计算 $\text{softmax}([1,2])$ 和 $\text{softmax}([3,4])$ 并不能得到总的（归一化的结果依赖于整个输入）
- Online：处理完第一个块得到：$m_1=\max(X_1)=2,\ d_1=\exp(1-2)+\exp(2-2)$；加载第二个块得到：$m_2=4=\max([X_1,X_2])$，但是我们能直接修正 $d_2=d_1\exp(2-4)+\exp(3-4)+\exp(4-4)$ ——这保证我们能进行分块


<a class="note-figure" href="/notes/cs336/05-gpu-tpu/33.png" style="max-width:700px"><img src="/notes/cs336/05-gpu-tpu/33.png" width="1294" height="646" alt="分块计算时更新局部归一化量" loading="lazy" decoding="async" /></a>
