# 暖日日记 · Warm Diary

一个在本地运行的暖色调中英日记应用。日历上点日期就能写日记，写完可以一键让 AI 把它翻译成地道的英文。

所有数据都保存在你自己的电脑上，不经过任何服务器。

## 功能特点

- 暖色调日历界面，上下翻月、一键回到今天
- 点某一天即可查看 / 编辑 / 删除当天的记录
- 一键 AI 中译英，支持任意 OpenAI 兼容接口（DeepSeek、豆包、硅基流动、通义、Kimi 等）
- 纯本地运行，日记以 `YYYY-MM-DD.json` 明文文件保存在本地
- 零第三方依赖，不需要 `npm install`

## 运行要求

- Node.js 18 或更高版本（用到了内置 `fetch`）
- Windows（启动脚本为 Windows 批处理 / VBS；其他系统可直接 `node server.js`）

## 快速开始

```bash
git clone git@github.com:rational-zjh/warm-diary.git
cd warm-diary
node server.js
```

然后浏览器打开 <http://localhost:3000>。

Windows 下也可以一键启动：

| 文件 | 作用 |
| --- | --- |
| `run_hidden.vbs` | 无黑窗启动：先关掉旧进程 → 启动服务 → 自动打开浏览器 |
| `stop.bat` | 停止正在运行的服务（释放 3000 端口） |
| `kill_silent.bat` | 静默结束占用 3000 端口的进程（由 `run_hidden.vbs` 调用） |

> `run_hidden.vbs` 会自动识别自己所在的目录，克隆到任何路径都能直接双击运行（不再依赖写死的绝对路径）。启动时优先使用同目录下的 `runtime/node.exe`（如果存在），否则使用系统 PATH 中的 `node`，因此需要 Node.js 18+。

## 配置 AI 翻译

点击页面右上角的齿轮按钮 ⚙️ 打开「AI 翻译设置」，填写：

| 字段 | 说明 |
| --- | --- |
| 服务商 | `openai` / `deepseek` / `doubao` / `自定义`，决定默认接口地址与模型 |
| API Key | 必填，留空保存时不会覆盖已保存的 Key |
| 接口地址 | 留空则用服务商默认地址；自定义时必须填写 |
| 模型 | 留空则用服务商默认模型；自定义时必须填写 |

常见服务商的默认值：

| 服务商 | 接口地址 | 默认模型 |
| --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| DeepSeek | `https://api.deepseek.com` | `deepseek-chat` |
| 豆包（火山方舟） | `https://ark.cn-beijing.volces.com/api/v3` | 需填自己的推理接入点 ID |
| 自定义 | 任意 OpenAI 兼容地址，如 `https://api.siliconflow.cn/v1` | 按服务商文档填写 |

配置保存在 `data/config.json`，只存在本地，不会提交到仓库。

## 目录结构

```
server.js          后端服务：静态文件 + REST API + AI 翻译（仅用 Node 内置模块）
public/            前端页面（index.html / style.css / app.js）
data/entries/      日记数据，每天一个 JSON 文件（已被 .gitignore 排除）
data/config.json   AI 配置，含 API Key（已被 .gitignore 排除）
docs/              接口文档、开发日志
assets/            图标
```

## 接口

完整说明见 [docs/接口文档.md](docs/接口文档.md)。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/entries?month=YYYY-MM` | 查询某月有记录的日期 |
| `GET` | `/api/entry?date=YYYY-MM-DD` | 读取某天的记录 |
| `POST` | `/api/entry` | 保存某天的记录 |
| `DELETE` | `/api/entry?date=YYYY-MM-DD` | 删除某天的记录 |
| `POST` | `/api/translate` | 调用 AI 做中译英 |
| `GET` / `POST` | `/api/config` | 读取 / 保存 AI 配置（读取不返回 Key 明文） |

## 关于数据与隐私

`data/` 目录整体被 `.gitignore` 排除，日记内容和 API Key 都不会进入版本库。如果你 fork 或克隆本项目，第一次运行需要自己重新填写一次 API Key。

## 开发记录

每次改动的原因和决策记录在 [docs/开发日志.md](docs/开发日志.md)。

## License

MIT
