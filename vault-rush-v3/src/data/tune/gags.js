// 秒表只在原有镜头里走。拍子是全段的比例，音效到点才响，跳过不会听到下一拍。
import { SHOW } from './heist.js';
export const GAG = {
  chance:.5, loaded:.74, large:.42, rate:24, lens:34, pitch:.24, push:.09, vol:.66,
  shot:{ van:[5.4,4.24,1.68], wide:[5.46,3.95,1.12], pair:[4.2,3.18,1.04], side:.08, truck:.45, lift:.38, zoom:2 },
  street:{ z:3.87, scissors:.58, lens:30, width:5.8, height:3.65, mothW:4.6, mothH:3.04 },
  casino:['round','chip'], mansion:['tip','wipe'], mint:['belt','stamp'], port:['box','ring'], big:['map','watch'], caught:['run','still'], packed:['sit','pop'],
  secs:{ round:SHOW.casino.short.end,chip:SHOW.casino.short.end,tip:2,wipe:2,belt:SHOW.mint.short.end,stamp:SHOW.mint.short.end,box:SHOW.port.short.end,ring:SHOW.port.short.end,map:2.8,watch:2.8,run:2.1,still:2.1,sit:1.7,pop:1.7,moth:3,bag:1.6,smog:1.6,snip:1.8 },
  cues:{
    round:[[.14,'rl_creak'],[.4,'whoosh'],[.72,'rl_bell'],[.87,'rl_huh']], chip:[[.18,'gold'],[.4,'rl_slip'],[.7,'bump'],[.85,'rl_huh']],
    tip:[[.21,'catknock'],[.45,'rl_creak'],[.65,'rl_slip'],[.76,'land']], wipe:[[.18,'scrape'],[.41,'scrape'],[.64,'rl_slip'],[.86,'rl_huh']],
    belt:[[.08,'clank'],[.31,'whoosh'],[.56,'rl_slip'],[.81,'bump']], stamp:[[.12,'paperflip'],[.42,'slap'],[.62,'popup'],[.8,'rl_huh']],
    box:[[.16,'doorbang'],[.47,'land'],[.65,'clank'],[.82,'rl_huh']], ring:[[.13,'hook'],[.33,'whoosh'],[.69,'rl_splash'],[.86,'rl_huh']],
    map:[[.17,'paperflip'],[.49,'rl_huh'],[.62,'whoosh'],[.78,'paperflip']], watch:[[.18,'tick'],[.31,'tick'],[.46,'tick'],[.68,'rl_bell'],[.88,'rl_huh']],
    run:[[.21,'grabbed'],[.39,'whoosh'],[.72,'rl_huh']], still:[[.1,'land'],[.45,'catknock'],[.69,'rl_huh'],[.83,'grabbed']],
    sit:[[.57,'doorbang'],[.64,'rl_creak'],[.79,'landcar']], pop:[[.51,'popup'],[.65,'doorbang'],[.88,'paperflip']],
  },
  // 搬着走时只借头和胸。不同动作之间留出一段正常走路。
  carry:{ time:1.14, rest:3.6, gold:5, speed:1.1, slip:3.8, neck:.17, lean:.33, turn:.66, chin:.31, back:.15, lift:.08 },
  // 伙计最迟 .8 秒才收腿，关门必须在这以后。车尾弹两次。
  fit:{angle:2.72, side:1.24, fall:.87, puffs:13, x:-.69, z:-.8, w:3.18, h:2.62, shift:.41},
  van:{ shut:.81, bang:.98, kick:1.09, tight:1.34, rebound:.62, dip:.12, pitch:.11, away:6.4, eject:.81, land:1.5 },
};
