# 让 Gemini 一起干活

用的是用户自己的谷歌会员额度，走谷歌的命令行工具 agy（Antigravity CLI），不用密钥，不另外花钱。GPT 那份在 `../logo-kit/gen.sh`，要先 `codex login --device-auth`。

## 装

这个环境的启动脚本会自动装好，并在 `~/.claude/skills/gemini/` 放一份同样的说明。只对之后新开的机器有效；老会话要自己装：

```bash
curl -fsSL https://antigravity.google/cli/install.sh | bash
```

要放行两个地址：`antigravity.google`，和安装脚本里写的版本信息地址（`…run.app`）。这个环境已经放行了。

## 登录（每台机器一次）

登录只存在当前机器上，机器回收就没了。**不要把登录文件存进仓库或环境变量。**

```bash
export PATH=$HOME/.local/bin:$PATH GEMINI_FORCE_FILE_STORAGE=true
agy login --status     # 登没登
tmux new-session -d -s agy -x 2000 -y 50 "GEMINI_FORCE_FILE_STORAGE=true agy login --no-browser; sleep 9999"
tmux capture-pane -p -J -t agy     # 里面的链接发给用户
tmux send-keys -t agy -l '用户发回来的那串一次性的码'; tmux send-keys -t agy Enter
```

不设 `GEMINI_FORCE_FILE_STORAGE=true`，没有桌面的机器上会存不住登录。输出里有用户的邮箱，别写进任何文件。

## 出图

```bash
draw.sh 名字 说明.txt 参考图1.jpg 参考图2.jpg     # 存成当前目录的 名字.jpg
```

- 一到两分钟一张，可以几张一起跑。横图出来是 1248×832，再大要另外放大。
- 说明用英文写。参考图在说明里叫 ref1、ref2，要说清楚每张图只学它的哪一样。
- 它很听参考图的话：姿势、衣服会照搬。想换掉哪样，要点名说“ref1 的衣服不要”。
- 描边很难一次去干净，要写明 NO contour lines。
- 图其实存在 `~/.gemini/antigravity-cli/brain/*/`，脚本会自己拷出来。

## 写稿、提意见

```bash
write.sh 要求.txt 结果.md     # 默认 gemini-4-neon-xhigh，想得久、写得细
```

几分钟到十几分钟，写完才一次吐出来，中间是空文件，别以为坏了。放后台跑。别的型号用 `agy models` 看。

它写的东西先自己看过、改过，再给用户。

## 额度

`agy usage` 看剩多少，五小时和一星期各算一次。四张图加几次试跑，用掉约 1%。
