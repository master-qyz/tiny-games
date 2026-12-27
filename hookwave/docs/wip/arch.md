# 建筑港口与人物（parts/{harbor,home,kit,landmark,npc,fx,arch,atlas}）
状态：开工。前任只留下 arch.ts（建筑材质，32 种程序面）与 atlas.ts（矢量招牌图集），还没接进场景，其余都是旧中式造型。
## 打算
新文件里重做，好了再切：kit-*（楼房与器物的画法）→ harbor/home（九站版式、Backbeat 十座建筑）→ landmark-*（19 种地标）→ npc（人与猫）。对外接口 buildHarbor / buildLandmark / createNpc 不变。
