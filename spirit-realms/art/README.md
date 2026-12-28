# 人物模型的源文件

## 现用：模块化人物（`avatar/`）

玩家的体型、脸、发型、上衣、下装、鞋、披肩、手部、腰饰各是一件，任意搭配；14 位 NPC 是整身一件，夺宝者用玩家部件加两件配饰。

- `avatar/SPEC.md`：骨架、姿势、分层厚度、权重、面数等约定。新做一件衣服先读它，否则混搭会穿模。
- `avatar/modules.tar.xz`：全部模块的网格与权重（`<id>.npz` + `<id>.json`）、贴花图集和公共函数。

改完模块后重新打包（需要 `pip install numpy pillow scipy`，以及 `npm install` 过的本项目）。在 `spirit-realms` 目录下：

    mkdir -p /tmp/avatar && tar xJf art/avatar/modules.tar.xz -C /tmp/avatar
    python3 scripts/avatar.py /tmp/avatar/*/out --base /tmp/avatar/base

它会重写 `src/client/assets/avatar/` 和 `src/client/render/models/human/avatar-index.ts`，不要手改这两处。`npm run dev` 后打开 `dev/gear.html?v=avatar` 可看单件、整套、混搭、动作和 NPC。

上场比例另有一层校准：网格按统一骨架导出，`src/client/render/models/human/rig.ts` 的 `FIG` 按设计图给少女、少年各一套头颈肩尺寸。要复查就开 `dev/avatar-fit.html`，它用正交镜头拍出设计图同款站姿，叠到设计图上比轮廓。

## 旧版：头部模型（`heads/`）

`src/client/assets/bust/*.bin` 由这里的脚本生成，改脸型、发型请改源文件再重新导出，不要手改 .bin。

- `heads/chars/<id>.json`：照设定图正面、侧面标出的轮廓、五官、发束和配色（单位：1 = 一个头高）。
- `heads/styles/<id>.json`：发型的额外参数。
- `heads/build_head.py`：用 Blender 的 Python 包（`pip install bpy pillow scipy`）建模、上色、导出。
- `scripts/bust.py`：把导出的 `head.glb` 和贴图压成游戏用的 .bin。

在 `spirit-realms` 目录下：

    python art/heads/build_head.py b-girl
    python art/heads/build_head.py a-girl
    python3 -I scripts/bust.py art/heads/out b-girl a-girl

`b-girl`、`a-girl` 是已接进游戏的两套（网址加 `?bust=b-girl` 或 `?bust=a-girl` 预览，默认不启用）；`a-boy`、`b-boy` 只有标注，还没做完。
