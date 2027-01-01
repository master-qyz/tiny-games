// 谁跑腿，送的是什么，等开门时店里在忙什么。
import { L, plural } from '../i18n.js';
import { SPECIAL, TIGER, CRANE } from './tune/special.js';

export const INVITES = {
  casino: {
    who: 'bean', paper: L('乐宫贵宾票', 'VIP ticket'), ink: '#ad281f', trim: '#ffcf44',
    lines: [L('乐宫听说咱凑齐了草台班子，送来一张贵宾票。','The Gulp heard about our Street Troupe. One VIP ticket.'),
      L('谁是贵宾？','Who’s the VIP?'), L('鹦鹉。您是陪同，负责喂老虎。','The parrot. You’re the plus-one. You feed the tigers.')],
    play: L(`银行的钞票装车就行，这儿还能喂老虎机。挑灯多的喂，中了拿 ${TIGER.win} 倍，再喂一口搏 ${TIGER.big} 倍，输了全吞。`,`At a bank you load the cash. Here you can feed it to a slot tiger. More lights mean better odds. Take a ×${TIGER.win} win or risk it for ×${TIGER.big}.`),
    wait: L('乐宫正在数上次少了多少钱。老虎拒绝张嘴。','The Gulp is counting what went missing. The tigers won’t open their mouths.'),
  },
  mansion: {
    who: 'mei', paper: L('烫金请帖','Gilt invitation'), ink: '#442361', trim: '#ffce78',
    lines: [L('假富豪刚拼好，董事长就请他去豪宅赴宴。','The Chairman wants our Phony Tycoon over for dinner.'),
      L('蜡像怎么吃饭？','How does a wax figure eat?'), L('不吃最好。董事长只备了一副碗筷。','It doesn’t. Good thing he only set one place.')],
    play: L('银行里跟保安抢时间，这儿得听董事长打呼噜。呼气拧锁，吸气停手。套娃保险柜开几层就推走，别把他吵醒。','Forget the bank clock. Listen to the Chairman snore. Turn the lock as he breathes out, pause as he breathes in. Push the safe away before he wakes.'),
    wait: L('管家正在哄董事长睡觉，已经数到第八百只羊了。','The butler is putting the Chairman back to sleep. Sheep number 800 just clocked in.'),
  },
  mint: {
    who: 'chen', paper: L('印钞厂来信','A letter from the Mint'), ink: '#14715a', trim: '#fff2c5',
    lines: [L('印钞厂来信，想借咱们那辆会跑的花车。','The Mint wants to borrow our motorized Parade Float.'),
      L('去游行？','For a parade?'), L('去上夜班。厂里就缺一台会自己跑路的机器。','Night shift. They need a machine that knows when to run.')],
    play: L('银行里搬现钱，这儿得自己印。印钞机越转越快，听见尖响就按停，卡了纸，钞砖就不值钱了。','Banks have cash on hand. Here you print it. The press speeds up. Stop it at the squeal or a jam will spoil the bills.'),
    wait: L('厂里正在给印钞机写检讨。它自己印了两万份。','The press has issued a written apology. Twenty thousand copies.'),
  },
  port: {
    who: 'wang', paper: L('吞金港船票','Harbor ferry ticket'), ink: '#16517d', trim: '#ffb74d',
    lines: [L('吞金港给咱的旱龙船发船票了。','The harbor sent our Dragon Boat a ferry ticket.'),
      L('它下不了水啊。','But it can’t float.'), L('所以得坐船去。鹅算船长，免票。','That’s why it needs a ferry. The goose rides free as captain.')],
    play: L(`银行里看得见货，这儿只看得见六只箱子。对舱单、敲箱听轻重再下钩，电只够吊 ${CRANE.lifts} 次。`,`Bank loot is in plain sight. Here it’s sealed in six crates. Read the manifest and knock to judge the weight. You have power for ${plural(CRANE.lifts, 'lift')}.`),
    wait: L('吊车正在充电。港务处只批了一根手机充电线。','The crane is recharging. The port approved one phone charger.'),
  },
};
export const clue = L('凑齐一套老物件，会有人来找你','Complete a set of relics and someone will come looking for you.');
export const rule = (many) => many ? L(`用掉票后，每抢 ${SPECIAL.every} 单银行，就有一处再开一晚。几家轮着请。`,`Use your ticket, then every ${plural(SPECIAL.every,'bank job')} one place opens for a night. They take turns.`) : L(`用掉票后，每抢 ${SPECIAL.every} 单银行，这里就再开一晚。`,`Use your ticket, then every ${plural(SPECIAL.every,'bank job')} this place reopens for a night.`);
export const keep = L('票不过期，头一回没得手也留着。','Tickets never expire. Keep yours until your first success.');
