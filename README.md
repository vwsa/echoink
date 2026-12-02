# EchoInk（回译工坊）

面向进阶英语学习者的本地优先全栈学习工作台：**经典英文回译（Back-Translation）+ IELTS 四维诊断 + 译后 AI 追问探索与知识点收编 + 三层极简卡片提炼 + 反推论艾宾浩斯复习 + 多维标签复发统计**。

## 快速启动

```bash
# 生产模式（单进程同时提供 API 与前端页面）
npm run build
npm start
# 打开 http://127.0.0.1:3001

# 开发模式（Vite 热更新 + 本地 SQLite API）
npm run dev
# 打开 http://localhost:5173
```

## AI 模型配置

点击页面右上角 **齿轮图标** 打开设置：
- **OpenAI 兼容协议**：支持 OpenAI、DeepSeek、OpenRouter、本地 Ollama 等，自由配置 `Base URL / Model / API Key`。
- **Google Gemini**：原生支持 `gemini-2.5-flash` / `gemini-2.5-pro`。
- 未填写 API Key 时自动以 **DEMO 演示模式** 运行，方便随时体验全部交互；填入 Key 并点击「测试连接」通过后即切换为实时 AI 模式。

## 数据存储与备份

- 所有选段、译文草稿、对话记录、错题/延伸条目与复习日志均通过 Node 内置 SQLite 持久化在本地 `data/echoink.db`。
- 设置页内置 **导出 JSON 备份 / 导入 JSON 恢复** 功能。
