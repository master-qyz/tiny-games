# 简单版模型

先顶着用的，用 Blender 脚本建的。玩着没问题了，再用 Tripo 做正式的，照着这儿的尺寸、朝向、转轴名字换上去就行。

## 规格

- `.glb`，单位米，Y 朝上，**脸和船头朝 -Z**，跟游戏代码里的人和船一样。
- 人的脚底在 y=0；船、筏子、礁石的水线在 y=0；鱼身当中在 y=0。
- 没有贴图，没有骨骼，颜色写在顶点上（`COLOR_0`）。同一个转轴下的零件已经合成一块，一个人六到九块，不拖平板。零件挂在名字带 `_m` 的节点上，要转就转它上头那个转轴；不会动的都在 `Still` 下头。要动的部位是空节点，照英文名字去转。左右按模型自己的左右算。
- 一个文件里装了好几样的（架子上四样、三个学生、两个摊子、六块礁石），每样一个总节点，拆开用。
- **进游戏先藏起来的：** `EyesOpen`（睁开的眼睛）、`Coals`（烧红的炭）、`FishL` `FishR`（捞上来的鱼）、`FillN`（罐子里一层层的贝币）、`CoinN`（价牌上的贝壳）、`Trays`（罗莎手上三盘菜）、`HairOld`（老爸现在的白头发白胡子，换上它就把 `HairYoung` 藏了）。用到再露。老爸坐下：`LegL` `LegR` 绕 X 转 90 度，`ShinL` `ShinR` 转 -90 度；光脚就把那边的 `Boot` 藏了。
- 每个模型四个文件：`.glb` 进游戏，`.png` 四面预览，`.py` 脚本，`.txt` 当初的说明。

## 一大片礁石怎么摆

`reef-layout.json` 是拼好的一整片，168 份，坐标就是游戏的世界坐标，照海图里的礁石椭圆和礁尖摆的。每份写着用哪块（`k`，A 到 F）、`x`、`z`、`y`、转多少（`yaw`，绕 Y 轴）、放多大（`s`）。样子看 `reef-layout.jpg`。底下垫了一层又大又矮的石板，把整片连起来；礁尖那块顶上平，高 1.8 米，站得住人。一共约二十一万三角面，同一块的合成一批画（InstancedMesh），六次画完。海图变了，改 `reef-layout.py` 头几行重跑。

## 改一个，或者新做一个

```bash
python3 -m venv v && v/bin/pip install bpy==5.3.1     # 一次，约一分钟，不用装 Blender 桌面版
export BPY=$PWD/v/bin/python
$BPY dongci.py                                          # 改了脚本重跑，两三秒
bash model.sh 名字 说明.txt 参考图1.jpg 参考图2.png       # 让 GPT 从头做一个，五到十分钟，最多三个一起跑

npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions
node slim.mjs 名字.glb 名字.glb 名字.txt                  # 合并瘦身，最后一步必做，能小四成
```

`model.sh` 让 GPT 写脚本、自己渲染、自己看、自己改，至少三遍。要先 `codex login --device-auth`，登录办法看 `docs/wip/gemini-kit/README.md`。零件都在 `kit.py` 里：圆球、方块、圆棍、软管、转盘、翻一份、转轴。

## 现在有的

清单和转轴名字看 `list.md`。
