# Legends 与 Titan（data/named、sim/named、sim/giants、quests/side10~12、achievements、docs/POSTGAME.md）
随改随更新。
## 进度
- [x] data/named 全部（27 条 + 8 位 (Deluxe)）。`seal` 不再写，通行证直接用 `name`。
- [ ] side10 / 11 / 12 → sim/named → sim/giants → achievements → 测试 → docs/POSTGAME.md
## 名单（别处要提就用这些名字）
Sunny：The Manager（沙丁，领着两百条）、Knock Knock（三道锁的炮弹鱼）、Table for Eight（鲸鲨）。Stacks：So Close、Neighborhood Watch、Front of the Line。Ember：Draft 81、Three Bangs and a Nap、Laundry Day（灰鲸）。Rustwater：Put It on My Tab、Roll Call、Plus Nine（十条胳膊的鱿鱼）。Voltage：Left Sock（偷左脚袜子）、After You、One More Time。Neon：Number One Hundred、One String Short、Tiptoe（抹香鲸）。Aurora：Shut the Door、Five More Minutes（401 岁）、Checkers（一黑一白两头虎鲸）。Hush：Copycat、Where Was I?、Show of Hands。Skysea：Is This Seat Taken?、Good for Nothing、All the Way Up。
八位再来一次：名字一律「<Headliner> (Deluxe)」。

## 进度（续）
- [x] `src/data/quests/side10.ts` `side11.ts` `side12.ts`：全部英文重写；`tests/quests.test.ts` 31 项全过，白名单不用加新旗标。
- [x] `src/sim/named/*` 与 `call.ts`：英文化完，`tests/named.test.ts` 9 项全过（断言已改成新要求）。
- [ ] 正在做：`src/sim/giants/*` → `src/data/achievements.ts` → 测试 → `docs/POSTGAME.md`
