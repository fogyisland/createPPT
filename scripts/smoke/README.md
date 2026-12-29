# Electron 冒烟脚本

这些脚本直接使用项目依赖里的 Electron 运行，不启动完整应用，也不访问外网。

```bash
# 界面与品牌检查（主页、Star 提示、模板 / 语言选择器、关于页）
npx electron scripts/smoke/ui-smoke.cjs

# 本地配图引擎：渲染全部母题到 PNG 供目检（默认输出 D:/Temp/opencode/visual-smoke）
npx electron scripts/smoke/visual-smoke.cjs

# 导出 PDF / PNG 的真实渲染检查（输出到 SMOKE_OUT 目录，默认 D:/Temp/opencode/export-smoke）
npx electron scripts/smoke/export-smoke.cjs
```

- `ui-smoke.cjs` 与 `export-smoke.cjs` 失败时以非零退出码结束并打印 `SMOKE_FAILED`。
- 脚本内的 IPC 全部使用 mock / 真实本地渲染模块，不会读取或写入你的 API Key。
