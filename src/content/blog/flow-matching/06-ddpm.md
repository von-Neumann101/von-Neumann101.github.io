---
title: "Denoising Diffusion Probabilistic Models"
description: "DDPM 论文笔记，记录反向过程的联合分布、逐步高斯转移与马尔可夫性。"
pubDate: "2026-12-26"
lang: "zh"
series: "Flow Matching and Diffusion Model"
part: 6
tags: ["Flow Matching", "扩散模型", "论文笔记"]
---

$x_0\sim q(x_0)$来源于数据集\
$p _ { \theta } ( { \bf x } _ { 0 : T } )$称为反向过程
$$
p _ { \theta } ( { \bf x } _ { 0 : T } ):= p ( { \bf x } _ { T } ) \prod _ { t = 1 } ^ { T } p _ { \theta } ( { \bf x } _ { t - 1 } | { \bf x } _ { t } ), \qquad p _ { \theta } ( { \bf x } _ { t - 1 } | { \bf x } _ { t } ) := { \cal N } ( { \bf x } _ { t - 1 } ; \boldsymbol { \mu } _ { \theta } ( { \bf x } _ { t }, t ), \boldsymbol { \sum } _ { \theta } ( { \bf x } _ { t }, t ) )
$$
注意第一个式子，他定义了$p_\theta$的Markov性
