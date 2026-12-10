# 微信模板改造前基线

执行日期：2026-10-29。分支 main，未暂存、提交、推送或切换分支。
Node 22.20.0，pnpm 10.15.0；Nest 11、Prisma 6.19.2，迁移阶段保持框架版本。

| 命令 | 实际结果 |
| --- | --- |
| pnpm --filter server test --runInBand | 17 suites 通过、12 失败；132 tests 通过。失败主要因 Prisma Client 未生成；Jest 存在未关闭句柄，测试结束后手动中止本次进程。 |
| pnpm --filter server build | 退出 1；307 个错误，主要因 Prisma Client 缺少生成模型。 |
| pnpm --filter web test:run | 退出 0；6 files、33 tests 通过。 |
| pnpm --filter web type-check | 退出 1；根 TypeScript 5.7.3 与 @vue/tsconfig 的 libReplacement 选项不兼容；另有 NoticeIcon、router/guard.spec、utils/request.spec、menu、role、sys-action-log 的现存类型错误。 |
| pnpm --filter web build | 退出 1；Vite 打包完成，类型检查失败同上。 |

后端首次 `db:g` 在下载 Prisma 引擎时受限网络失败，已通过工具申请重试。
没有读取或输出环境密钥，没有对数据库执行迁移、重置或 seed。

现有 PC 测试覆盖认证、权限、数据权限、响应/异常、缓存、上传、任务等模块。
实际权限装饰器为 `@Permission`，保留此接口；AGENTS 文档中的 `@RequirePermissions` 将随目录说明一起校正。
后续结果记录于 wx-template-results.md；缺少环境导致未运行的项目不算通过。
