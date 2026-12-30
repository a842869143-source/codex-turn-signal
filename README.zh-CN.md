<p align="center">
  <picture>
    <source media="(max-width: 680px) and (prefers-color-scheme: dark)" srcset="docs/showcase/signal-narrow-dark.svg">
    <source media="(max-width: 680px)" srcset="docs/showcase/signal-narrow.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/signal-dark.svg">
    <img src="docs/showcase/signal.svg" width="100%" alt="Turn Signal for Codex">
  </picture>
</p>

<h3 align="center">Codex 开始执行了吗？</h3>

<p align="center">重发前，先看输入和回合记录。</p>

<p align="center">
  <a href="https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.4.0/Turn-Signal-Demo.html"><picture><source media="(max-width: 378px)" srcset="docs/showcase/demo-small-zh.svg"><img alt="下载单文件离线演示" src="docs/showcase/demo-zh.svg"></picture></a>
  &nbsp;
  <a href="https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.4.0/Turn-Signal-0.4.0-windows-x64.zip"><picture><source media="(max-width: 378px) and (prefers-color-scheme: dark)" srcset="docs/showcase/windows-small-zh-dark.svg"><source media="(max-width: 378px)" srcset="docs/showcase/windows-small-zh.svg"><source media="(prefers-color-scheme: dark)" srcset="docs/showcase/windows-zh-dark.svg"><img alt="下载 Windows x64 便携包" src="docs/showcase/windows-zh.svg"></picture></a>
</p>

<p align="center">
  <a href="README.md"><strong>English</strong></a> &nbsp;·&nbsp;
  <a href="docs/guide.zh-CN.md">使用指南</a> &nbsp;·&nbsp;
  <a href="https://github.com/a842869143-source/codex-turn-signal/releases/tag/v0.4.0">v0.4.0</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce) and (max-width: 680px) and (prefers-color-scheme: dark)" srcset="docs/showcase/still-narrow-zh-dark.webp">
    <source media="(prefers-reduced-motion: reduce) and (max-width: 680px)" srcset="docs/showcase/still-narrow-zh.webp">
    <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/showcase/still-zh-dark.webp">
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/showcase/still-zh.webp">
    <source media="(max-width: 680px) and (prefers-color-scheme: dark)" srcset="docs/showcase/replay-narrow-zh-dark.webp">
    <source media="(max-width: 680px)" srcset="docs/showcase/replay-narrow-zh.webp">
    <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/replay-zh-dark.webp">
    <img alt="断线后提示重试的模拟回放。第 23 秒排队记录消失，第 26 秒连接恢复，第 32 秒才记录到新回合。" src="docs/showcase/replay-zh.webp" width="100%">
  </picture>
  <br>
  <sub>示例回放 &nbsp;·&nbsp; <a href="docs/images/retry-zh.png">完整界面</a> &nbsp;·&nbsp; <a href="turnsignal/examples/retry.json">示例 JSON</a></sub>
</p>

## 这 9 秒发生了什么？

打开[离线演示](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.4.0/Turn-Signal-Demo.html)，点击 **对照关键 9 秒**。A 点固定在排队记录消失的时刻，B 点跟随当前选择。按 <kbd>←</kbd> 回到连接恢复时，再按 <kbd>→</kbd> 看新回合出现后建议有何变化。

`00:23` **排队记录消失。** 没有新的输入或回合，送达情况未知。<br>
`00:26` **连接恢复。** 仍然看不到任务启动的记录。<br>
`00:32` **出现新回合。** 先别重发，回到 Codex 核对触发它的消息。

## 刚才发在哪个会话里？

只记得大致的发送时间？按 <kbd>F</kbd> 查看所有会话最近五分钟的记录。试着点倒数第二格 `04:00–04:29`。两个模拟会话各有一条输入，只有「断线后提示重试」出现了新回合。

<p align="center">
  <picture>
    <source media="(max-width: 680px) and (prefers-color-scheme: dark)" srcset="docs/showcase/overview-narrow-zh-dark.webp">
    <source media="(max-width: 680px)" srcset="docs/showcase/overview-narrow-zh.webp">
    <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/overview-zh-dark.webp">
    <img alt="七个模拟会话的状态和时间线，可逐项查看排队、断线和新回合。" src="docs/showcase/overview-zh.webp" width="100%">
  </picture>
  <br>
  <sub>7 个模拟案例 &nbsp;·&nbsp; 离线演示不读取本机会话 &nbsp;·&nbsp; <a href="docs/guide.zh-CN.md#跨会话查找">查看操作示例</a></sub>
</p>

## 核对自己的会话

完整解压 [Windows x64 便携包](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.4.0/Turn-Signal-0.4.0-windows-x64.zip)，双击 `Start.cmd`。标题默认隐藏，点眼睛图标可在本机查看。

- **正在跟进多个任务**　按 <kbd>O</kbd> 看总览，给重要会话加星。按 <kbd>U</kbd> 打开最近有未读变化的会话。
- **准备发送**　点击「发送前标记」，等确认后再去 Codex 发送，让查看器停在「最新」。
- **要找某个时刻**　按 <kbd>Ctrl</kbd> + <kbd>K</kbd> 搜索时间、会话或操作。按 <kbd>C</kbd> 固定 A 点，选择另一个事件作对照。
- **看不到活动**　点「检查数据源」，分开查看会话列表、回合历史、队列和目标。缺少记录时，请到 Codex 核对。

便携包自带 Python，启动脚本未签名。[核对 SHA-256](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.4.0/SHA256SUMS.txt) · [了解读取范围](docs/guide.zh-CN.md#读懂结果)

<details>
<summary><strong>从源码运行，适用于带 SQLite 的 Python 3.10 及以上版本</strong></summary>

在仓库根目录运行以下命令即可打开模拟案例，无需安装第三方运行库。

```sh
python -m turnsignal demo
```

按 **Ctrl+C** 停止演示，再检查兼容性并打开本机会话。

```sh
python -m turnsignal check --details
python -m turnsignal live
```

[完整使用指南](docs/guide.zh-CN.md) · [命令行回放和日志转换](docs/guide.zh-CN.md#源码运行与命令行)

</details>

## 让别人打开同一段回放

<p align="center">
  <picture>
    <source media="(max-width: 680px) and (prefers-color-scheme: dark)" srcset="docs/showcase/event-narrow-zh-dark.svg">
    <source media="(max-width: 680px)" srcset="docs/showcase/event-narrow-zh.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/showcase/event-zh-dark.svg">
    <img src="docs/showcase/event-zh.svg" width="100%" alt="示例事件 [32, &quot;turn&quot;] 表示回放第 32 秒出现了新回合。">
  </picture>
</p>

**导出回放** 可以保存三种文件。Markdown 摘要会列出当前判断和最终状态。离线 HTML 会记住 A、B 两点。把 [JSON](docs/trace-format.md) 拖进自己信任的演示页就能复查，断网时也能用。

JSON 和 HTML 包含整条回放。导出会排除提示词、标题、路径和原始命令。事件时序仍可能透露工作规律，分享前请检查。

Turn Signal 只读本机记录，无需 API 密钥。它不会代发消息、批准操作或自动重试。仅凭新回合记录，无法确定具体是哪条消息送达了。

[查看故障案例](docs/incidents.md) · [贡献模拟回放](CONTRIBUTING.md) · [安全说明](SECURITY.md)

---

<p align="center"><sub>Turn Signal for Codex &nbsp;·&nbsp; <a href="LICENSE">MIT 许可证</a> &nbsp;·&nbsp; 社区独立项目，与 OpenAI 无隶属关系。</sub></p>
