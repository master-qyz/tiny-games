# 模型清单

长是前后（Z），宽是左右（X），高是上下（Y）。“底在”是最低点离 y=0 多远。规矩和做法看 [`README.md`](README.md)，长什么样看同名的 `.png`。

## 第一批：头二十分钟

| 文件 | 是什么 | 长宽高（米） | 三角面 | 能动的部位和总节点 |
|---|---|---|---|---|
| `dongci` | 动次 | 0.90 × 0.94 × 1.05，底在 0.00 | 5970 | `FootR`、`Hips`、`ArmL`、`ArmR`、`Head`、`Hat`、`Tail` |
| `boss` | 橘猫老板，连躺椅带猫 | 1.78 × 1.19 × 1.56，底在 0.00 | 6952 | `Chest`、`ArmL`、`ArmR`、`Head`、`Cat`、`EyesOpen`、`EyesShut` |
| `mina` | 米娜 | 0.79 × 0.82 × 1.68，底在 0.00 | 4964 | `Hips`、`ArmL`、`ForeL`、`ArmR`、`ForeR`、`Head`、`LegL`、`LegR` |
| `speaker` | 橙音箱，动次船上那只 | 0.40 × 0.62 × 0.72，底在 -0.00 | 2494 | `Antenna`、`Cone`、`Ropes` |
| `dad` | 老爸（能站能坐），年轻和现在两套头发胡子 | 0.58 × 1.12 × 1.86，底在 0.00 | 5948 | `Hips`、`ArmL`、`ForeL`、`ArmR`、`ForeR`、`Head`、`HairOld`、`HairYoung`、`LegL`、`ShinL`、`BootL`、`FootL`、`LegR`、`ShinR`、`BootR`、`FootR` |
| `dad_young` | 老爸（掌舵），十二年前 | 0.95 × 1.00 × 1.15，底在 0.00 | 4988 | `Hips`、`ArmL`、`ForeL`、`ArmR`、`ForeR`、`Head` |
| `dad_old` | 老格斯（搓饵），老爸现在的样子 | 0.93 × 1.08 × 1.05，底在 -0.00 | 4976 | `Hips`、`ArmL`、`ForeL`、`ArmR`、`ForeR`、`Bait`、`Head` |
| `kid_alang` | 五岁的阿浪 | 0.37 × 0.59 × 1.05，底在 0.00 | 4972 | `Hips`、`ArmL`、`ForeL`、`ArmR`、`ForeR`、`Head`、`LegL`、`SlipperL`、`LegR`、`SlipperR` |
| `kid_nico` | 五岁的妮可 | 0.39 × 0.64 × 1.07，底在 0.00 | 4924 | `Hips`、`ArmL`、`ForeL`、`ArmR`、`ForeR`、`Camera`、`Head`、`LegL`、`LegR` |
| `nico` | 妮可，十七岁 | 0.59 × 0.72 × 1.66，底在 0.00 | 4958 | `Hips`、`ArmL`、`ForeL`、`ArmR`、`ForeR`、`Head`、`LegL`、`LegR` |
| `students` | 中午那船学生，三个 | 0.78 × 2.32 × 1.53，底在 0.00 | 8932 | `StudentA`、`ArmL_A`、`ArmR_A`、`Head_A`、`StudentB`、`ArmL_B`、`ArmR_B`、`Head_B`、`StudentC`、`ArmL_C`、`ArmR_C`、`Head_C` |
| `oldboat` | 老爸的旧木船 | 4.66 × 1.60 × 1.18，底在 -0.36 | 3948 | `Motor` |
| `fishboat` | 收鱼船 | 6.50 × 2.53 × 3.25，底在 -0.34 | 7450 | `Beam`、`Pan`、`ChairSpot`、`Hook1`、`Hook2`、`Hook3`、`Hook4` |
| `speedboat` | 妮可的快船 | 4.80 × 1.90 × 1.68，底在 -0.54 | 3486 | `Motor` |
| `bigboat` | 学生坐的大船，也是将来的远海船 | 8.20 × 2.40 × 2.82，底在 -0.40 | 4712 | `Flag`、`MotorL`、`MotorR` |
| `raft` | 老格斯的筏子 | 2.40 × 3.90 × 0.85，底在 -0.07 | 4984 | `Rope1`、`Rope2`、`Rope3` |
| `gear` | 架子上四样，加小炭炉、旧马达 | 1.43 × 2.43 × 1.57，底在 -0.00 | 8906 | `BigMotor`、`Prop`、`Brazier`、`GoldReel`、`Spool`、`OldMotor`、`SideNet`、`ThickLine` |
| `tacklebox` | 渔具箱 | 0.71 × 0.62 × 0.59，底在 -0.00 | 3963 | `Case`、`EmptyFrame`、`Fishing line`、`Float`、`Float.001`、`Lid`、`Photo`、`Slipper` |
| `stalls` | 米娜的摊，隔壁的空摊 | 1.80 × 5.24 × 2.50，底在 -0.00 | 11796 | `StallEmpty`、`Frame1`、`Frame2`、`Grill`、`Coals`、`Lights`、`Rope`、`Sign`、`StallMina`、`RopeMina` |
| `reef` | 一大片礁石的六块零件 | 26.60 × 25.45 × 2.90，底在 -1.50 | 7836 | `ReefA`、`ReefB`、`ReefC`、`ReefD`、`ReefE`、`ReefF` |
| `starfish` | 星空鱼 | 2.10 × 0.98 × 0.82，底在 -0.31 | 4856 | `Body`、`FinL`、`FinR`、`Jaw`、`Mid`、`Tail` |

## 第一批：零碎

| 文件 | 是什么 | 长宽高（米） | 三角面 | 能动的部位和总节点 |
|---|---|---|---|---|
| `props1` | 小东西，红拖鞋、筐、贝币、罐子、烤鱼、漂、饵桶 | 1.29 × 1.58 × 0.56，底在 -0.00 | 11774 | `Basket`、`BasketFull`、`Bucket`、`Float`、`Jar`、`Fill1`、`Fill2`、`Fill3`、`Fill4`、`Fill5`、`Shell`、`ShellPile`、`Skewer`、`Slice`、`SlipperL`、`SlipperR` |
| `boatnets` | 小艇两边的大网兜 | 1.52 × 3.67 × 0.67，底在 -0.15 | 6952 | `NetL`、`FishL`、`NetR`、`FishR` |
| `cloths` | 布和网，油布包、晒的渔网、小彩旗 | 2.10 × 12.50 × 3.00，底在 -0.00 | 8832 | `Bunting`、`NetLine`、`RoofNet`、`Tarp` |

## 第二批：头一晚到第 3 天

| 文件 | 是什么 | 长宽高（米） | 三角面 | 能动的部位和总节点 |
|---|---|---|---|---|
| `surfkids` | 冲浪班学生，三个 | 0.63 × 2.93 × 1.90，底在 0.00 | 9953 | `SurfA`、`Arm_A`、`BoardA`、`Head_A`、`SurfB`、`Arm_B`、`BoardB`、`Head_B`、`SurfC`、`Arm_C`、`BoardC`、`Head_C` |
| `menders` | 补网的老街坊，三个 | 0.68 × 3.02 × 1.69，底在 0.00 | 9987 | `MenderA`、`Arm_A`、`Head_A`、`MenderB`、`Arm_B`、`Head_B`、`MenderC`、`Arm_C`、`Head_C` |
| `auntie` | 胖阿姨 | 0.63 × 1.17 × 1.58，底在 0.00 | 4996 | `Hips`、`ArmL`、`ForeL`、`ArmR`、`ForeR`、`Head`、`LegL`、`LegR` |
| `achao` | 阿潮 | 0.69 × 0.82 × 1.68，底在 0.00 | 4889 | `Hips`、`ArmL`、`ForeL`、`ArmR`、`ForeR`、`Clipper`、`Head`、`LegL`、`LegR` |
| `barney` | 巴尼，端着锅 | 1.15 × 1.14 × 1.88，底在 0.00 | 5479 | `Hips`、`ArmL`、`ForeL`、`ArmR`、`ForeR`、`Head`、`Pot`、`LegL`、`LegR` |
| `workers` | 收工的客人，理发师、晒盐的、救生员、下棋老头 | 1.60 × 4.28 × 2.14，底在 0.00 | 12975 | `Barber`、`Arm_1`、`Head_1`、`ChessMan`、`Arm_4`、`Board`、`Head_4`、`Lifeguard`、`Arm_3`、`Head_3`、`SaltGirl`、`Arm_2`、`Head_2`、`Rake` |
| `ferry` | 阿潮的渡船 | 13.00 × 5.15 × 4.81，底在 -0.52 | 10584 | `Bell`、`Captain`、`Oar`、`Rope`、`Seat1`、`Seat2`、`Seat3`、`Seat4`、`Seat5`、`Seat6`、`Seat7`、`Seat8`、`Seat9`、`Seat10`、`Seat11`、`Seat12` |
| `dinghy` | 巴尼的破小艇，底下挂着假鱼鳍 | 3.60 × 1.40 × 1.89，底在 -0.85 | 3934 | `Fin`、`Ring` |
| `pots` | 五口锅，加一面锅旗 | 0.67 × 5.72 × 1.60，底在 -0.00 | 11948 | `Flag`、`FlagCloth`、`PotAsia`、`PotChina`、`PotFrance`、`PotItaly`、`LidItaly`、`PotSpain`、`LidSpain` |
| `frames` | 墙上手里的，相框、木牌、价牌、炭、尺、铜号、船票、扣子 | 0.33 × 1.54 × 1.64，底在 0.00 | 8692 | `Button`、`Coal`、`EmptyFrame`、`Horn`、`PhotoFrame`、`PhotoFace`、`PriceTag`、`Coin1`、`Coin2`、`Coin3`、`RentSign`、`Ruler`、`SecondSign`、`Tag1`、`Tag2`、`Ticket` |
| `speakers` | 音箱浮台，好的坏的各一座 | 3.65 × 8.21 × 3.09，底在 -0.90 | 8912 | `Dock`、`ChestLid`、`Cone`、`DockBroken` |
| `stallset` | 开店家伙，凳子、桌子、盘子、灯笼、黑板、冰柜、灶 | 5.42 × 8.12 × 1.00，底在 -0.00 | 12914 | `Board`、`FishBasket`、`Freezer`、`Slot1`、`Slot2`、`Slot3`、`Slot4`、`Slot5`、`Glass`、`Lantern`、`Plate`、`Food`、`Stool`、`Stove`、`Fire`、`Table` |
| `shells` | 壳和虾蟹，扇贝、蛤蜊、虾、蟹、生蚝、海胆、章鱼 | 0.86 × 4.02 × 1.30，底在 -0.00 | 13918 | `Clam`、`ClamTop`、`Crab`、`ClawL`、`ClawR`、`CrabString`、`Octopus`、`Leg1`、`Leg2`、`Leg3`、`Leg4`、`Leg5`、`Leg6`、`Leg7`、`Leg8`、`Oyster`、`Scallop`、`ScallopTop`、`Shrimp`、`ShrimpTail`、`Urchin` |
| `shopfront` | 街尾那间空店 | 8.00 × 7.00 × 7.50，底在 -0.00 | 8844 | `Boards`、`DoorL`、`DoorR`、`Lock`、`Roof`、`Shutters`、`Sign` |
| `cat` | 真橘猫 | 0.55 × 0.40 × 0.26，底在 -0.00 | 2970 | `Body`、`Head`、`EyesOpen`、`EyesShut`、`PawL`、`PawR`、`Tail` |

## 第三批：浮木村，买下店

| 文件 | 是什么 | 长宽高（米） | 三角面 | 能动的部位和总节点 |
|---|---|---|---|---|
| `grouper` | 胖石斑 | 2.60 × 1.96 × 1.52，底在 -0.67 | 4938 | `Body`、`CheekL`、`CheekR`、`EyeL`、`EyeR`、`FinL`、`FinR`、`Jaw`、`Tail` |
| `rosa` | 罗莎 | 0.75 × 0.96 × 1.68，底在 0.00 | 5482 | `Hips`、`ArmL`、`ForeL`、`Trays`、`ArmR`、`ForeR`、`Head`、`LegL`、`LegR` |
| `paintboat` | 彩船和薯条船 | 6.00 × 6.00 × 2.91，底在 -0.42 | 8332 | `Fries`、`TopSpot`、`Paint`、`Hull`、`SeatA`、`SeatB`、`SeatC`、`SeatD` |
| `soupboat` | 煮汤船 | 5.00 × 1.90 × 2.72，底在 -0.23 | 7868 | `Aunt`、`ArmR`、`Head`、`Ladle`、`Lid` |
| `mangrove` | 红树林，一棵大的带长枝，一棵小的，一丛根 | 13.22 × 26.78 × 16.00，底在 -3.00 | 9648 | `RootClump`、`TreeBig`、`BranchMid`、`BranchTip`、`TreeMid` |
| `stilts` | 水上木屋，两间屋，一段栈道 | 6.69 × 18.64 × 9.37，底在 -3.00 | 9860 | `HutA`、`HutB`、`Walk` |
| `huo` | 霍老板，带冰车 | 3.24 × 3.24 × 1.78，底在 -0.00 | 7212 | `Cart`、`Ice`、`IceRope`、`Hips`、`ArmL`、`ForeL`、`ArmR`、`ForeR`、`Candy`、`Head`、`IceBit`、`LegL`、`LegR` |
| `family` | 赶集的一家子，四口 | 1.63 × 3.90 × 1.72，底在 0.00 | 12774 | `Dad`、`Arm_1`、`Head_1`、`Pole`、`Gran`、`Arm_4`、`Head_4`、`Kid`、`Arm_3`、`Crab`、`Head_3`、`Mum`、`Arm_2`、`Head_2` |
| `odd1` | 怪客人，老船长萨姆、邮差露西 | 1.01 × 2.62 × 1.74，底在 0.00 | 8958 | `Lucy`、`ArmL_Lucy`、`ArmR_Lucy`、`Bag`、`Head_Lucy`、`Sam`、`ArmL_Sam`、`ArmR_Sam`、`Head_Sam` |
| `finds` | 捡到的，绿瓶子、红纸包、菜谱、大金锅、盐堆、木锤、烤面包机 | 3.79 × 4.98 × 1.32，底在 -0.01 | 8968 | `Bottle`、`BottleFlag`、`GoldPot`、`GoldLid`、`Hammer`、`Recipe`、`RedPack`、`SaltPile`、`Toaster`、`Lever`、`Toast` |
| `shopin` | 店里大件，柜台、灶台、鱼缸、盘子墙、吊灯、后窗 | 1.50 × 18.23 × 2.13，底在 -0.00 | 12824 | `Counter`、`Bell`、`HangLamp`、`LongStove`、`Fire`、`Pot1`、`Pot2`、`Pot3`、`Pot4`、`Pot5`、`PlateSample`、`PlateWall`、`Plate1`、`Plate2`、`Plate3`、`Plate4`、`Plate5`、`Plate6`、`Plate7`、`Plate8`、`Plate9`、`Plate10`、`Plate11`、`Plate12`、`Plate13`、`Plate14`、`Plate15`、`Plate16`、`Plate17`、`Plate18`、`Plate19`、`Plate20`、`Tank`、`FishSpot`、`Window`、`NailL`、`NailR`、`WinL`、`WinR` |
| `chandlery` | 船行码头，铺子和八样货 | 3.95 × 8.95 × 3.75，底在 -0.00 | 14552 | `BigCage`、`BigCageDoor`、`Cage`、`CageDoor`、`IceHold`、`HoldLid`、`Lamp`、`Shop`、`Slot1`、`Slot2`、`Slot3`、`Slot4`、`Slot5`、`Slot6`、`ShrimpNet`、`TwinMotor`、`Wheel`、`WheelTurn`、`WireLine` |
