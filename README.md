# 回声 · Codex Echo

**在 Mac 上搜回以前的回答，把散落在不同对话里的资料带到下一次讨论。**

## 下载与安装

**[下载回声 v1.0（DMG，约 3 MB）](https://github.com/wuyi0126/codex-echo/releases/download/v1.0/Codex-Echo-1.0-macOS-arm64.dmg)** · [发布说明与 SHA-256 校验](https://github.com/wuyi0126/codex-echo/releases/tag/v1.0)

仅支持 Apple Silicon Mac，需 macOS 14 或更高版本。无需自行编译。

1. 双击下载的 `.dmg` 文件，将「回声」拖到右侧的「应用程序」文件夹。
2. 复制完成后，弹出「Codex Echo」磁盘映像，再从「应用程序」打开「回声」。
3. 按 **⌥ ⌘ J** 随时唤起搜索。

> **首次打开时**，macOS 可能会阻止启动。本版采用临时签名，未使用 Developer ID 签名，也未经 Apple 公证。请先核对文件来源和校验值，再参考 [Apple 官方说明](https://support.apple.com/zh-cn/102445)。若系统提示应用已损坏或会危害电脑，请停止安装。

![回声的山谷插画](Source/Web/valley.jpg)

回声是一个中文 macOS 菜单栏应用。它把本机 Codex 问答和工作目录中的文件放进同一个搜索框。输入一个关键词就能定位到具体轮次，查看当时的提问、回答和相关文件。

## 从一条问题开始

假如你记得讨论过 Markdown 表格对齐，却忘了对话叫什么，可以这样找回它。

1. 按 **⌥ ⌘ J**，输入 `Markdown 表格`。用方向键查看结果，按 Return 进入专注阅读。
2. 在找到的回答和文件旁点击「加入接力单」。同一张接力单可以收集不同项目的资料。
3. 按 **⌘ J**，写下下一步目标。检查可编辑的摘录、原对话链接和文件路径，复制或导出为 Markdown。

还可以用星标保留常看的回答，把关键词保存为专题，或者在「温故一问」里复习过去问过的问题。

## 编译运行

适用于 Apple Silicon Mac，系统需为 macOS 14 或更高版本。编译需要可用的 Xcode Command Line Tools 和匹配的 macOS SDK。仓库包含运行所需的前端资源和压缩库。

在项目根目录执行以下命令。

```sh
bash Source/build.sh
open outputs/回声.app
```

脚本在本机编译应用并进行临时签名。关闭窗口后，回声仍可从菜单栏唤起。按 **⌘ Q** 退出。

| 快捷键 | 操作 |
| --- | --- |
| ⌥ ⌘ J | 从其他应用唤起回声，再按一次隐藏 |
| ⌘ K | 搜索全部内容 |
| ↑ / ↓ | 选择上一条或下一条结果 |
| Return / Esc | 进入专注阅读或返回 |
| ⌘ G / ⇧ ⌘ G | 跳转到下一处或上一处匹配 |
| ⌘ J | 打开接力单 |
| ⌘ 1 | 返回工作台 |
| ⌘ R | 刷新索引 |
| ⌘ , | 打开设置，管理快捷键和批量任务 |

## 数据范围与隐私

- **对话**来自本机 `~/.codex/sessions` 中的 JSONL 和 Zstandard 压缩记录。标题来自 `~/.codex/session_index.jsonl`。仅收录已有最终回答的问答轮次，跳过工具输出、系统消息和子代理。归档、云端和远程机器上的记录不在扫描范围内。
- **文件**来自 `~/Documents/Codex/日期/任务/outputs`。索引使用名称、路径、大小与时间，不读取文件正文。文件和对话可通过工作目录关联。支持常用文档至第三层、数据与媒体至第二层，以及第一层目录。
- **本机存储**包括星标与接力单条目标识、复习进度、专题和设置。搜索索引仅驻留内存。应用不上传索引和原始内容。点击「回原对话」需要已注册 `codex://` 的桌面客户端。
- **分享前请核对**接力单中的原文、链接和本机路径。接力单保存文件引用，不打包文件。部分常见密钥格式会被遮盖，仍可能有敏感内容。修改选择或目标会重新生成正文，退出后不会保留手动编辑的内容。

长文本以节选显示。每轮提问最多取 20,000 字节，回答最多取 60,000 字节。文件扫描上限为 60,000 个目录项和 8,000 条索引记录。可在「本机索引」中检查读取状态。

## 测试

两组测试使用临时样本和虚构的笔记数据，不依赖个人会话记录。界面测试需在可运行 WebKit 的 macOS 桌面环境执行。

```sh
bash Source/compile.sh Source/Tests/Scanner.swift "$PWD/Source/Vendor" .build/scanner
.build/scanner
bash Source/build.sh verify
.build/Verify.app/Contents/MacOS/Echo
```

## 项目结构

- `Source/App.swift` 管理窗口、菜单栏、快捷键和原生交互。
- `Source/Library.swift` 和 `Source/Scan.c` 负责读取、筛选和增量更新。
- `Source/Web/` 提供搜索、阅读、复习和接力单界面。
- `Source/Artwork.cjs` 是插画生成脚本。仓库已包含生成的插画与图标，常规构建无需 Node.js。
- `Source/Vendor/` 包含 Zstandard 动态库及 Marked、KaTeX、Zstandard 的许可声明。
