# 船与钓手
状态：进行中。**新船、新人、新竿、新弦已切换进 createBoat，旧文件已删**（mesh mat hull parts sails ship ships ships2 decal detail anglergeo angler rod line lure）。

做完：六艘船（fleet1~3.ts）、涂装与贴纸（art.ts）、着色器（skin.ts）、钓手（dude.ts 几何 6 肤 8 发型、rider.ts 动作）、电吉他竿（axe.ts，13 种琴身）、螺旋电缆（cable.ts）、发光弦（strings.ts）、饵与浮漂（bait.ts）、风筝帆（kite.ts）。
看过图：合景 sunny / stacks / neon / hush / voltage 的 hero，真搏鱼一张；尾板单独画了涂装（追尾镜头一直看着的那面），夜里涂装亮色条会发光。
正在做：风筝帆、夜里的大船、全套动作在真渲染里过一遍。
下一步：low / caps=ipad 验收、look.py、最终图 .shots/final/boat/。

接口（src/render/boat/index.ts，旧接口全保留）：
- `createBoat(engine, id, {look?, paint?})`；`boat.setLook({skin 0..5, hair 0..7, tint 0..7})`；`boat.setPaint({hull, trim, a?, b?} | null)`（数字或 '#hex'）。
- `boat.sweet`：正区上下界 Vector2，搏鱼时写 sim 的 sweetLo / sweetHi，弦的五区变色按它分界（默认 0.4 / 0.8）。
- 船灯已走 engine.lights，不再需要 `boat.light = engine.points[0]`（接了也只会被熄掉）。
- 动作全部踩 uBeat.x；姿势名不变：idle 抱竿弹琴、wait 按着耳罩听、sit 坐着喝汽水、steer 按船型分坐舵柄 / 站盘 / 踏浪站姿。
- `setMods({sail:1})` 放出风筝帆（吃 BoatPose.sail）。
- marks 永远在水面高度；水翼与悬浮艇的船身会抬起，取人用 head() / rodTip()。
- 预览：dev/boat.html（人与竿）、dev/ships.html（只看船）。
