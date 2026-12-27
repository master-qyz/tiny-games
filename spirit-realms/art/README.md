# 人物头部模型的源文件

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
