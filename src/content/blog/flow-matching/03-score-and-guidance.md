---
title: "Score Matching and Guidance"
description: "考察分布的对数密度梯度如何进入扩散方程，再比较分类器引导和无分类器引导。"
pubDate: "2026-12-26"
lang: "zh"
series: "Flow Matching and Diffusion Model"
part: 3
tags: ["Flow Matching", "扩散模型"]
---

## Score Matching
Flow Model的另外一种训练方法（两者等价，但是Score后面会涉及到，所以这里会讲到）

<a class="note-figure" href="/notes/flow-matching/03-score-and-guidance/01.png" style="max-width:607px"><img src="/notes/flow-matching/03-score-and-guidance/01.png" width="955" height="546" alt="对数密度与对应的得分场" loading="lazy" decoding="async" /></a>

**Conditional Score**：$\nabla_x\log p_t(x\mid z)$\
**Marginal Score**：$\nabla_x\log p_t(x)$\
二者之间的关系为：
$$
\nabla_x \log p_t(x)=\int\nabla_x\log p_t(x\mid z)\frac{p_t(x\mid z)p_{data}(z)}{p_t(x)}dz
$$
早期的Diffusion Model学习Score Function\
这是由于Score Function只是Vector Field的重参数化。也就是说SF和VF是**等价**的
$$
\begin{align*}
&u _ { t } ^ { \mathrm { t a r g e t } } ( x | z ) = a _ { t } \nabla \operatorname { l o g } p _ { t } ( x | z ) + b _ { t } x\\
&u _ { t } ^ { \mathrm { t a r g e t } } ( x ) = a _ { t } \nabla \operatorname { l o g } p _ { t } ( x ) + b _ { t } x\\
&\text{其中，}a _ { t } = \left( \beta _ { t } ^ { 2 } \frac { \dot { \alpha } _ { t } } { \alpha _ { t } } - \dot { \beta } _ { t } \beta _ { t } \right), \quad b _ { t } = \frac { \dot { \alpha } _ { t } } { \alpha _ { t } }
\end{align*}
$$
**Score network**：$s_t^\theta(x)\in\mathbb{R}^d$\
**SM loss**：$L_{SM}(\theta)=\mathbb{E}_{t,z,x}[||s_t^\theta(x)-\nabla\log p_t(x)||^2]$\
**Denoising SM loss**：$L_{DSM}(\theta)=\mathbb{E}_{t,z,x}[||s_t^\theta(x)-\nabla\log p_t(x\mid z)||^2]$\
同样的，他们之间满足
$$
L_{SM}(\theta)=L_{DSM}(\theta)+C\qquad C\text{是与}\theta\text{无关的常数}
$$
**SDE sampling**：\
我们已知$X_0\sim p_{init},\ dX_t=u_t^{target}(X_t)dt\Longrightarrow X_t\sim p_t$\
定理：（$\sigma_t\ge 0$是任意的）
$$
X_0\sim p_{init},\ dX_t=[u_t^{target}(X_t)+\underbrace{\frac{\sigma_t^2}{2}\nabla\log p_t(X_t)}_{\text{梯度场修正噪声}}]dt+\sigma_tdW_t\Longrightarrow X_t\sim p_t
$$
注意，这里对于任意一个扩散系数，其**边缘分布$p_t$都是一样的，只是轨迹不同**（不改变结果）\
**Fokker-Planck equation**\
给定$X_0\sim p_{init},\ dX_t=\underbrace{[u_t^{target}(X_t)+\frac{\sigma_t^2}{2}\nabla\log p_t(X_t)]}_{u_t}dt+\sigma_tdW_t$，有以下恒等关系
$$
X_t\sim p_t\Longleftrightarrow \frac{d}{dt}p_t(x)=-\mathrm{div}(p_tu_t)(x)+\frac{\sigma_t^2}{2}\Delta p_t(x)
$$
Laplacian算子：
$$
\Delta W_t(x)=\mathrm{div}(\nabla W_t)(x)
$$
Proof.
$$
\begin{align*}
\frac{d}{dt}p_t(x)&=\underbrace{-\mathrm{div}(p_tu_t^{target})(x)}_{\text{连续性方程}}\underbrace{-\mathrm{div}(\frac{\sigma_t^2}{2}\nabla p_t)(x)+\frac{\sigma_t^2}{2}\Delta p_t(x)}_{=0}\\
&=-\mathrm{div}(p_tu_t^{target}+\frac{\sigma_t^2}{2}\nabla p_t)+\frac{\sigma_t^2}{2}\Delta p_t(x)\\
&=-\mathrm{div}(p_t[u_t^{target}+\frac{\sigma_t^2}{2}\nabla \log p_t])+\frac{\sigma_t^2}{2}\Delta p_t(x)
\end{align*}
$$
实际上ODE就是理论最优，而且理论上，sigma不会改变模型的效果。但是**实际上**存在一个极大值点（到达该点需要用SDE）\
然而我们只是**估计**一个向量场，实际运行的时候，ODE 轨迹可能走偏。一旦走偏，**确定性** ODE 会继续沿着错误方向走，没有自动修正机制

题外话（模拟分子）

<a class="note-figure" href="/notes/flow-matching/03-score-and-guidance/02.png" style="max-width:333px"><img src="/notes/flow-matching/03-score-and-guidance/02.png" width="698" height="578" alt="Langevin 动力学与分子的平衡分布" loading="lazy" decoding="async" /></a>
## Guidance
**Guidance**：**根据提示词生成图片**\
Unguided指的是不具体指定生成图片的内容，反之则指定
### Vanilla Guidance
数据的分布$(z,y)\sim p_{data}$，这里$y$就是Prompt，从数据中读取的分布还包含了**配对的**提示词和数据\
**Guided VF**：$u_t^{\theta}(x\mid y)\in\mathbb{R}^d$\
**Guided FM loss**：
$$
L_{\mathrm{CFM}}(\theta)
=
\mathbb{E}_{t,z,x}
\left[
\left\|
u_t^\theta(x\mid y)-u_t^{target}(x\mid z)
\right\|^2
\right]\qquad (z,y)\sim p_{data},\ x\sim p_t(\cdot\mid z),\ t\text{为}0\text{到}1\text{之间的随机数}
$$
我们只是加入了一个新的输入——Prompt，而且从公式看出来新加入的输入只不过像一个**符号**，并没有从公式关系中看出一个Prompt和Data之间的某种联系
### Classifier Guidance
贝叶斯公式给出（此处的$p_t$发生了方法重载）
$$
p_t(x\mid y)=\frac{p_t(y\mid x)p_t(x)}{p_t(y)}
$$
我们对等式左右两边取Score Function
$$
\nabla_x\log p_t(x\mid y)=\nabla_x\log p_t(y\mid x)+\nabla_x\log p_t(x)
$$
我们知道评分函数和向量场等价，得到：
$$
\underbrace{u_t^{target}(x\mid y)}_{Guidance\ vector\ field}=u_t^{target}(x)+\underbrace{a_t\nabla\log p_t(y\mid x)}_{Classifier}
$$
$p_t(y\mid x)$的含义是——给定图片$x$，符合他的$y$的概率有多大

<a class="note-figure" href="/notes/flow-matching/03-score-and-guidance/03.png" style="max-width:257px"><img src="/notes/flow-matching/03-score-and-guidance/03.png" width="604" height="442" alt="分类器梯度对无条件向量场的修正" loading="lazy" decoding="async" /></a>
### Classifier-Free Guidance(CFG)

<a class="note-figure" href="/notes/flow-matching/03-score-and-guidance/04.png" style="max-width:481px"><img src="/notes/flow-matching/03-score-and-guidance/04.png" width="1056" height="502" alt="引导强度如何改变目标向量场" loading="lazy" decoding="async" /></a>

**Prompt-Reinforced VF**：我们让提示词对应的向量增大（无条件），得到提示词强化向量场
$$
\tilde{u}_t^w(x\mid y)=u_t^{target}(x)+wa_t\nabla_x\log p_t(y\mid x)=u_t^{target}(x)+w(u_t^{target}(x\mid y)-u_t^{target}(x))
$$
这里所谓的提示词增强可以理解为是为了加强提示词的作用，但笔者认为更重要的是可以**进行上面的变形**

这里的变形很重要， 这决定了是否为**Classifier-Free**，如果使用前者，我们需要训练一个Classifier（不能用现成的，因为没有现成的分类器能把噪声图片推到符合提示词的地方），这增加了工作量。不过还不够——显然$u_t(x\mid y)$和$u_t(x)$不是一个东西，用不了一个神经网络，我们再做一个非常简单的变换
$$
\tilde{u}_t^w(x\mid y)=wu_t^{\theta}(x\mid y)+(1-w)u_t^{\theta}(x\mid \emptyset)
$$
**把边缘向量场看作 *没有输入提示词（提示词为空）* 的Guidance VF，这样就完全不需要Classifier了，只需要一个神经网络即可**\
对比：

<a class="note-figure" href="/notes/flow-matching/03-score-and-guidance/05.png" style="max-width:730px"><img src="/notes/flow-matching/03-score-and-guidance/05.png" width="1235" height="484" alt="不同引导设置下的猫狗样本" loading="lazy" decoding="async" /></a>

算法：\
在训练的时候，我们的目标是VF，我们**既要让他对有提示词的熟悉，也要让他对无提示词的熟悉**。不过，我们不用把无提示词当做特例，我们把无提示词看为一种提示词。既然大家提示词，我们肯定要让一个提示词数据集包含每一种数据集才最好，所以我们让无提示词这一提示词的占比为$p$（一般20%最优）

<a class="note-figure" href="/notes/flow-matching/03-score-and-guidance/06.png" style="max-width:582px"><img src="/notes/flow-matching/03-score-and-guidance/06.png" width="942" height="516" alt="随机丢弃条件的无分类器引导训练" loading="lazy" decoding="async" /></a>

<a class="note-figure" href="/notes/flow-matching/03-score-and-guidance/07.png" style="max-width:585px"><img src="/notes/flow-matching/03-score-and-guidance/07.png" width="1027" height="263" alt="无分类器引导的采样过程" loading="lazy" decoding="async" /></a>

**注意到这里CFG对于同一个样本，需要调用两次神经网络——一次无提示词，一次有提示词**

**CFG**（尤其是在$w>1$的时候）不再拟合一个所谓的$p_{data}(x\mid y)$了，它在拟合一个人类的**经验数据**（来源于我们放大了Prompt的作用）——不是从严格的概率建模原则自然推出的最优方法，而是一个**实际效果很好**的技巧

<a class="note-figure" href="/notes/flow-matching/03-score-and-guidance/08.png" style="max-width:730px"><img src="/notes/flow-matching/03-score-and-guidance/08.png" width="989" height="280" alt="引导变强时分布逐渐集中" loading="lazy" decoding="async" /></a>

这里让中间的模糊部分坍缩了，把分布压到更强烈符合Prompt的位置


弹吉他的熊猫：

<a class="note-figure" href="/notes/flow-matching/03-score-and-guidance/09.png" style="max-width:597px"><img src="/notes/flow-matching/03-score-and-guidance/09.png" width="1016" height="821" alt="不同引导强度下弹吉他的熊猫" loading="lazy" decoding="async" /></a>
