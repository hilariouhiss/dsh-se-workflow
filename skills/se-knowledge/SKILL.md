---
name: se-knowledge
description: 项目知识库的读写与检索。踩过的坑先 search 再读原文，新坑用 add 落盘。
whenToUse: 遇到报错、返工或流程坑，或准备把经验写进知识库时。
---

# 知识库

位置：`.sdd/knowledge/*.md`，一条一个文件。frontmatter 的 `triggers` 是命中条件：关键词按子串匹配，`path:<glob>` 按路径匹配。

## 检索

1. 先用 `sdd action=knowledge sub=search query="<报错或路径>"`；
2. 只拿摘要与路径；需要细节再读那个文件，不要把整个目录读进上下文；
3. 无命中返回空数组，不是错误。

## 落盘

- 用 `sdd action=knowledge sub=add title="..." triggers=[...] text="..."`；
- 正文三段：症状 / 根因 / 正确做法；
- triggers 至少一条，路径用 `path:` 前缀；
- 来源：偏差账本、review blocker、debug 结论。

## 边界

- 不写与本项目无关的通用知识；
- `search` 不返回正文是设计，不是 bug。
