# 引擎与后期：现在能用什么（引擎同事写）
状态：①曝光调色 ②材质补丁与局部灯 ③级联阴影 ④TAA 上采样 —— 已接上，正在合景里校；⑤GTAO / 平面反射 / 特写效果在做。全部完会在这里写「完成」。

## 定色（①）
- `engine.final.exposure` 固定 1.10；`engine.final.adapt` 由天空写。色调映射、`GLSL_TONE`（含 `toScreen(线性) → sRGB`，鱼卡立绘用它）在 `post/final.ts`。
- 调色 `sky.setGrade(grade, blend)`：sat contrast temp tint gain lift gamma split{shadow,high,k,bal} bloom，见 `post/grade.ts`。先调光和材质，最后才动它。
- 泛光强度默认昼 0.05 / 夜 0.12，neon 在 grade.bloom 填 0.16。
- 闪光唯一入口 `engine.final.focus.flash = 0..1`（限流在里面）；闪电照亮整片海天之前先 `engine.final.askFlash()`，返回 0 就别闪。设置项 `engine.final.flashes = 'full'|'soft'|'off'`。
- `focus.radial / chroma / cx / cy`：冲刺与 BREAK 的径向模糊、色散，只许一闪。

## 材质（②）
- `patchMaterial(m, { caustics, wet, gloss, dull, wrap, rim, react, … })`。局部灯漫反射、级联阴影、云影都是默认自带，什么都不用写。
  - `gloss: true` 船漆、鱼、湿地：前 4 盏灯给高光。`dull: true` 远处替身：不算局部灯。
  - 人与鱼：`wrap: 0.25, rim: 0.6`。
  - `react`：反应遮罩。静物 0；会自己动的（主鱼、人、旗、叶、船）0.5。写了 `vert` 或有骨骼的默认 0.5。**会动却没写 = 拖影或锯齿**。
  - 注入片元里可用 `hwN_`（世界几何法线）、`hwSun_`（太阳可见度，光照前可再乘）。fragPars 里重复声明引擎的 uniform 会被自动剔掉。
- 自写 ShaderMaterial：
  - `GLSL_SUN` → `sunVis(wp, n)` = 级联 × 云影；`nearShadow(wp, n)` 只有船、人、鱼的贴身影（水面用它，×0.45 压散射项）；`sunShadow`、`cloudShade`。
  - `GLSL_LIGHTS` → `localLight(wp, n)`（乘反照率）、`localSpec(wp, n, v, rough)`、`waterLightSpec(wp, n, v, fresnel, 像素足迹米)`（水面拉光条，已乘菲涅耳）。
  - uniforms 要么 `...U`，要么 `...SUN_UNIFORMS, ...LIGHT_UNIFORMS`。漏了会整个画不出来（采样器类型冲突）。
  - 不透明的自写材质：末尾 `gl_FragColor.a = mix(1.0, 反应值, uMask)`（水 0.35、天空 0、静物 0）。不写就是 1：能用，但那块几乎没有时间抗锯齿。
- `engine.lights.add({x,y,z,r,col,k,beat,prio})`：跟拍在 CPU 乘好了，着色器别再乘。

## 阴影（③）
- 照旧写 `castShadow / receiveShadow`。会动的小东西（船、人、鱼）自动进贴身级，其余进外面几级。想指定：物体或父级 `userData.cast = 'near' | 'far' | 'none'`。
- 近级框会自动贴着会动的主体收紧，不用谁去摆；`engine.setShadowFocus` 管第一层外圈的中心。
- three 自带的阴影（renderer.shadowMap、sun.castShadow）已停用，别开。

## 分辨率与 TAA（④）
- 画世界、水、特效时是内部分辨率（mid 0.67、high 0.75、ultra 1），`U.uRes` 永远是当前这一道的尺寸，`gl_FragCoord.xy / uRes` 永远对。
- `LAYER.CRISP`（3）：上采样之后按输出分辨率画，没有深度缓冲可比，片元里用 `GLSL_CRISP` 的 `crispVis(gl_FragCoord.z, 柔和米数)` 自己比（此时 uSceneDepth 含水面）。鱼线、准星、雨丝、缆绳用它；宽度 ≥1.25 像素。HDR 线性输出，会吃泛光。
- 切镜头、瞬移、换海后叫 `engine.cut()`。镜头一帧跳 5 米或转 35° 会自动触发。
- `addPost(order)`：<30 在上采样前（内部分辨率、带抖动），≥30 在后（输出分辨率）。景深挪到 25；镜头水珠仍是 30。
- 截图至少 12 帧，历史才收敛：`--frames=16`。
