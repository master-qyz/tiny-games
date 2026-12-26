// 海主异相：三条名鱼都见过之后，那位再来一次。样子变了，因为你们上回见面之后，它也有了「后来」。规矩在 sim/named/lords.ts。
import type { NamedFish } from './types';
export const YIXIANG: NamedFish[] = [
  {
    // 上回：吐出十一条船里的六条，合上了嘴。这回：嘴好了，礼数也来了
    id: 'yx_gulliver', name: '吞舟·还愿', epithet: '嘴好了，非要送你一程', by: 'rosa', region: 'sunny', spot: 'q8', sp: 'gulliver', len: 24,
    over: { look: { jaw: 0.35, extras: ['moss', 'coral', 'streamers'], shine: 0.2, col: { back: [0.1, 0.15, 0.12], side: [0.27, 0.32, 0.22], belly: [0.62, 0.58, 0.42], fin: [0.5, 0.05, 0.035], accent: [0.8, 0.1, 0.05], eye: [1, 0.78, 0.25] } }, moves: [{ id: 'headshake' }, { id: 'ram' }], strings: undefined },
    d: 0.8, sec: 250, hurt: 1.9, stam: 1.08, when: { slot: ['dawn', 'dusk'] }, call: { bare: true, depth: [4, 16] },
    clue: '清晨或黄昏，沉船吞舟，空钩，四到十六米。它不是来吃的。',
    rule: '它叼着船头走。竿指哪边，它就往哪边送你。', tip: '过门看竿，叼紧了放一把，大圈里顿一下。',
    meet: ['水底下上来一张大嘴，轻轻合在你的船头上。', '不疼。它叼得很有礼貌。', '船自己走起来了。'],
    after: ['它把船放在螺托村的码头边上，摆正了，才松嘴。', '田婶在岸上喊：又是你啊。', '它摇摇尾巴。它鳍上系着红布条，是村里人给系的。'],
    page: '它吐出来的船，村里人又开起来了。有人往它鳍上系了红布条，算还愿。它不懂什么叫还愿，以为是要它送人。现在谁的船出远门，它就叼一程。', seal: '还愿',
  },
  {
    // 上回：替负屿遮着，最后把雾收走了。这回：没了雾，自己不会躲了
    id: 'yx_fogmachine', name: '雾里青·晴', epithet: '晴得找不着自己', by: 'quill', region: 'stacks', spot: 'y4', sp: 'fogmachine', len: 30,
    over: { look: { translucent: 0.3, irid: 0.9, shine: 0.85, col: { back: [0.3, 0.55, 0.56], side: [0.62, 0.8, 0.78], belly: [0.95, 0.96, 0.9], fin: [0.55, 0.78, 0.76], accent: [0.95, 0.9, 0.6], eye: [0.95, 0.9, 0.55] }, pat: { kind: 'scales', scale: 11, amt: 0.9, col: [0.95, 0.96, 0.86] }, glow: { col: [1.5, 1.7, 1.4], amt: 0.5, kind: 'line' } }, moves: [{ id: 'wrap', p: { n: 4 } }, { id: 'wallcling' }, { id: 'cut' }, { id: 'deadweight', w: 0.7 }], strings: [{ seq: ['wrap', 'wallcling'], from: 2 }] },
    d: 0.8, sec: 250, hurt: 0.78, when: { slot: ['day'], weather: ['clear'] }, call: { bait: 'plant', depth: [0, 12] },
    clue: '没有雾的大晴天，白天，落瀑潭，十二米以内，给它素的。',
    rule: '别看亮的，看影子。影子在哪，它就在哪。', tip: '影子落在哪，竿就指哪。它跳起来也一样。',
    meet: ['一丝雾也没有。千屿的山，一座一座数得清。', '水面亮得晃眼。亮光里头，有谁在慌。'],
    after: ['它贴着你的船底躺下来。那儿有一小片阴凉。', '你说：晒惯了就好了。', '它试着往太阳底下探了探头。'],
    page: '它遮了别人四十年，轮到自己见光，倒不会了。大晴天里到处找影子躲。后来千屿的人撑船路过，都故意慢一点，借它一片船底的阴凉。', seal: '晴',
  },
  {
    // 上回：抢了炉火，还了，你给它留了一小块。这回：那一小块快灭了
    id: 'yx_overdrive', name: '赤鳞炉·冷灶', epithet: '借火的，自带柴', by: 'dante', region: 'ember', spot: 'c3', sp: 'overdrive', len: 27,
    over: { look: { extras: ['spikes'], shine: 0.1, col: { back: [0.1, 0.085, 0.08], side: [0.24, 0.17, 0.15], belly: [0.5, 0.3, 0.2], fin: [0.16, 0.1, 0.09], accent: [0.8, 0.45, 0.12], eye: [0.9, 0.72, 0.2] }, pat: { kind: 'scales', scale: 10, amt: 0.8, col: [0.36, 0.29, 0.26] }, glow: { col: [2.4, 0.9, 0.2], amt: 0.35, kind: 'belly' } }, moves: [{ id: 'gulp', p: { cycles: 2, inT: 1.1, outT: 1.1 } }, { id: 'suction', w: 0.7, p: { n: 4 } }, { id: 'sweep', from: 2 }, { id: 'burnline', from: 2, w: 0.7 }], strings: undefined },
    d: 0.8, sec: 250, hurt: 0.5, when: { slot: ['night'] }, call: { bait: 'hot', depth: [12, 40] },
    clue: '夜里，烟囱林，十二到四十米，挂一份热的饵。它冷。',
    rule: '你是风箱。一收一放别停，火就不灭。', tip: '一下收，一下放，不快不慢。火旺了它才肯动。',
    meet: ['水底下有一点红，比上回小得多。', '它把那点火捂在肚子底下，凑过来闻你的饵。'],
    after: ['火苗站稳了。它试着松开一只鳍，火没灭。', '火镰在岸上喊：柴够不够？', '它吐了个泡，烫的。'],
    page: '你留给它的那块火，它省着用，用到只剩一点红。如今隔些日子它就到铁炉镇外头转一圈，火镰往水里递两铲炭。师父装没看见，炭是她备的。', seal: '冷灶',
  },
  {
    // 上回：把钟和一块写着「平安」的船板给了你。这回：旧船都还了，换了一身新的
    id: 'yx_heavymetal', name: '百骸·新壳', epithet: '里头其实就一小只', by: 'clank', region: 'rustwater', spot: 'h5', sp: 'heavymetal', len: 9,
    over: { look: { h: 0.5, w: 0.8, eye: 0.9, extras: ['eyespots'], shine: 0.35, col: { back: [0.62, 0.16, 0.05], side: [0.8, 0.3, 0.1], belly: [0.92, 0.78, 0.55], fin: [0.7, 0.2, 0.06], accent: [0.95, 0.75, 0.3], eye: [0.05, 0.05, 0.05] }, pat: { kind: 'mottle', scale: 8, amt: 0.35, col: [0.95, 0.55, 0.25] } }, stat: { stam: 0.9, pull: 1.1, speed: 0.6, cunning: 1, posture: 1.15 }, moves: [{ id: 'suction', w: 0.7, p: { n: 4 } }, { id: 'sweep' }, { id: 'ram', w: 0.7 }, { id: 'cut', from: 3, w: 1.6 }, { id: 'charge', from: 3 }], strings: undefined },
    d: 0.8, sec: 250, hurt: 0.62, when: { slot: ['dusk', 'night'] }, call: { still: 10, depth: [15, 60] },
    clue: '天黑以后，锚链林，停船十秒再下钩，十五到六十米。',
    rule: '新漆，别敲。钉子翘哪边，绷紧弦往哪边掰。', tip: '壳上不许顿竿。壳没了，它敲几下你敲几下。',
    meet: ['海底站起来一条船。桐油味，漆还没干透。', '老敲在岸上听了听：这条里头没有死人。', '壳里有什么小东西，咳嗽了一声。'],
    after: ['它光着身子蹲在你船边，一只手就能抱住。', '你把船板一块一块递给它。它挑得很仔细。', '最后留了一块没要。上面写着：回见。'],
    page: '它把旧船都还了，光着跑了三个月，见人就缩。鲁大脚听说了，照它的尺寸打了一条新的。它喜欢得不得了，外头又套了一条更大的，怕把里头那条刮花。', seal: '新壳',
  },
  {
    // 上回：一只脚挡着风眼，跪下来，把寒江推给你。这回：不用挡了，另一只脚放下来了
    id: 'yx_kickdrum', name: '夔·两只脚', epithet: '另一只，收了十二年', by: 'thirteen', region: 'voltage', spot: 'l4', sp: 'kickdrum', len: 36,
    over: { look: { pelvic: 5, col: { back: [0.07, 0.1, 0.11], side: [0.16, 0.2, 0.2], belly: [0.55, 0.5, 0.38], fin: [0.3, 0.2, 0.07], accent: [0.95, 0.75, 0.3], eye: [0.95, 0.85, 0.45] }, pat: { kind: 'cracks', scale: 5, amt: 0.6, col: [0.8, 0.62, 0.28] }, glow: { col: [2.4, 1.7, 0.6], amt: 0.7, kind: 'pattern' } }, moves: [{ id: 'sweep' }, { id: 'drum', w: 0.7, p: { n: 4, bpm: 84 } }, { id: 'wavewall', from: 2 }, { id: 'stormshock', from: 3, w: 0.7 }], strings: undefined },
    d: 0.8, sec: 250, hurt: 0.58, when: { weather: ['rain', 'cloudy'] }, call: { still: 8, depth: [0, 30] },
    clue: '不刮风暴的日子，断桥涡，停船八秒再下钩，三十米以内。',
    rule: '两声响。白脚是虚的，蓝脚落地要松手。', tip: '脚发蓝光，两手都松开。别的时候照常收。',
    meet: ['咚。', '你等着后头那声雷。', '咚。又是一脚。这回是另一只。'],
    after: ['它站住了，两只脚并得很齐，低头看了好一会儿。', '然后迈了一步，回头看你看见没有。', '你说：看见了。'],
    page: '书上写它一足。写书的那年，它正抬着一只。后来为了顶住风眼，那只一收就是十二年，收麻了。风停以后它放下来，不会走，练了一个秋天，尽往左偏。', seal: '双足',
  },
  {
    // 上回：月亮还给天上，它每晚在水面看着。这回：嘴空出来了，该说话了
    id: 'yx_mirrorball', name: '月胎·开口', epithet: '嘴空了，话多了', by: 'lumi', region: 'neon', spot: 'n3', sp: 'mirrorball', len: 32,
    over: { look: { col: { back: [0.72, 0.5, 0.66], side: [0.86, 0.62, 0.74], belly: [0.98, 0.84, 0.74], fin: [0.8, 0.56, 0.76], accent: [0.98, 0.82, 0.6] }, pat: { kind: 'gradient', amt: 0.6, col: [0.4, 0.3, 0.62] }, glow: { col: [2.2, 1.4, 1.7], amt: 0.9, kind: 'line' }, extras: ['streamers', 'whiskers'], irid: 0.9 }, moves: [{ id: 'sweep' }, { id: 'song', p: { tol: 0.09 } }, { id: 'pulse', p: { n: 5, bpm: 72 } }, { id: 'shock', w: 0.7 }, { id: 'glide', from: 3 }, { id: 'ram' , w: 0 }, { id: 'leap', w: 0 }, { id: 'gulp', w: 0 }, { id: 'suction', w: 0, p: { n: 4 } }, { id: 'drum', w: 0, p: { n: 5, bpm: 84 } }, { id: 'chord', w: 0 }], strings: undefined },
    d: 0.8, sec: 250, hurt: 0.68, call: { bait: 'song', depth: [4, 24] },
    clue: '月阶下，四到二十四米，挂一个会响的饵。它想跟人说话。',
    rule: '你起个音，稳住，它就学会。学全了它就开口。', tip: '弦停在哪个高低都行，停稳一秒就算教会一个。',
    meet: ['水面上有个谁，正对着月亮张嘴。', '张了半天，没有声音。它不知道第一句说什么。'],
    after: ['它把一路上听过的调子，从头到尾唱了一遍。', '有一支你没听过。弦自己应了三下。', '它问你好不好听。你说好听。它又唱了一遍。'],
    page: '含了那么久，头一回开口，发现自己没有词。它只好把听来的调子串着唱，谁路过就学谁。萤姑说它跑调，说完站着听到了半夜。', seal: '开口',
  },
  {
    // 上回：绕着空海转了十二年，停下来，把牌子给你。这回：不用守着了，角也肯化了
    id: 'yx_icebreaker', name: '玄冰犀·开春', epithet: '头一回肯让角化', by: 'inch', region: 'aurora', spot: 's6', sp: 'icebreaker', len: 54,
    over: { look: { extras: ['horn', 'moss'], shine: 0.35, col: { back: [0.07, 0.17, 0.17], side: [0.15, 0.32, 0.31], belly: [0.62, 0.72, 0.66], fin: [0.1, 0.27, 0.2], accent: [0.66, 0.9, 0.7], eye: [0.6, 0.95, 0.8] }, pat: { kind: 'cracks', scale: 4, amt: 0.45, col: [0.5, 0.8, 0.66] }, glow: { col: [0.3, 0.8, 0.6], amt: 0.25, kind: 'pattern' } }, moves: [{ id: 'frostline', p: { turns: 2 } }, { id: 'sweep' }, { id: 'song', w: 0.6 }, { id: 'sounding', from: 2, w: 0.7 }, { id: 'wavewall', from: 2 }], strings: undefined },
    d: 0.8, sec: 250, hurt: 0.48, when: { slot: ['dawn'] }, call: { bait: 'hot', depth: [5, 60] },
    clue: '清晨，玄英影，五到六十米，挂一份热的。开春了，它也想暖和。',
    rule: '它撞哪边，竿指哪边，躲到冰后头。冰越用越少。', tip: '那边没冰了就往反边闪。弦别绷太紧。',
    meet: ['那片空海上，冰在响。咔，咔。', '尺先生在岸上量：角短了三寸！', '它自己好像也刚发现，正拿角到处试。'],
    after: ['角断了最后一截，漂在水上，像根冰棍。', '它顶了顶空气，什么也没碰着，愣了一下。', '尺先生记下来：零寸。……比去年好看。'],
    page: '那只角十二个春天没化过，它不敢，怕守门的没了角。今年它化了。化下来的水从霜门往南流，尺先生量过，正好够一条小船浮起来。', seal: '开春',
  },
  {
    // 上回：你伸手，它伸手，水面上只有你自己。这回：它在等你叫它
    id: 'yx_feedback', name: '无名·有名', epithet: '名字是你给的', by: 'pip', region: 'hush', spot: 'b4', sp: 'feedback', len: 78,
    over: { look: { translucent: 0.1, col: { back: [0.02, 0.024, 0.04], side: [0.045, 0.05, 0.08], belly: [0.3, 0.26, 0.16], fin: [0.06, 0.055, 0.05], accent: [0.95, 0.78, 0.35], eye: [1, 0.86, 0.45] }, pat: { kind: 'runes', scale: 5, amt: 0.9, col: [0.95, 0.76, 0.32] }, glow: { col: [2.2, 1.6, 0.6], amt: 0.9, kind: 'pattern' } }, strings: undefined },
    d: 0.8, sec: 250, hurt: 0.4, stam: 1.35, call: { bare: true, still: 12, depth: [0, 60] },
    clue: '天池心，空钩，停船十二秒再下，六十米以内。叫它，别钓它。',
    rule: '它专挑你最拿手的来。三个字连起来，是它的名字。', tip: '都是你会的，别慌。二段竿指哪个字它出哪招。',
    meet: ['水面上有你的影子。你抬手，它没有抬。', '它在等你先开口。'],
    after: ['你叫了它一声。', '它答应了，用的是你的声音，比你的低一点。', '竿比早上又轻了一点。'],
    page: '上回它挑你最怕的来，怕你不长进。这回挑你最拿手的来，是想看看。小螺问它到底叫什么。我说，你最熟的那几招连起来念，就是。', seal: '有名',
  },
];
