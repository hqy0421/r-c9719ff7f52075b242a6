# EmbedContract

展签契约台通过两个本机自有 iframe 练习开席、接收展签交付和封样。展陈台负责布展，讲解席负责导览。宿主识别浏览器记录的来源和窗口、核对当前席次，按白名单校验预定动作。生效交付会切实改变预览并留下回执。

## Windows 本机运行

准备 Node.js 22+、npm 和本机 Chromium。依赖版本见 `package-lock.json`。在本目录执行：

```powershell
npm ci --cache .local/npm
npm run build
npm test
npm start
```

打开 `http://127.0.0.1:4173/`。如需开发时直接跑源模块，执行 `npm start -- --source`。可用 `EMBED_PORT` 指定端口。浏览器测试自动寻找 Windows 的 Chrome 或 Edge，其他安装位置可用 `CHROMIUM_PATH` 指定浏览器可执行文件。浏览器测试先使用构建后的 `dist/`，在临时本机端口开服，结束后关闭 Chrome 和服务。设置 `EMBED_EVIDENCE` 为文件路径可写下实际消息时序和资源记录。

## 现场样本

1. 进入展陈台，在「排练」启动「山脊布展」。排练让子页依次切到山脊、点风向笔记、展开全文、设琥珀光色。确认回执和预览都匹配后才能走到下一步。
2. 打开「封样与采用」，留存当前样张并采用为参考样。换标或改光色后，在参考样面板比对变化。在样张架选旧样可点「恢复这份样张」，把同合同本席已封样张整份写回在席画面；整份成功才在「沿革」的「恢复来源」记一次并指向来源样张。恢复不发交付、不入回执账，旧席次实证不会带入当前席次，换新席次后不能只靠恢复直接采用参考样；席位或合同不符、本席未接通时恢复不会改动任何字段。「沿革」还能查看某项变化直接来自交付还是另一个动作的联动。
3. 暂停展陈台，在子页发送一个正常动作，查看未接通回执；继续后可按原编号重送。已结算的原交付重送只产生重复回执。
4. 切到讲解席，试选琥珀光色以核对其能力表。该席可以切展区和点选可见展签。想复验一组手工选的正常动作，可以在「编单」推演、实际发件，再将单存进本机书库。

样张和书库按本机浏览器来源保留。相同端口刷新可以继续查看。本机服务器和浏览器验证都使用回环接口，页面资源无外部运行依赖。

## 实际入口

- 宿主页 `index.html` 与 `desk/main.js`，子页 `child.html` 与 `desk/child-page.js`
- 席位调度 `desk/workbench.js`，消息接收 `delivery/intake.js`
- 状态与画面 `preview/surface.js`，回执账页 `delivery/ledger.js`
- 排练消费 `rehearsal/runner.js`，封样与采用 `review/evidence.js`，样张架 `review/shelf.js`，恢复来源账 `review/restores.js`
- 构建 `tools/build.js`，Node 测试 `test/model.test.js`，Chrome 验证 `test/browser.js`
