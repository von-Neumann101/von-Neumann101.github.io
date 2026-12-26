---
title: "Assignment 1 · Python 多进程"
description: "用 Python 的 Process 和 Pool 启动子进程、传递参数，并说明 Windows 上为什么要保护主入口。"
pubDate: "2026-12-26"
lang: "zh"
series: "CS336"
part: 8
tags: ["CS336"]
---

## Python 多进程
进程：一个正在运行的程序实例，拥有自己的执行过程和内存空间。\
进程之间默认不共享普通 Python 变量的内存。
```python
from multiprocessing import Process
import os
import time


def task(n):
    print(f"进程 {os.getpid()}：任务 {n} 开始")
    time.sleep(2)
    print(f"任务 {n} 结束")


if __name__ == "__main__":
    p1 = Process(target=task, args=(1,))
    p2 = Process(target=task, args=(2,))

    p1.start()
    p2.start()

    p1.join()
    p2.join()

    print("全部任务完成")
```

`p1 = Process(target=task, args=(1,))` 创建进程对象：`target=task` 表示要执行的函数；`arg=(1,)` 表示传递给函数的参数（必须写成 tuple 的形式）\
`p1.start()` 表示启动子进程 `p1`，也就是执行 `task(1)`\
`.join()` 表示主进程等待 `p1` 执行结束

```python
p1.start()
p1.join()

p2.start()
p2.join()
```
**这段程序是串行**，因为主进程要等待 `p1` 结束才会继续执行后面的语句

> **`if __name__ == "__main__":`**\
> 当 Python 直接运行一个文件时，这个文件的 `__name__` 通常就是 `"__main__"`。\
> 而 Windows 创建新 Python 进程通常使用 `spawn` 机制：启动一个新的解释器，再导入所需模块。\
> 如果把创建子进程的代码直接放在顶层，子进程导入模块时也可能再次创建子进程，造成递归启动问题。\
> 因此，要把启动进程的代码放在上述判断中。\
> 函数定义仍然放在外面，确保子进程可以找到它们。

如何获取执行结果——**进程池(pool)**

1000 个计算任务，可以为每个任务创建一个新的进程，但是创建和销毁都要开销。合理的做法是先创建 4 个工作进程，让他们不断领取任务，完成后再处理下一个

```python
from multiprocessing import Pool


def square(x):
    return x * x


if __name__ == "__main__":
    numbers = [1, 2, 3, 4, 5]

    with Pool(processes=2) as pool:
        results = pool.map(square, numbers)

    print(results)
```
`Pool(processes=2)`：创建一个最多使用 2 个工作进程的进程池。\
`pool.map(square, numbers)`：对 `numbers` 中的每一个元素调用 `square()`

对于多个参数：
```python
from multiprocessing import Pool


def add(a, b):
    return a + b


if __name__ == "__main__":
    tasks = [
        (1, 2),
        (3, 4),
        (5, 6)
    ]

    with Pool(2) as pool:
        results = pool.starmap(add, tasks)

    print(results)
```
