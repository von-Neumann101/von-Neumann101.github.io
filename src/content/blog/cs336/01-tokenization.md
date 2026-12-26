---
title: "概览与分词"
description: "比较字符、字节和词级分词的压缩比，再用字节对编码（BPE）从语料里构建词表。"
pubDate: "2026-12-26"
lang: "zh"
series: "CS336"
part: 1
tags: ["CS336"]
---

Scaling Law：能预测超参数、模型性能等随着模型大小变化的规律
## Tokenization
Encoder-Decoder，将文本和数组相互转换

Tokenization 有些奇怪：前面有一个空格的单词和这个单词是不同的，在中间和在开头的单词是不同的

**压缩比**：一段文本（字符串）的字节数除以 token 数就是压缩比

- 字符级分词器：把每个字符拆开，并编码为一个 token (Unicode)。Unicode 里有大量几乎用不到的 token，而且压缩比大概很低
  <a class="note-figure" href="/notes/cs336/01-tokenization/01.png" style="max-width:479px"><img src="/notes/cs336/01-tokenization/01.png" width="884" height="228" alt="字符级分词的编码、解码与压缩比" loading="lazy" decoding="async" /></a>
- 字节级分词器：把每一个字符变为一串字节序列 (UTF-8)。这会使得数组非常长，而且显然有多少字节就有多少 token，压缩比为 1
  <a class="note-figure" href="/notes/cs336/01-tokenization/02.png" style="max-width:630px"><img src="/notes/cs336/01-tokenization/02.png" width="1151" height="222" alt="字节级分词的编码、解码与压缩比" loading="lazy" decoding="async" /></a>
- 词级分词器：以单词为一个 token（空格、逗号等隔开的）。词表是无界的，这无法建模
- 字节对编码(BPE)：在原始文本训练，构建一个**针对该数据定制的词表**。可能常见的序列能被一个 token 表示，罕见的序列就需要多个 token 表示
  1. 把文本变为字节序列
  2. 统计连续出现的字节二元组次数
  3. 合并出现次数最多的那一对为一个新的 token（把二元组作为新的一个 token）
  4. 重复，直到达到目标词表大小（或者无法进行合并）

也许未来没有分词器了，但是仍然要有以下性质：\
模型在文本序列的抽象上操作，且划分块的大小应该是可变的（如 BPE 把常见的二元组合并）
