import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, minifySync } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 两种产物：默认是一个自包含的 dist/index.html，双击就能玩，桌面版也用它；VR_WEB=1 是网页版，几 KB 的加载页先出来，游戏分块在后面下。
// 不依赖版本库。日期取 UTC，短码取本次参与构建的源文件内容。VR_REL 是第几次发布，写进版本号 1.0.N。
const web = !!process.env.VR_WEB, rel = +process.env.VR_REL || 0, hash = createHash('sha256');
for (const file of ['index.html', 'boot.js', ...readdirSync('src', { recursive: true }).filter(f => /\.(css|js)$/.test(f)).sort().map(f => 'src/' + f)]) hash.update(file).update(readFileSync(file));

/** 加载页：脚本压小后写进页面。网页版再把“进标题要用的几块”列成清单，自动插的标签都拿掉，由加载脚本按进度放进来 */
const FIRST = ['src/street/index.js', 'src/audio/audio.js'], LATER = ['src/art/cast3/folk.js', 'src/heist/heist.js', 'src/escape/escape.js'];
const bootPage = {
  name: 'boot-page', enforce: 'post',
  transformIndexHtml: { order: 'post', handler(html, { bundle }) {
    const raw = readFileSync('boot.js', 'utf8'), js = bundle ? minifySync('boot.js', raw, { module: false }).code : raw; html = html.replace('%VER%', rel ? 'v1.0.' + rel : '');
    let list = '';
    if (web && bundle) {
      const all = Object.values(bundle), entry = all.find((c) => c.isEntry), need = new Set(), css = new Set();
      const walk = (c) => { if (!c || need.has(c)) return; need.add(c); for (const s of c.viteMetadata?.importedCss || []) css.add(s); for (const n of c.imports) walk(bundle[n]); };
      const of = (f) => all.find((c) => c.type === 'chunk' && (c.moduleIds || Object.keys(c.modules || {})).some((m) => m.endsWith('/' + f))); for (const f of FIRST) if (!of(f)) throw Error('加载清单里找不到 ' + f);
      walk(entry); const main = [...css]; for (const f of FIRST) walk(of(f)); const have = new Set(need); for (const f of LATER) walk(of(f));
      // 只认静态依赖。有人从标题直接引用了银行那组，打包时就指出来。
      const bank = of('src/art/cast3/bank.js'), folk = of('src/art/cast3/folk.js');
      if (!need.has(folk) || have.has(folk)) throw Error('老照片的街坊不能塞进首屏');
      if (!need.has(bank) || have.has(bank) || !have.has(of('src/art/cast3/street.js'))) throw Error('核对首屏清单：街坊要在首屏，银行专用的人要跟抢劫块走');
      const size = (n) => { const b = bundle[n]; return Buffer.byteLength(b.code ?? b.source); }, first = [...have].map((c) => c.fileName), styles = [...css].filter((n) => [...have].some((c) => c.viteMetadata?.importedCss?.has(n)));
      html = html.replace(/\s*<script type="module"[^>]*><\/script>/g, '').replace(/\s*<link rel="(stylesheet|modulepreload)"[^>]*href="\.\/assets[^>]*>/g, '');
      list = `<script>window.__LOAD=${JSON.stringify({ js: entry.fileName, folk: folk.fileName, css: main, files: [...first, ...styles].map((n) => [n, size(n)]), later: [...need].filter((c) => !have.has(c)).map((c) => c.fileName), art: all.map((c) => c.fileName).filter((n) => n.endsWith('.webp')) })}</script>\n`;
    }
    return html.replace(/<script [^>]*data-boot[^>]*><\/script>/, () => list + '<script>' + js.replace(/^\s*\/\/.*\n/gm, '').replace(/<\/script/g, '<\\/script') + '</script>');
  } },
};
/** 网页版把角色贴图从脚本里拆出来单独成文件：不用转成文字就小两成半，用到谁才下谁。单文件版照旧内嵌 */
const sheets = {
  name: 'cast-sheets', enforce: 'pre', apply: 'build',
  transform(code, id) {
    const f = id.split('?')[0].match(/src\/art\/cast3\/(\w+)\.js$/); if (!f) return;
    const m = code.match(/"map":"data:image\/webp;base64,([^"]+)"/); if (!m) return;
    const ref = this.emitFile({ type: 'asset', name: f[1] + '.webp', source: Buffer.from(m[1], 'base64') });
    return { code: code.replace(m[0], () => `"map":import.meta.ROLLUP_FILE_URL_${ref}`), map: null };
  },
};
// r188 的索引到第一次绑 VAO 才会上传。给触屏提交前沿用 renderer 自己的缓冲、灯表和纹理缓存。
// 投影名单在主镜头筛选前收集，保留屏外投进来的影子。名单已经展开，画影子时不用再递归一遍。
// r188 在每个键里都写一遍场景的灯表。投影时那还是上个镜头的表，深度和不吃光的材质都用不着。
// 先归一再生成键和 GLSL。无位移的深度、无反射和蒙皮的基础材质不用法线翻面。
// 这里只合并程序，剔除哪面、透明物件画几遍仍由原材质决定。
const features = `
  if ( ! materialNeedsLights( material ) ) {
    parameters.numSunLights = parameters.numDirLights = parameters.numPointLights = parameters.numSpotLights = parameters.numSpotLightMaps =
    parameters.numHemiLights = parameters.numRectAreaLights = parameters.numSunLightShadows = parameters.numDirLightShadows =
    parameters.numPointLightShadows = parameters.numSpotLightShadows = parameters.numSpotLightShadowsWithMaps = parameters.numLightProbeGrids = 0;
    parameters.shadowMapEnabled = false;
  }
  if ( ! parameters.useFog || ! parameters.fog ) parameters.fog = parameters.useFog = parameters.fogExp2 = false;
  if ( ( material.isMeshDepthMaterial && ! material.displacementMap ) ||
       ( material.isMeshBasicMaterial && ! parameters.envMap && ! parameters.skinning ) ) {
    parameters.vertexNormals = parameters.flatShading = parameters.doubleSided = parameters.flipSided = false;
  }
`;
const padAccess = {
  name:'pad-access', enforce:'pre',
  transform(code,id) {
    if(!id.split('?')[0].endsWith('/three/build/three.module.js'))return;
    const api='_this.renderLists = renderLists;', mesh='} else if ( object.isMesh || object.isLine || object.isPoints ) {';
    const shadow='function renderObject( object, camera, shadowCamera, light, layers, type ) {', children='const children = object.children;';
    const i=code.indexOf(children,code.indexOf(shadow));
    // 同一段着色器的编号别因为暂时没材质用就作废，否则引擎留着的程序再也认不出来，每上一次路就多编一批
    const forget='if ( shaderStage.usedTimes === 0 ) this.shaderCache.delete( shaderStage.code );';
    const key='const programCacheKey = programCache.getProgramCacheKey( parameters );', release='if ( -- program.usedTimes === 0 ) {';
    const pool='const programsMap = new Map();', reuse='++ program.usedTimes;', free='_customShaders.dispose();';
    const color='if ( parameters.instancingColor )', map='result.map = material.map;';
    if([forget,api,mesh,shadow,key,release,pool,reuse,free,color,map].some(s=>!code.includes(s))||i<0)this.error('需要核对 three 的程序缓存、渲染列表和投影接口');
    return (code.slice(0,i)+'if (renderer.padAccess?.flat && object !== renderer.padAccess.flat) return;\n'+code.slice(i))
      .replace(api,api+'\n_this.padAccess = { attributes, bindingStates, renderStates, objects, textures, frustum:_frustum, casters:null, flat:null, reset(){ renderListStack.length = renderStateStack.length = 0; currentRenderList = currentRenderState = null; } };')
      .replace(forget,'')
      // 灯带、地砖、亮度比对在进场内就会释放材质。最后一份引用归零时再判断，别等离场才保留。
      // 换档也能腾位。只排空闲的，再次借用就出队，超出预算先放掉闲得最久的。
      .replace(pool,pool+' const idle = new Set();')
      .replace(reuse,'if ( ++ program.usedTimes === 1 ) idle.delete( program );')
      .replace(release,release+`
        idle.add( program );
        if ( programs.length <= ( renderer.keepPrograms || 0 ) ) return;
        program = idle.values().next().value;
        idle.delete( program );`)
      .replace(free,'for ( const p of idle ) p.destroy(); idle.clear(); '+free)
      .replace(key,features+key)
      // 投影只取轮廓。不透明的贴图不采样，实例颜色不参与键，仍给 three 记下实例的真实属性。
      .replace(map,'result.map = customMaterial || result.alphaTest > 0 || material.alphaHash ? material.map : null;')
      .replace(color,"if ( parameters.instancingColor && parameters.shaderID !== 'depth' )")
      .replace(mesh,mesh+'\nif (object.castShadow && _this.padAccess.casters) _this.padAccess.casters.push(object);');
  }
};
export default defineConfig({
  optimizeDeps: { exclude:['three'] },
  define: { __REL__: rel, __BUILD_ID__: JSON.stringify(new Date().toISOString().slice(0, 10) + ' · ' + hash.digest('hex').slice(0, 7)) },
  base: './',
  plugins: [padAccess, bootPage, ...web ? [sheets] : [viteSingleFile()]],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, assetsInlineLimit: web ? 4096 : 1e8, rollupOptions: { output: { comments: { legal: true } } } }, // 保留 three.js 的 MIT 版权声明
  server: { host: '127.0.0.1' },
});
