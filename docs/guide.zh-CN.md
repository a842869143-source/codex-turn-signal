# Turn Signal 使用指南

[返回首页](../README.zh-CN.md) · [English](guide.md) · [故障案例](incidents.md) · [回放格式](trace-format.md)

**Codex 提示发送失败，刚才的任务会不会已经开始了？**

Turn Signal 帮你在点重试之前核对这件事。它记录队列、输入、回合和工具活动的变化，把可能重复执行的情况标出来。发生故障时，还可以把关键事件导出成别人能逐步查看的回放，无需公开对话原文。工具不会代发消息、批准操作或自动重试。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/retry-zh-dark.png">
  <img src="images/retry-zh.png" alt="断线后提示重试的模拟回放。上方显示判断和核对建议，时间线标出排队、断线、新回合和工具活动。">
</picture>

## 先试一次

下载[单文件离线演示](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.3.0/Turn-Signal-Demo.html)，双击打开。内置 7 个模拟案例，不读取本机 Codex，无需账号、联网或 Python 环境。

在总览里点「断线后提示重试」的标题，在事件列表中依次点击下面三个时刻。也可以使用左右方向键逐步回放。

| 相对时间 | 此时看到了什么 | 为什么值得核对 |
| --- | --- | --- |
| 00:23 | 排队记录消失 | 消息是否被接收仍然不确定，不能据此断定发送失败。 |
| 00:26 | 连接恢复 | 还需要看任务有没有继续运行。 |
| 00:32 | 标记后出现新回合 | 先别重发，回到 Codex 核对是哪条消息启动了新回合。 |

同一段回放的[原始示例 JSON](../turnsignal/examples/retry.json)只有事件类别和相对时间。维护者可以改动一个事件，验证判断是否随之改变，再补成回归测试。[更多示例与设计依据](incidents.md)。

### 查看时间线

- 点击时间线标记或事件行，查看**当时**的判断。紫色区间表示排队，橙色斜纹表示断线。只有同时记录到起点和终点时才会画出区间。
- 用 `+` 和 `-` 放大或缩小当前位置，按 `0` 看全程。带数字的标记包含多条记录，反复点击可逐条查看。也可用 `←` 和 `→` 前后移动。
- 回放按事件逐条进行。点击倍速切换 0.5×、1× 和 2×。没有时间戳时，横轴只显示事件顺序。点击「最新」返回末条记录。
- 按 `M` 开启「关键事件」。列表、播放和方向键会跳过没有改变状态的常规活动。仍可点时间线上的标记逐条查看，导出会保留选中回放的全部事件。
- 按 `/` 搜索总览或侧栏。界面初始跟随系统配色，可以在右上角切换当前页面的浅色和深色外观。「使用说明」里有完整快捷键。

<details>
<summary>另一个例子 · 恢复连接后，任务有新进展吗？</summary>

最后一次工具活动发生在 00:23。随后两次重连，直到 03:29 仍未看到新的进展。界面显示已静默 03:06，这时需要回到 Codex 核对当前回合。

![重连后仍无进展的模拟案例](images/quiet-zh.png)

</details>

### 跨会话查找

开着好几个 Codex 窗口，只记得大概几点发过消息，也可以查。在总览或案例详情里按 `F`，对照各会话的输入和回合开始时间，无需预先标记。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="showcase/finder-zh-dark.webp">
  <img src="showcase/finder-zh.webp" alt="选中 30 秒区间后，两个案例各出现一条输入，其中一个出现新回合。两行时间线共用同一段五分钟。" width="100%">
</picture>

1. 在离线演示里，点倒数第二格 `04:00–04:29`。两个案例各有一条输入，只有「断线后提示重试」在这段时间里出现了新回合。
2. 点「断线后提示重试」的标题，会跳到区间内最后一条记录 `04:27`。为了方便比较，演示把各案例的结束时间对齐到了 `05:00`。同一条输入在原案例中出现在 `00:33`。
3. 按 `Esc` 回到原先的查找结果。点「查看完整 5 分钟」可清除区间选择。再按一次 `Esc` 回到总览。在本机模式下，重新按 `F` 可读取最新的五分钟。

本机模式的区间和事件列表采用本地时钟。查找结果的所有行共用同一时间范围，普通总览则按各行自身时长缩放。打开或导出只保留所选会话的整段五分钟。仅凭时间无法确定具体是哪条消息，请回到 Codex 核实。

## 使用自己的会话

完整解压 [Windows x64 便携包](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.3.0/Turn-Signal-0.3.0-windows-x64.zip)，双击 `Start.cmd`。浏览器会打开本机页面。请保留启动窗口，按 **Ctrl+C** 可以停止服务并清空星标和临时标记。便携包自带 Python，启动脚本未签名。可用 `Get-FileHash` 对照[发行文件的 SHA-256](https://github.com/a842869143-source/codex-turn-signal/releases/download/v0.3.0/SHA256SUMS.txt)。

| 文件 | 用途 |
| --- | --- |
| `Start.cmd` | 查看本机会话。标题默认隐藏，点眼睛图标可在本机显示。 |
| `Demo.html` | 直接浏览七个模拟故障。 |
| `Demo.cmd` | 仅打开示例和回放导入功能，不读本机 Codex。 |
| `Check.cmd` | 查看能读到多少会话、哪些数据缺失，不列出会话标题或 ID。 |

### 同时观察多个会话

有两个及以上会话时，默认打开「会话总览」。只有一个会话时，直接进入详情。按 `O` 可回总览。选「待核查」集中查看可能需要处理的会话，也可用排序按钮把它们排到前面。

星标会把会话置顶，即使已经排出最近 24 个会话，仍可继续观察。星标不会建立发送前标记。连接同一本地服务的标签页共享星标和标记。关闭服务或会话归档后，两者都会清空。

铃铛保留当前标签页最近 40 次观察到的变化。首次读取只建立基准。此后按 `U` 可打开最近一条未读变化所在的会话，该会话的变化会一并标为已读。列表显示查看器发现变化的时间。刷新页面会清空列表，查看器不会发送系统通知。

### 已经发过消息

选对会话，点击「最近 5 分钟」。事件列表用本机时钟显示记录时间，便于和发送时刻对照。查看输入和新回合各出现了几次。一个回合可能包含多条输入。没有记录也不能证明发送失败。查看的是截取时刻的快照，点击「返回本机」可继续观察。

### 准备发送消息

选择会话，点击「发送前标记」。看到确认提示后，在 Codex 里照常发送，保持页面停留在「最新」。工具会区分旧回合结束、新回合开始和原回合新增输入。出现新记录后，仍需回到 Codex 核实是否对应刚才的消息。

### 向维护者说明问题

点击「导出回放」，检查 JSON，再复制问题摘要或保存文件。别人可以把 JSON 拖进本地查看器，也可以打开来自可信来源的离线网页。建议在公开反馈中使用自己检查过的 JSON 或重建的模拟案例。

## 读懂结果

- 本机模式读取桌面端的本地 SQLite 记录。默认列出最近 24 个符合条件的会话，并继续跟踪已关注或已标记的会话。每个回合最多展示最近 48 条活动，省略较早活动时会标注。
- 本机页面停在最新位置时约每 4 秒读一次。后台标签页、暂停、弹窗和历史回放都可能让采样间隔变长。不同数据库写入有先后，短暂变化可能被漏掉。
- 「查找发送记录」与「最近 5 分钟」对每个会话分别取最多 64 条输入和 64 个回合开始记录。历史不全、时间异常或达到截断条件时会给出提示。
- 「暂时静默」表示已连续 120 秒没看到任务进展。工具可能还在运行。回合结束后也可能还有持续目标或排队消息。
- 实时桌面数据库无法完整反映连接和批准请求。已有的单会话 app-server 通知日志中若含明确事件，可识别等待批准、等待用户输入和工作环境重连。工具不会主动连接 app-server。工作环境连通也不能说明模型连接正常。
- 兼容性取决于本机 Codex 的数据结构。缺少必要记录时，界面会提示信息不完整。可以先试 `Check.cmd`，或使用文件回放。[详细说明](trace-format.md#desktop-reader)。

## 源码运行与命令行

准备带 SQLite 的 Python 3.10 或更新版本。在项目根目录运行，程序本身无需第三方库。切换演示与本机模式前，用 **Ctrl+C** 停止上一个服务。

```sh
python -m turnsignal check
python -m turnsignal live
python -m turnsignal demo
```

默认从环境变量 `CODEX_HOME` 或用户目录的 `.codex` 子目录读取。可在 `live` 或 `check` 后加 `--home PATH` 指定可信的本机目录。加 `--no-browser` 可让 `live` 或 `demo` 只打印本机访问地址。

同一份示例在第 4 帧的 `receipt` 为 `unconfirmed`，最终为 `new_turn`。帧序号从 0 开始。

```sh
python -m turnsignal replay turnsignal/examples/retry.json --frame 4
python -m turnsignal replay turnsignal/examples/retry.json
```

如有单个会话的 `codex exec --json` 输出、带时间戳的 rollout 或 app-server 通知 JSONL 文件，可以在本机转换。下面的重定向示例适用于 Bash 或 PowerShell 7.4 及以上版本，请使用新的输出文件名。没有时间戳的事件仅按顺序回放。

```sh
python -m turnsignal convert capture.jsonl > observation.turnsignal.json
python -m turnsignal replay observation.turnsignal.json
python -m turnsignal html observation.turnsignal.json > observation.html
```

## 隐私与范围

本机模式只读查询数据库中的必要信息，不读取登录凭证，不索取 API 密钥，不操作 Codex 界面，不改网络设置，不安装后台服务。文件转换会在本机解析指定原始文件，其中可能包含敏感内容。

回放只保留限定类型的事件、顺序、数据来源类别和相对时间。不导出标题、会话 ID、绝对时间、路径、原始报错、命令或对话内容。活动规律仍可能有辨识度，分享前请检查。只在可信个人电脑上使用，其他本机程序和浏览器扩展也可能接触页面。详见[安全说明](../SECURITY.md)。

[CodexMonitor](https://github.com/Dimillian/CodexMonitor)侧重管理工作区和会话，[Codex Auto Retry](https://github.com/sybxxx/codex-auto-retry)提供自动恢复，[codex-replay](https://github.com/CarloWood/codex-replay)用于浏览会话内容。Turn Signal 专注于重试前的判断，以及事后能共同复核的最少事件记录。

欢迎提交可复现的合成案例。运行 `python -m unittest discover -s tests` 执行测试。[贡献说明](../CONTRIBUTING.md) · [MIT 许可证](../LICENSE)。这是社区独立项目，与 OpenAI 无隶属关系。
