---
title: "架构与超参数"
description: "从残差流里的归一化位置讲到 GLU、RoPE、模型宽深比，以及多头注意力中共享键值的方式。"
pubDate: "2026-12-26"
lang: "zh"
series: "CS336"
part: 3
tags: ["CS336"]
---

## Layer Nrom
### Position
Transformer 的原论文中，Layer Norm 放在了残差流(addition)之后。而事实证明这并不好，目前的模型都把 Layer Norm 放在残差流之前(pre-norm)

<a class="note-figure" href="/notes/cs336/03-architecture/01.png" style="max-width:316px"><img src="/notes/cs336/03-architecture/01.png" width="412" height="469" alt="Pre-LN 和 Post-LN 的残差结构" loading="lazy" decoding="async" /></a>

保持残差流干净（右图中，隐变量直接通过加法进入下一层，而不是像左图中经过一些奇怪的运算），通常会使得稳定性提升

<a class="note-figure" href="/notes/cs336/03-architecture/02.png" style="max-width:361px"><img src="/notes/cs336/03-architecture/02.png" width="455" height="301" alt="不同层的梯度期望对比" loading="lazy" decoding="async" /></a>

遇到稳定性问题时，不妨在架构内多加一点归一化（比如在右图注意力头后面加一个归一化）
### RMS vs Layer

<a class="note-figure" href="/notes/cs336/03-architecture/03.png" style="max-width:639px"><img src="/notes/cs336/03-architecture/03.png" width="2000" height="1126" alt="LayerNorm 和 RMSNorm 的公式" loading="lazy" decoding="async" /></a>

事实上，RMS 和 Layer 的表达能力差不多，但是前者会更快，能运用更多的 GPU（后者的内存运输的占比高）
### Bias
FFN 使用偏置项会增加内存搬运的损耗。虽然偏置项有时会增加稳定性，但是目前模型一般不使用偏置项
## Activation
### \*GLU
$\text{*GLU}$ 在原来 $\text{ReLU}$ 的基础上加了门控：
$$
\text{FF}_{\text{ReGLU}}(x)=(\max(0,xW_1)\otimes xV)W_2
$$
ReGLU里多了一个可训练参数$V$，由他得到所谓的**门控**

<a class="note-figure" href="/notes/cs336/03-architecture/04.png" style="max-width:475px"><img src="/notes/cs336/03-architecture/04.png" width="759" height="442" alt="GeGLU 与 SwiGLU 的计算" loading="lazy" decoding="async" /></a>

由于多了一个矩阵（相较于 ReLU），Gated 类的会使用更小的前馈维度（约 2/3）
## Position Embeddings
之前的位置编码：

<a class="note-figure" href="/notes/cs336/03-architecture/05.png" style="max-width:700px"><img src="/notes/cs336/03-architecture/05.png" width="935" height="509" alt="正弦、绝对和相对位置编码" loading="lazy" decoding="async" /></a>
### RoPE
这是一种相对 Position Embeddings，也就是说我不关心任何词的绝对位置：
$$
f(x,i)\cdot f(y,j)=g(x,y,i-j)
$$
第三个位置编码确实是相对的（因为在注意力运算处加入的），但他并不是所谓的 Embeddings

**为何内积？**：这里的内积形式只是 RoPE 的设计目标，并非是一种必要的数学结构。对于位置 $i$ 和 Query 和位置 $j$ 的 Key，他们的注意力分数是：
$$
s_{ij}=\frac{q_i\cdot k_j}{\sqrt{d_k}}
$$
同时我们要把位置信息嵌入到 Query 和 Key 中，同时要严格保证注意力系数只依赖相对位置：
$$
s_{ij}=\frac{f(x,i)\cdot f(y,j)}{\sqrt{d_k}}=\frac {g(x,y,i-j)}{\sqrt{d_k}}
$$

<a class="note-figure" href="/notes/cs336/03-architecture/06.png" style="max-width:700px"><img src="/notes/cs336/03-architecture/06.png" width="1030" height="377" alt="用旋转向量表示相对位置" loading="lazy" decoding="async" /></a>

**RoPE 把向量分为二维向量，再根据二维向量的索引旋转这些向量**。不同对的频率按几何级数递减 $\theta_k=10000^{-2 k/d}$\
实际需要进行一个稀疏矩阵乘法：
$$
\begin{gathered}
f_{\{q,k\}}(x_m,m)
=R_{\Theta,m}^{d}W_{\{q,k\}}x_m\\[0.7em]
R_{\Theta,m}^{d}=
\begin{pmatrix}
\cos m\theta_1 & -\sin m\theta_1 & 0 & 0 & \cdots & 0 & 0\\
\sin m\theta_1 & \cos m\theta_1 & 0 & 0 & \cdots & 0 & 0\\
0 & 0 & \cos m\theta_2 & -\sin m\theta_2 & \cdots & 0 & 0\\
0 & 0 & \sin m\theta_2 & \cos m\theta_2 & \cdots & 0 & 0\\
\vdots & \vdots & \vdots & \vdots & \ddots & \vdots & \vdots\\
0 & 0 & 0 & 0 & \cdots & \cos m\theta_{d/2} & -\sin m\theta_{d/2}\\
0 & 0 & 0 & 0 & \cdots & \sin m\theta_{d/2} & \cos m\theta_{d/2}
\end{pmatrix}
\end{gathered}
$$
## Hyperparameters
### 共识
#### FFN
对于一般的双层 FFN：$\operatorname{FFN}(x)=\operatorname{ReLU}(xW _1+b_ 1)W_ 2+b_ 2$（Transformer 里用的）
- $d_{\text{model}}$：Transformer 隐藏状态的维度，也就是 FFN 的输入和输出维度。
- $d_{ff}$：FFN 中间隐藏层的维度。

一般要求 $d_{ff}=4d_{\text{model}}$（**对于 GLU，要乘以 2/3**），效果尤其的好 <a class="note-figure" href="/notes/cs336/03-architecture/07.svg" style="max-width:700px"><img src="/notes/cs336/03-architecture/07.svg" width="1200" height="640" alt="FFN 的宽度与深度比较" loading="lazy" decoding="async" /></a>
#### Heads
多头注意力的**总维度要与单头注意力的维度大致相同**，而不是每个头的维度都与单头相同
#### Aspect ratios
把模型的规模放大时，最好保持原有的宽深比

<a class="note-figure" href="/notes/cs336/03-architecture/08.png" style="max-width:571px"><img src="/notes/cs336/03-architecture/08.png" width="873" height="466" alt="各语言模型的宽深比" loading="lazy" decoding="async" /></a>

按深度方向切割以并行会非常麻烦，且容易产生错误，但是按照宽度方向就不会

<a class="note-figure" href="/notes/cs336/03-architecture/09.png" style="max-width:375px"><img src="/notes/cs336/03-architecture/09.png" width="472" height="360" alt="不同参数规模下宽深比与损失的关系" loading="lazy" decoding="async" /></a> 纵坐标是 Loss Increase（越低越好）
<a class="note-figure" href="/notes/cs336/03-architecture/10.png" style="max-width:505px"><img src="/notes/cs336/03-architecture/10.png" width="879" height="868" alt="改变网络宽度与深度的实验" loading="lazy" decoding="async" /></a>
- DM（左列）：Model Dimension，即 $d_{\text{model}}$，增加模型宽度。
- NL（右列）：Number of Layers，即 Transformer Block 的数量，增加模型深度。
#### Dropout and Regularization
有一种观点：语言数据过于多了，每个数据只用一次，也远远多于我们的要求。所以实际上并不用考虑语言建模时的过拟合

<a class="note-figure" href="/notes/cs336/03-architecture/11.png" style="max-width:299px"><img src="/notes/cs336/03-architecture/11.png" width="498" height="484" alt="不同语言模型采用的 Dropout 和权重衰减" loading="lazy" decoding="async" /></a>

<a class="note-figure" href="/notes/cs336/03-architecture/12.png" style="max-width:730px"><img src="/notes/cs336/03-architecture/12.png" width="2200" height="734" alt="正则化对训练和评估的影响" loading="lazy" decoding="async" /></a>

权重衰减不一定是一个正则化手段（左图），他实际上和优化器相互作用，以增强优化效果（中图）
### 总结

<a class="note-figure" href="/notes/cs336/03-architecture/13.png" style="max-width:428px"><img src="/notes/cs336/03-architecture/13.png" width="928" height="862" alt="前馈层、注意力头和宽深比的常用设置" loading="lazy" decoding="async" /></a>
## Stability

<a class="note-figure" href="/notes/cs336/03-architecture/14.png" style="max-width:532px"><img src="/notes/cs336/03-architecture/14.png" width="1155" height="843" alt="训练损失与梯度尖峰" loading="lazy" decoding="async" /></a>
### 源头
#### Softmax
注意力和输出头（危险区，尤其是注意力）

**输出头**：

<a class="note-figure" href="/notes/cs336/03-architecture/15.png" style="max-width:700px"><img src="/notes/cs336/03-architecture/15.png" width="1113" height="237" alt="输出层的归一化与对数配分项" loading="lazy" decoding="async" /></a>

多加一个惩罚 Z 偏离 1 的项——Z-loss

**Attention**：\
**QK-norm**

<a class="note-figure" href="/notes/cs336/03-architecture/16.png" style="max-width:632px"><img src="/notes/cs336/03-architecture/16.png" width="822" height="298" alt="QK-Norm 在注意力模块中的位置" loading="lazy" decoding="async" /></a>

在原来的基础上 QK 基础上加上一个 RMS归一化，使得他们和 Softmax 有相同尺度

**Logit soft-capping**

<a class="note-figure" href="/notes/cs336/03-architecture/17.png" style="max-width:314px"><img src="/notes/cs336/03-architecture/17.png" width="517" height="300" alt="对注意力 logits 进行软截断" loading="lazy" decoding="async" /></a>

Gemma 对注意力的 logits 在某个值上进行 soft-capping。这种方法太激进，以至于会降低性能
## Attention heads
### Group Query Attention(GQA/MQA)

<a class="note-figure" href="/notes/cs336/03-architecture/18.png" style="max-width:520px"><img src="/notes/cs336/03-architecture/18.png" width="745" height="334" alt="多头注意力的计算步骤" loading="lazy" decoding="async" /></a>

总的算数操作约为 $bnd^2$，内存读取是 $bnd+bhn^2+d^2$（$h$ 是头数）\
算术强度是 $O\big((\dfrac1k+\dfrac1{bn})^{-1}\big)$

KV cache（显然是可以 cache 的）用显存换速度\
总的算术操作不变，总内存读取变为 $bn^2d+nd^2$\
算术强度为 $O\big((\dfrac nd+\dfrac1{b})^{-1}\big)$

MQA：让所有注意力头共用相同的 KV，只有 Q 不同

<a class="note-figure" href="/notes/cs336/03-architecture/19.png" style="max-width:558px"><img src="/notes/cs336/03-architecture/19.png" width="1078" height="612" alt="多个查询头共享 KV 缓存" loading="lazy" decoding="async" /></a>

算数强度为 $O\big((\dfrac1d+\dfrac n{dh}+\dfrac1b\big)^{-1})$。相当于是把 KV cache 缩小了 $h$ 倍\
但是这会损失性能

GQA：几个注意力头共用相同 KV

<a class="note-figure" href="/notes/cs336/03-architecture/20.png" style="max-width:730px"><img src="/notes/cs336/03-architecture/20.png" width="1346" height="460" alt="多头、分组查询和多查询注意力" loading="lazy" decoding="async" /></a>

### Sparse / Sliding window attention

<a class="note-figure" href="/notes/cs336/03-architecture/21.png" style="max-width:559px"><img src="/notes/cs336/03-architecture/21.png" width="1088" height="578" alt="Gemma 交替使用局部与全局注意力的结构" loading="lazy" decoding="async" /></a>
