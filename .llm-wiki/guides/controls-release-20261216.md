---
title: Authentik 控件双端发布
updated: 2026-12-16
---

# 共享控件与两端验证

Lit 与 PatternFly 共享中性控制色、IBM Plex Sans SC、透明次要按钮和黑底主操作。单选保留原字段、选值、校验和 change 事件，使用同一 ShadowRoot 的自定义列表。多选列表保留原行为。构建时确保 dist、web/authentik 与 placeholder.html 对镜像内应用账户可读，核验实际 HTTP 字节。

[实现入口](../../web/src/elements/forms/menuSelect.ts) · [项目权威](../../agent.md)

发布源码 `bbcb938f6729b7044ecfe480c53b214407eb5a1f`。Console 发布 `console-20261216-controls-a`。镜像摘要 `sha256:e286679a3062969a16f61aaab22175a9d5d833f35dbb213652fee667d64e858e`。回滚入口 `kreeper-20001ec06`。

版本 2026.11.0-rc1，构建 kreeper-bbcb938f6。48 个测试文件共 381 项通过。隔离环境以非 root 账户核验 3,516 个文件和四项 HTTP 入口。线上 server 和 worker 共用同一镜像，3,518 个文件通过，待迁移为零，身份计数及 OIDC 签名密钥未变。

公网 Chromium 在 1280px 和 390px 模拟触屏检查八个入口，共 16 个样本。抽查的纯文本与实心操作分别为 400 和 500，按钮高 32px 和 44px，无横向溢出。未做生产登录写入、iOS 真机或完整恢复启动演练。
