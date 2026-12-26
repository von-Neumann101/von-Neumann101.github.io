---
title: "注意力的替代与混合专家"
description: "用固定大小的状态理解线性注意力，再看混合专家模型如何选择专家、分配计算量和保持负载均衡。"
pubDate: "2026-12-26"
lang: "zh"
series: "CS336"
part: 4
tags: ["CS336"]
---

## Attention Alternative
### 局限

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/01.png" style="max-width:700px"><img src="/notes/cs336/04-attention-and-moe/01.png" width="1865" height="718" alt="上下文长度的增长和注意力计算开销" loading="lazy" decoding="async" /></a>

随着时间，上下文窗口以指数增长，而 Attention 相对于序列长度，又是二次方的时间（对于长序列，注意力比 MLP 消耗更多的时间）

上节课给出了一些局部注意力的方法，这可以明显减少成本；同时，也可以通过 CSAPP 里的方法(System engineering)，不改变渐进复杂度的情况下，**减少常数**。如 Flash Attention

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/02.png" style="max-width:434px"><img src="/notes/cs336/04-attention-and-moe/02.png" width="870" height="588" alt="不同序列长度下注意力内核的加速比" loading="lazy" decoding="async" /></a>
### Linear Attention
$$
\text{Attention}(Q,K,V)=\rho(QK^T)V
$$
如果 $\rho$ 不是 $\text{softmax}$ 而是恒等映射，我们可以修改矩阵乘法的顺序：
$$
(QK^T)V=Q(K^TV)
$$
写成一种递推的形式：
$$
S_t=S_{t-1}+k_tv_t^T\quad y_t=q_t^TS_t
$$
这有点类似于 RNN：
- 隐藏状态：$h_t=f(h_{t-1},x_t)$
- 输出：$y_t=g(h_t)$

注意，无论生成了多少的 token，$S_t\in\mathbb R^{d_k\times d_v}$. 相当于我们把 KV 融合到了一个固定大小的矩阵 $S_t$ 里，再把所有 KV 持续累积到一个固定大小的矩阵中。

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/03.png" style="max-width:730px"><img src="/notes/cs336/04-attention-and-moe/03.png" width="1850" height="739" alt="MiniMax 的混合注意力结构" loading="lazy" decoding="async" /></a>

由于 KV 的这种融合会造成表达能力的下降，对于整体的模型来说，必须要有二次复杂度的注意力参与（Minimax 使用 7:1 的线性注意力混合）

**作用**：\
上面的两种写法分别表示了 Attention 的并行和 RNN 的串行，他们分别用在训练，推理：
- 训练：\
  Attention 使用矩阵乘法，这是 GPU 擅长的。但如果使用 RNN 的串行，必须对每一个 token 依次串行计算
- 推理：（Attention 使用 KV cache）
  $$
  y_{1001}=\operatorname{softmax}\left( \frac{q_{1001}K_{1:1001}^{\top}}{\sqrt{d_k}} \right)V_{1:1001}
  $$
  单步注意力计算随着历史长度线性增长（Q 要查询整个历史）\
  而 RNN 只需要计算新增的 $kv$，再乘以一个 $q$ 即可，这是常数计算量（Q 查询当前状态）
##### Mamba-2
类似于 LSTM，加入一个控制信息的参数（可学习）：
$$
\begin{aligned} S_t&=\gamma_tS_{t-1}+k_tv_t^\top\\ y_t&=q_t^\top S_t+v_t^\top D \\\gamma_t&=f(x_t)\end{aligned}
$$
$D$ 通常是可学习的逐通道系数，可以表示成对角矩阵（相当于是缩放一个向量每个维度的数）
#### Gated delta net
$$
\begin{aligned} S_t&=\gamma_t(I-\beta_tk_tk_t^\top)S_{t-1}+\beta_tk_tv_t^\top\\ y_t&=q_t^\top S_t \\\gamma_t&=f(x_t)\\
\beta _t&=f(x_t)\end{aligned}
$$
Qwen 是用 3 比 1 的混合比例
#### Performance

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/04.png" style="max-width:384px"><img src="/notes/cs336/04-attention-and-moe/04.png" width="482" height="439" alt="不同混合比例的验证结果" loading="lazy" decoding="async" /></a>

黑色虚线是指全注意力，比例在到达某一个点以后性能开始显著下降（长上下文性能），pure 就是 RNN
### Others
#### Do Sparse Attention(DSA)
重要性分数：
$$
I_{t,s}=\sum_{j=1}^{H^I}w_{t,j}^I\cdot\operatorname{ReLU}\left(q_{t,j}^I\cdot k_s^I\right)
$$
对重要性分数做全注意力：
$$
u_t=\operatorname{Attn}\left(h_t,\left\{c_s\mid I_{t,s}\in\operatorname{Top\text{-}k}(I_{t,:})\right\}\right)
$$

相当于先从长上下文中选择重要的部分，再对重要的部分使用全注意力（虽然他们都是平方复杂度，但是前者可以常数优化）\
实际使用的方法是：先训练一个正常的 Transformer，在要拓展到长上下文的情况下（模型一般在短上下文训练，然后再进行长上下文的拓展），再引入 $I_{t,s}$（并在这基础上训练）

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/05.png" style="max-width:700px"><img src="/notes/cs336/04-attention-and-moe/05.png" width="1049" height="424" alt="稀疏注意力的计算量对比" loading="lazy" decoding="async" /></a>
#### MoE
高效的 MLP

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/06.png" style="max-width:700px"><img src="/notes/cs336/04-attention-and-moe/06.png" width="2158" height="598" alt="稠密前馈层与混合专家层" loading="lazy" decoding="async" /></a>

我们把 FFN 的参数量翻若干倍（也就是说 $\text{FFN i}$ 和 $\text{FFN}$ 有相同的大小），同时有一种方法能告诉模型在某次前向的时候要用哪个 FFN。参数量增加了，但是不影响成本

假设输入序列有 4 个 token，$X=[x_1,x_2,x_3,x_4]$，中间状态 $H=[h_1,h_2,h_3,h_4]\in\mathbb R^{4\times d_{\text{model}}}$，我们为每个状态计算一种路由方式：

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/07.svg" style="max-width:436px"><img src="/notes/cs336/04-attention-and-moe/07.svg" width="330" height="207" alt="同一序列中的不同 token 选择不同专家" loading="lazy" decoding="async" /></a>

MoE 能带来免费的升级

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/08.png" style="max-width:700px"><img src="/notes/cs336/04-attention-and-moe/08.png" width="1876" height="750" alt="增加专家数量对性能和计算量的影响" loading="lazy" decoding="async" /></a>
##### Routing Function
三种方式，但是目前最常用第一种：

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/09.png" style="max-width:634px"><img src="/notes/cs336/04-attention-and-moe/09.png" width="1372" height="620" alt="token 选择专家与专家选择 token" loading="lazy" decoding="async" /></a>

1. 直接计算一个线性投影，根据 logits 分数选择前两位专家 <a class="note-figure" href="/notes/cs336/04-attention-and-moe/10.png" style="max-width:730px"><img src="/notes/cs336/04-attention-and-moe/10.png" width="1209" height="308" alt="按得分选择前 K 个专家" loading="lazy" decoding="async" /></a>
2. 取输入 $x$ 的哈希，然后发送到不同的前馈网络（不常用）<a class="note-figure" href="/notes/cs336/04-attention-and-moe/11.png" style="max-width:359px"><img src="/notes/cs336/04-attention-and-moe/11.png" width="745" height="476" alt="哈希路由" loading="lazy" decoding="async" /></a>
3. 强化学习也能训练路由（开销巨大）
   <a class="note-figure" href="/notes/cs336/04-attention-and-moe/12.png" style="max-width:357px"><img src="/notes/cs336/04-attention-and-moe/12.png" width="722" height="461" alt="通过强化学习训练路由" loading="lazy" decoding="async" /></a>
4. 线性分配（精确求解最佳分配，但是过于昂贵）
   <a class="note-figure" href="/notes/cs336/04-attention-and-moe/13.png" style="max-width:361px"><img src="/notes/cs336/04-attention-and-moe/13.png" width="722" height="461" alt="平衡指派路由" loading="lazy" decoding="async" /></a>

**Top-k**：\
取前 $k$ 个专家的加权分数作为 FFN 输出（有残差流）
$$
h_t^l = \sum_{i=1}^{N} \left(g_{i,t}\operatorname{FFN}_i(u_t^l)\right) + u_t^l
$$
使用点积 softmax 作为选取标准
$$
\begin{gathered}
g_{i,t} =
\begin{cases}
s_{i,t}, & s_{i,t} \in \operatorname{TopK}(\{s_{j,t}\mid 1\le j\le N\},K),\\
0, & \text{otherwise}.
\end{cases}
\\
s_{i,t} = \operatorname{Softmax}_i\left((u_t^l)^\top e_i^l\right)
\end{gathered}
$$

**Shared Expert**：有对于所有的 FFN 启动的专家

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/14.png" style="max-width:646px"><img src="/notes/cs336/04-attention-and-moe/14.png" width="1370" height="665" alt="稠密、稀疏和共享专家结构" loading="lazy" decoding="async" /></a>

效果：

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/15.png" style="max-width:634px"><img src="/notes/cs336/04-attention-and-moe/15.png" width="1141" height="656" alt="不同专家结构的基准结果" loading="lazy" decoding="async" /></a>
<a class="note-figure" href="/notes/cs336/04-attention-and-moe/16.png" style="max-width:624px"><img src="/notes/cs336/04-attention-and-moe/16.png" width="1131" height="597" alt="不同路由设置的损失与评估曲线" loading="lazy" decoding="async" /></a>
##### Train MoE
我们使用了 $\text{Top-k}$，这是不可微分的（不可能在训练的时候激活所有的专家，只能用稀疏性方法，而这是不可微分的）

**启发性方法**：\
有一个问题是，如果一个专家初始得分略高，Routing 就会更多把梯度传到这里，进而使得专家在训练的时候得分更高......，最后导致这个专家非常容易被路由，其他的专家几乎不被路由——专家坍缩

抑制一个专家获得的 token 数：

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/17.png" style="max-width:700px"><img src="/notes/cs336/04-attention-and-moe/17.png" width="1323" height="637" alt="平衡专家负载的辅助损失" loading="lazy" decoding="async" /></a>
- $f_i$：实际有多少比例的 Token 被分配给专家 $i$
- $P_i$：Router 平均愿意给专家 $i$ 分配多少概率

比如 $2$ 个专家 $4$ 个 token：\
我们计算了每个 token 的 logits $[p_1,p_2,p_3,p_4]$，并得到他们路由去处 $[1,1,1,2]$\
那么
$$
f_1=\frac34\quad f_2=\frac14
$$
$$
P_i=\frac{p_{i1}+p_{i2}+p_{i3}+p_{i4}}{4}
$$

这是非常重要的：

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/18.png" style="max-width:616px"><img src="/notes/cs336/04-attention-and-moe/18.png" width="963" height="754" alt="辅助损失权重对训练和负载的影响" loading="lazy" decoding="async" /></a>

**系统优化**：\
Deepseek 还要求路由也要按设备均衡。以提高训练、推理效率

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/19.png" style="max-width:672px"><img src="/notes/cs336/04-attention-and-moe/19.png" width="1277" height="303" alt="设备间的均衡约束" loading="lazy" decoding="async" /></a>

通讯比较耗时，尤其是高维的激活值。所以，对于除了 Shared Expert 以外的专家，我们让其在 Latent Space 运行。

可以更高效的利用 GPU(图三)

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/20.png" style="max-width:700px"><img src="/notes/cs336/04-attention-and-moe/20.png" width="1677" height="442" alt="不同 token 分组与计算布局" loading="lazy" decoding="async" /></a>

**随机性**：Dropless 解决了\
每个专家（有可能）有处理 token 数的上限，达到上限了这个 token 会不经专家处理（恒等映射）直接到下一层（在你的消息和别人的消息组成了一个 Batch 时可能出现）

**upcycling**：

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/21.png" style="max-width:660px"><img src="/notes/cs336/04-attention-and-moe/21.png" width="1245" height="539" alt="将稠密模型转换为混合专家模型" loading="lazy" decoding="async" /></a>

升级复用一个稠密模型
##### Issues
###### Stability
我们在路由的时候用了 softmax，而这是非常危险的（softmax 容易导致不稳定性）

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/22.png" style="max-width:652px"><img src="/notes/cs336/04-attention-and-moe/22.png" width="1096" height="182" alt="提高路由计算精度并约束 logits" loading="lazy" decoding="async" /></a>

效果：

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/23.png" style="max-width:730px"><img src="/notes/cs336/04-attention-and-moe/23.png" width="963" height="353" alt="路由稳定性实验" loading="lazy" decoding="async" /></a>
###### Fine-tuning
MoE 的参数非常多，难以微调（极其容易过拟合）

<a class="note-figure" href="/notes/cs336/04-attention-and-moe/24.png" style="max-width:351px"><img src="/notes/cs336/04-attention-and-moe/24.png" width="507" height="385" alt="稀疏模型与稠密模型的微调曲线" loading="lazy" decoding="async" /></a>

解决方法是使用注意力微调（微调非 MoE 层），或者大量数据训练

MTP（一次预测多个 token）
