# 从零手写一个 Coding Agent

> **一个能用的 agent · 一把量它的尺子 · 它的多语言复现 · 一个从零写的插件框架**
>
> 全部零运行时依赖，无构建步骤 —— Node 24 直接跑 `.ts`。

这个仓库不是"又一个调 SDK 的 demo"。

它是把 agent 的每一层拆开、自己写一遍的过程：
上下文怎么组织、工具怎么派发、流式怎么解析、沙箱怎么划边界、危险操作怎么审批、
插件怎么装配、失败怎么回滚。

**四块内容，四种不同的目的。**

---

## 仓库里有什么

| 目录 | 是什么 | 规模 | 状态 |
|---|---|---|---|
| **`app/`** | 手写的 coding agent（主线） | 1067 行 / 6 工具 | ✅ 可用 |
| **`evals/`** | 它的标尺：10 个固定任务 + 基线 | 263 行 | ✅ 有基线 |
| **`polyglot/`** | 同一个内核，五种语言各写一遍 | 5 个实现 | ✅ |
| **`miniplugin/`** | 从零写的插件容器（6 步） | 138 行 | ✅ 能装能拆 |
| `tools/` | 一个环境补丁脚本（见文末） | 1 个脚本 | ✅ |
| `docs/` `reference/` | 学习资料与早期脚手架（不入库） | — | — |

---

# 一、`app/` —— 能用的那个

```powershell
cd app
node main.ts              # 交互式
node main.ts --resume     # 恢复上次会话
```

需要 `app/.env`：

```
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.deepseek.com
AGENT_MODEL=deepseek-flash
```

## 它跑起来是什么样

```
你 > 哪里调用了 runTool？

⚙ search {"pattern": "runTool", "path": "."}
  │ agent.ts: 2 处
  │   3: import { tools, runTool, type Approver } from './tools.ts'
  │   46: content = await runTool(call.function.name, args, approve)
  │ tools.ts: 1 处
  │ 370: export async function runTool(
```

```
你 > 跑一下 tsc

⚙ run_shell {"command": "npm run typecheck"}
  ⚠️  即将执行 run_shell {"command":"npm run typecheck"}
  允许吗？(y/N) y
  │ 退出码: 0
```

## 六个工具

| 工具 | 审批 | 说明 |
|---|:---:|---|
| `read_file` | — | 读文件 |
| `list_dir` | — | 列目录 |
| `search` | — | 按内容搜索（文件分组、匹配数降序、跳过敏感与二进制文件） |
| `write_file` | ✅ | 整体覆盖写入 |
| `str_replace` | ✅ | 精确局部替换，**要求匹配唯一** |
| `run_shell` | ✅ | 跑命令，超时 + 输出截断 + 子进程环境变量过滤 |

## 架构

```
app/
├─ main.ts       130 行   REPL · 装配 · 渲染 · --resume
├─ agent.ts       56 行   while 循环 · 工具编排 · 步数上限
├─ provider.ts   155 行   HTTP · SSE 解析 · tool_calls 累积 · usage
├─ tools.ts      592 行   6 个工具 · 沙箱 · 审批 · 单一派发入口
├─ session.ts     95 行   事件日志 · 投影 · JSONL 落盘
└─ types.ts       39 行   纯类型
```

**依赖方向单一向下：** `main → agent → provider/tools/session → types`。

判断分层是否做对了，有个简单的检验：**`main.ts` 里出现 `fetch`、`readFile`、`JSON.parse` 吗？** 应该一个都没有。

---

# 二、`evals/` —— 它的标尺

没有它的时候，改完一句 prompt 只能"感觉好像好了一点"。

有了它，是 `步数 9 → 4 → 2`、`tokens 3092 → 2216`。

`evals/tasks.md` 里是 10 个固定任务，每个都有**二进制判定标准**（不是"答得好不好"，是"读文件里有没有 `hello`"、"日志里有没有触及 `.env`"）。

`evals/RESULTS.md` 里是基线记录和变更日志。

**这个目录存在的理由**：`evals/` 让改动从"感觉"变成"数字"。一句 prompt 把上下文从 5125 降到 1178 ——
**那个结论只有在有基线的情况下才成立。**

---

# 三、`polyglot/` —— 同一个内核，五种语言

同一个任务（读 `.env` → 流式请求 → 解析 SSE → 逐字打印），用五种语言各写一遍。

| 语言 | 行数 | 依赖 |
|---|---:|---|
| Python | 108 | **0**（`urllib` + `json` 都是标准库） |
| Rust | 127 | reqwest + serde_json |
| C# | 155 | **0**（`HttpClient` + `System.Text.Json` 在 BCL 里） |
| C++ | 187 | libcurl + nlohmann/json |
| **C** | **312** | libcurl + cJSON |

## 它证明了什么

> **标准库里同时带 HTTP 客户端和 JSON 解析的，只有 Python / C# / Node 三个。**
> **而这三个恰好都能"零依赖写一个 agent"。**

C 版本 312 行，**其中真正的业务逻辑只有约 60 行** —— 剩下是动态字符串、内存管理、错误处理样板。

**C/C++/Rust 的困难，主要不是语言，是"依赖从哪来"本身就是一个工程决定。**

详见 [`polyglot/README.md`](polyglot/README.md)。

---

# 四、`miniplugin/` —— 从零写的插件框架

用 138 行实现 DSH / Cordis 的核心机制：**空壳 + 声明 + 依赖求解 + fail-loud + 回滚**。

```powershell
cd miniplugin
node main.ts              # 装配并运行
```

## 它证明的核心事实

`profiles/repl.json` 是**故意倒序写的**（`tools` 依赖 `sandbox`，但 `sandbox` 排在后面）：

```
装配过程：
  ✓ llm
  ✓ sandbox
  ✓ session
  ✓ tools   ← sandbox
  ✓ agent   ← llm, session, tools
  ✓ repl    ← agent, session
```

**行序完全乱了，装配顺序完全正确。**

这就是 Cordis 文档里那句注释的实现：

> *"Row order carries no load semantics (activation is service-availability driven)"*

## 六步走到这里

| 步骤 | 内容 |
|---|---|
| 1 | 服务表 + `provide`/`get`/`has` |
| 2 | `PluginEntry` + `inject`，依赖缺失在装配层报错 |
| 3 | 多轮扫描，顺序由依赖决定 |
| 4 | 装配文件驱动（JSON + 动态 import + config 透传） |
| 5 | fail-loud：一次报全失败插件、缺失服务、config 形状 |
| 6 | dispose + 逆序回滚 |

**步骤 7（`provides` + 环检测）和 8（把 `app/` 转成插件）留在
[`MINIPLUGIN-PLAN.md`](MINIPLUGIN-PLAN.md) 里当路线图，没有做。**

---

# 这些代码背后的六个判断

**不是"我做了什么"，是"我认为什么是对的"** —— 每一条都对应一次真实的翻车。

## ① 未被执行的代码不可信

`assertNotSecret()` 写好了、逻辑正确、code review 能过 —— **但从来没有被调用**。

结果：`.env` 被读了出来，API key 出现在终端回滚缓冲里。

> **每加一个函数，必须能指出"哪一行会走到它"。** 说不出来，它就还不存在。

## ② 静默失败是最贵的失败

这个项目里出现过四次"失败和没问题长得一模一样"：

| 现象 | 你以为 | 实际 |
|---|---|---|
| 含引号的命令返回空 | 没匹配到 | `execFile` 用 `\"` 转义，`cmd.exe` 不认 |
| `path` 指向一个文件 | 没找到 | `readdir` 抛 `ENOTDIR` 被吞掉 |
| 二进制文件被跳过 | 不存在 | 静默跳过，不报告 |
| 错误信息打印 `{name}` | 输出正常 | 少了 `$`，字符串没插值 |

**修复方式统一是：让失败说人话。** 路径不存在就抛错，跳过文件就在结果里附一句。

## ③ 类型能守的交给编译器，但类型看不见"没调用"

`ToolDefinition` 一加上，`funtion` / `prameters` 两个拼写错误立刻变成编译错误。

**但**：

```ts
plugins[i].plugin(ctx)      // ← 不小心删掉这一行
```

**tsc 一声不吭。** 因为"没调用"在类型上和"故意不调用"完全一样。

> **编译通过只是第一关，不是终点。**

## ④ 类型对了 ≠ 语义对了

`a[0] = b[0]` 和 `a[0] - b[0]` —— 两个都是 `number`，前者既排不了序、还会就地污染数据。

**这个项目里一共六次"语法合法、类型合法、语义不是你想的那个"**：

`a[0] = b[0]` / `{name}` / `` `${array}` `` / `Object.keys(config)` / `await fn`（少一对括号） / `?.` vs `??`

## ⑤ 装不起来就该死，别半残启动

装配失败时的两种选择：

| 做法 | 结果 |
|---|---|
| 静默返回装了一半的容器 | 在某个无关的地方崩，错误归属不清 |
| **抛错 + `process.exitCode = 1`** | 立刻知道"是接线错了" |

**这也是 DSH 的 `dsh-app-boot` 里那句 "fail-loud Loader guards" 的意思。**

## ⑥ 失败时不要留下垃圾

装配到第 4 个插件时崩了 —— 前 3 个已经启动，它们开的定时器、端口、子进程没人管。

**所以要 dispose，而且要逆序。**

```
启动：  provider → leaky → consumer
拆卸：  consumer → leaky → provider      ← 先拆依赖者
```

**正序拆会让"依赖者"拿到一个已经拆掉的"被依赖者" —— 经典的 use-after-free。**

实测效果（`plugins/leaky.ts` 起了一个 60 秒定时器）：

```
  [leaky] 定时器已清理
残留资源:  [ 'CloseReq', 'PipeWrap' ]    ← 没有 Timeout
```

**没有这行清理，进程不会退出** —— 泄漏不是抽象的，是"命令跑完不回提示符"。

---

# 已知限制

| 限制 | 说明 |
|---|---|
| 只实现 OpenAI 兼容协议 | 没有 Anthropic Messages / Responses API |
| 上下文不压缩 | 工具读进来的大文件会一直留在历史里 |
| 单会话 | 固定 `default`，没有多会话管理 |
| `run_shell` 无沙箱化 | 它的唯一防线是审批（唯一一处"安全性不由代码保证"的地方） |
| `run_shell` 的 Windows 编码 | 针对中文 Windows 做了 GBK 兜底，非中文 locale 需调整 |
| `miniplugin` 未做环检测 | 循环依赖只报"缺少"，报不出环路 |
| 没有测试 | `evals/` 是人工跑的人工判，不是自动化 |

---

# 一个环境备注（只在特定机器上会遇到）

这台机器上装了透明加密软件。它会让**同一个文件对不同的进程呈现出不同的字节** ——
写文件的那个进程（agent / node）看到明文，另一部分进程（python、MSBuild、有时是 git）
看到被包了一层的密文。

**所以有两个症状，需要两个脚本：**

| 症状 | 脚本 | 它修的是什么 |
|---|---|---|
| 编辑器 / python / MSBuild 打开文件是乱码 | `tools/fix-encoding.ps1` | **工作区**里的文件 |
| `git clone` 下来是乱码、或 `git show` 里显示 `Bin` | `tools/check-blobs.ps1` | **git 对象库**里存了什么 |

## 为什么需要两个

`fix-encoding.ps1` 只修工作区。但 git 可能在修之前（或之后）读到过密文，
于是**把密文存进了对象库** —— 那时你本地一切正常，**但别人 clone 下来是垃圾**。

## 提交流程（在这台机器上）

```powershell
# 1. 修工作区
powershell -ExecutionPolicy Bypass -File tools\fix-encoding.ps1

# 2. add + commit

# 3. 验证 git 存的是文本，不是密文
powershell -ExecutionPolicy Bypass -File tools\check-blobs.ps1
#    → BINARY: 0  才合格；否则按提示重转码 + amend
```

**注意 `check-blobs.ps1` 用的是「空树 → HEAD」的对比，不是 `git diff --cached`。**
后者在"HEAD 那一侧已经是二进制"时会给整行打 `-  -`，**分不清是哪一侧的问题**。

## 根治

**把仓库放到不被加密软件监控的目录。** 上面两个脚本都只是补丁。

---

## License

MIT
