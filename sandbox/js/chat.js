/* 《沙盘战争》外交电报 · 聊天引擎：各国领袖性格应答、双人同机对话、每回合自动来电 */
window.SW = window.SW || {};
(function (SW) {
  'use strict';
  const C = {};
  SW.Chat = C;

  const LEADERS = {
    canglan: {
      name: '林彦', title: '大总统', short: '林总统',
      intro: '我是苍澜共和国大总统林彦。凡事讲个道理，也讲个实惠，有话请讲。',
      introWar: '我是林彦。战端既开，苍澜不会退缩，但也别指望我轻易让步。',
      greeting: ['你好，苍澜的港口随时欢迎客人。', '林彦在此。有话请讲，我时间不多。', '幸会。希望我们谈的是生意，而不是战事。'],
      warGreeting: ['炮声还没停，你就来寒暄？先说正事吧。', '战场上的账，我们迟早要算清楚。'],
      thanks: ['客气了。合作共赢才是长久之道。', '不必言谢，把生意做好就是最好的回报。'],
      bye: ['再见。愿战火远离苍澜的商船。', '后会有期，祝你国运昌隆。'],
      peaceNotWar: ['我们之间并无战事。比起打仗，我更愿意谈谈生意。', '苍澜与贵国相安无事，这就是最好的消息。'],
      peaceWilling: ['连年征战，商路断绝，对谁都没有好处。你若在「外交」页正式提出停战，我愿坐下来谈。', '可以谈。前提是双方都拿出诚意——到「外交」页申请停战议和吧。'],
      peaceRefuse: ['现在谈停战？战场形势你应该看得比我清楚。', '想停战，先拿出足够的筹码来，空口白话可换不来和平。'],
      alliance: ['结盟不是一句话的事，先看我们能否在利益上走到一起。', '可以谈。先把边境的军队往后撤一撤，拿出诚意来。'],
      threat: ['威胁对苍澜没用。我们的工厂和舰队会说明一切。', '你想开战？先算算自己的国库撑不撑得住。'],
      warFierce: ['那就战场上见真章。苍澜的部队可不会客气。', '很好。既然你要打，苍澜奉陪到底。'],
      demand: ['赔款割地？这可不是讲道理的方式。', '用枪口指着别人谈条件，苍澜从不接受。'],
      insult: ['请注意你的措辞。苍澜不惹事，也不怕事。', '口舌之争没有意义，把精力放在治理国家上吧。'],
      praise: ['过奖了。苍澜的成就，是百姓一砖一瓦建起来的。', '承蒙夸奖。若有机会，欢迎来上海看看。'],
      surrender: ['投降？苍澜只有战到最后一兵一卒的总统。', '这话说得太早了吧，胜负还未可知。'],
      advice: ['先升级通讯，行动点上限提上去，调兵遣将才从容。', '占领别省后记得先同化，同化率不到六成是收不到税金的。', '税率别拉太高，超过三成民心就往下掉，细水长流才是正道。', '调兵前看看撤退概率设置，守不住的时候不如早点保存实力。'],
      smalltalk: ['最近商路还算畅通，就是边境不太平。', '听说各地都在扩军，你怎么看？', '气候转凉，记得添衣——也别忘了给部队备足粮饷。'],
      peaceBeg: ['打了这么久，百姓实在撑不住了……若你愿意停战，我可以在「外交」页议和。', '前线的仗再打下去，苍澜也要元气大伤。能否坐下来谈谈？'],
      warTaunt: ['别以为占了几个村子就赢定了，苍澜的工厂还在轰鸣。', '又过了一天，你的攻势似乎没什么进展？']
    },
    beiyuan: {
      name: '赫连骁', title: '大元帅', short: '赫连元帅',
      intro: '北原联邦大元帅赫连骁。草原上的规矩很简单：强者说话。',
      introWar: '赫连骁。既然开战了，就别指望我嘴上客气。',
      greeting: ['赫连骁在此。有话直说，别绕弯子。', '哟，稀客。北原的风可硬得很，你站稳了。'],
      warGreeting: ['打了败仗还有脸来聊天？', '少套近乎。有什么招数尽管使出来。'],
      thanks: ['哼，算你识相。', '不必谢。北原说话算话。'],
      bye: ['去吧，别耽误我操练骑兵。', '慢走，下次见面希望是在谈判桌上。'],
      peaceNotWar: ['我们井水不犯河水。北原的骑兵只对敌人亮刀。', '没打仗谈什么停战？要谈就谈点痛快事。'],
      peaceWilling: ['……行吧。连年用兵，儿郎们也累了。你在「外交」页正式提出，我就给你这个面子。', '哼，算你识时务。到「外交」页递停战书，我考虑考虑。'],
      peaceRefuse: ['停战？我的骑兵还没跑热呢！', '想让我收刀，先拿出能让我服气的实力来！'],
      alliance: ['想和北原结盟？行，先让我看看你的兵够不够格。', '结盟可以，但北原只和强者并肩。'],
      threat: ['威胁我？哈哈哈，草原上还没有人敢这么跟赫连骁说话！', '你最好祈祷你的城墙够厚。'],
      warFierce: ['好胆！北原铁骑这就去会会你！', '正合我意！放马过来！'],
      demand: ['要我赔款割地？你的刀架到我脖子上了吗？', '北原的土地是拿命换来的，一寸也不给！'],
      insult: ['你再说一遍？信不信我明天就兵临城下！', '嘴硬没用，拳头硬才有用。'],
      praise: ['哈哈，这还像句人话！', '算你有眼光，北原男儿从不让人失望。'],
      surrender: ['让我投降？除非我身后的草原变成海！', '北原没有跪着的元帅！'],
      advice: ['打仗前先把练兵营和防线修起来，守得稳才攻得狠。', '别省那点银元，车间多修几座，装配率上去战力才猛。', '进攻前看看对面地形，山地丘陵可不好啃。'],
      smalltalk: ['草原的草又长高了，是练兵的好时候。', '听说南方商人都富得流油，哪天去会会他们。', '冬天快来了，谁家的粮草多，谁说话就硬气。'],
      peaceBeg: ['……算你狠。北原的儿郎不能白白送命。要停战，就去「外交」页谈！', '罢了罢了，再打下去两败俱伤。你如果愿意，就按规矩议和吧。'],
      warTaunt: ['有种别缩在城里，出来堂堂正正打一场！', '我北原的兵越打越勇，你那边还能撑几回合？']
    },
    donglan: {
      name: '陆景明', title: '国王', short: '陆国王',
      intro: '东岚王国国王陆景明。和气生财，有什么事都可以商量嘛。',
      introWar: '陆景明。哎呀，仗打成这样，实在伤和气——不过该算的账还是要算。',
      greeting: ['国王陆景明，见过贵使。最近生意可好？', '稀客稀客，快请坐。东岚的茶可是一绝。'],
      warGreeting: ['哎呀，战火纷飞的日子，实在不适合叙旧啊。', '现在来聊天？我猜不是来送礼的吧。'],
      thanks: ['好说好说，下次有生意记得想着东岚。', '客气了，朋友之间本该互相照应。'],
      bye: ['慢走，财源广进！', '后会有期，记得带点特产回去。'],
      peaceNotWar: ['我们本就是朋友，酒杯都举着呢，何谈停战？', '和平最好，和平才能做生意嘛。'],
      peaceWilling: ['识时务者为俊杰！你若在「外交」页正式递上停战请求，我一定好酒好菜招待。', '打打杀杀多伤和气。到「外交」页谈吧，价格好商量。'],
      peaceRefuse: ['这买卖我可不划算呀。仗都打了一半，现在收手多亏？', '停战？除非你开出的价码让我心动。'],
      alliance: ['结盟好啊！有钱大家一起赚，有仗嘛……大家一起扛。', '盟友当然欢迎，不过亲兄弟也得明算账。'],
      threat: ['威胁我？哎呀，吓死我了——来人，把粮仓看紧点。', '火气别那么大嘛，伤身体。真打起来，东岚可未必吃亏。'],
      warFierce: ['翻脸就翻脸！东岚的银子可不是摆设。', '既然如此，那就让你见识见识东南水乡的手段。'],
      demand: ['赔款？这不就是谈生意嘛，可你的出价也太离谱了。', '割地免谈，银子嘛……看你能拿什么来换。'],
      insult: ['嘴上不饶人，可不像大国的气度哦。', '骂人又不能当饭吃，消消气。'],
      praise: ['嘿嘿，过奖过奖。东岚靠的就是人缘好。', '哪里哪里，都是朋友捧场。'],
      surrender: ['认输？我账本还没算完呢。', '别急嘛，牌局才到一半，谁输谁赢还不一定。'],
      advice: ['商埠和银行多修几座，银元滚起来，打仗才有底气。', '海南和台湾得靠海路，记得留够兵，海上会掉减员。', '同化慢的时候，派足驻军再推同化，别让民变坏了买卖。'],
      smalltalk: ['最近港口生意红火，就是打仗影响了船期。', '听说内陆的粮价涨了，要不要合伙囤一批？', '改天来东岚，我请你吃海鲜。'],
      peaceBeg: ['哎呀，再打下去账本都要亏穿了。大哥，给个台阶，咱们去「外交」页和谈？', '和气生财啊！你我都退一步，到「外交」页正式停战如何？'],
      warTaunt: ['你的军费还够烧几天呀？东岚的银子可还堆着呢。', '再打下去，你国库空了，我还能再买几条商路呢。']
    },
    ximu: {
      name: '巴图', title: '可汗', short: '巴图可汗',
      intro: '西漠汗国可汗巴图！客人来了有好酒，敌人来了有猎刀。',
      introWar: '巴图。既然动了刀兵，那草原上就按草原的规矩来。',
      greeting: ['远道而来就是朋友！来，先喝一碗马奶酒。', '巴图在此！有事说事，别吞吞吐吐。'],
      warGreeting: ['战鼓一响，朋友就变对手了。你还有心思聊天？', '你打上门来，还想让我给你好脸色？'],
      thanks: ['哈哈，自家兄弟客气啥！', '不用谢，草原人说话算话。'],
      bye: ['一路顺风！记得带点好酒回来！', '去吧去吧！'],
      peaceNotWar: ['咱俩又没动刀子，喝你的酒就是了！', '和平最舒坦，草原上的羊群也喜欢安静。'],
      peaceWilling: ['哈哈，早该这样！真打累了。你在「外交」页正式说一声，咱们就停手！', '行！草原的汉子拿得起放得下。走「外交」页办停战。'],
      peaceRefuse: ['停战？我的猎刀还没见血呢！', '想让我收兵，先问问我的骑兵答不答应！'],
      alliance: ['结盟？好！以后你的敌人就是我巴图的敌人——前提是你也别在背后捅刀！', '朋友来了有好酒，结盟就结盟！'],
      threat: ['你吓唬谁呢？高原上的风比你的话硬多了！', '要打就打！西漠的汉子从不躲！'],
      warFierce: ['好！就等你这句话！'],
      demand: ['想要我的牛马土地？先赢了我的弯刀再说！', '赔款？草原上只有战利品，没有赔款！'],
      insult: ['你再说一遍？！信不信我把你的羊圈都掀了！', '骂人算什么本事，有本事放马过来！'],
      praise: ['哈哈哈，你这话说到我心坎里了！', '算你会说话！来，再干一碗！'],
      surrender: ['西漠的汉子宁可站着死，也不跪着活！', '投降？你怕是酒喝多了！'],
      advice: ['守山口要修要塞和防线，居高临下，一夫当关！', '别小看荒漠和山地，地形防御高着呢，诱敌深入再打。', '骑兵未动，粮草先行，国库别打空了。'],
      smalltalk: ['今年的牧草长得不错，羊群肥得很。', '高原上的星子真亮，就是夜里冷。', '听说东边的城镇很热闹，改天去看看。'],
      peaceBeg: ['唉……小子们死伤不少，草原上的帐篷都空了。要停战就去「外交」页说一声，我巴图不记仇。', '打不动了，真打不动了。你若有心停战，咱们按规矩来。'],
      warTaunt: ['我的人马还多着呢！你那边够耗吗？', '高原的鹰盯着你的粮道呢，小心点！']
    }
  };
  C.LEADERS = LEADERS;
  C.leader = function (id) { return LEADERS[id] || { name: '无名氏', title: '联络官', short: '联络官' }; };

  function meta(id) { return SW.countryMeta(id); }
  function isHuman(state, id) { return !!(state && state.humanCountries && state.humanCountries.indexOf(id) !== -1); }
  function isMajor(id) { return !!SW.countryById(id); }
  function pairKey(a, b) { return [a, b].sort().join('|'); }
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function pick(arr, seed) {
    if (!arr || !arr.length) return '';
    return arr[seed % arr.length];
  }
  function ensureState(state) {
    if (!state.chats) state.chats = {};
    if (!state.chatUnread) state.chatUnread = {};
  }

  C.power = function (state, id) {
    const c = state.countries[id];
    if (!c) return 0;
    let troops = 0, provs = 0;
    for (const p of state.world.provinces) if (p.owner === id) { troops += p.troops || 0; provs++; }
    return troops * (0.8 + (c.armament || 50) / 250) + provs * 300;
  };
  C.stats = function (state, id) {
    const c = state.countries[id] || {};
    let troops = 0, provs = 0;
    for (const p of state.world.provinces) if (p.owner === id) { troops += p.troops || 0; provs++; }
    const wars = Object.keys(c.atWar || {}).filter(k => c.atWar[k] && isMajor(k)).length;
    return { troops: Math.round(troops), provs, treasury: Math.round(c.treasury || 0), support: Math.round(c.support || 0), wars };
  };

  C.thread = function (state, a, b) {
    ensureState(state);
    const k = pairKey(a, b);
    if (!state.chats[k]) state.chats[k] = [];
    return state.chats[k];
  };
  C.unread = function (state, forId, otherId) {
    if (!state.chatUnread) return 0;
    const u = state.chatUnread[pairKey(forId, otherId)];
    return u ? (u[forId] || 0) : 0;
  };
  C.markRead = function (state, forId, otherId) {
    if (!state.chatUnread) return;
    const k = pairKey(forId, otherId);
    if (state.chatUnread[k]) { state.chatUnread[k][forId] = 0; }
  };
  C.totalUnread = function (state, forId) {
    if (!state || !state.chatUnread) return 0;
    let n = 0;
    for (const k in state.chatUnread) n += state.chatUnread[k][forId] || 0;
    return n;
  };
  function bumpUnread(state, forId, fromId, n) {
    ensureState(state);
    const k = pairKey(forId, fromId);
    if (!state.chatUnread[k]) state.chatUnread[k] = {};
    state.chatUnread[k][forId] = (state.chatUnread[k][forId] || 0) + (n || 1);
  }

  C.ensureIntro = function (state, me, other) {
    const th = C.thread(state, me, other);
    if (th.length) return th;
    const leader = C.leader(other);
    if (isHuman(state, other)) {
      th.push({ from: 'system', text: `加密频道已接通：${meta(me).short} ↔ ${meta(other).short}，双方玩家可在此直接交谈。`, turn: state.turn });
    } else {
      th.push({ from: 'system', text: `加密外交电报已接通 · ${meta(other).name} · ${leader.title}${leader.name}`, turn: state.turn });
      const war = SW.State.atWar(state, me, other);
      const seed = hashStr('intro|' + other + '|' + state.seed + '|' + state.turn);
      th.push({ from: other, text: war ? leader.introWar : leader.intro, turn: state.turn });
    }
    return th;
  };

  /* ---------- 意图识别与应答 ---------- */
  C.makeReply = function (state, fromId, toId, text) {
    const S = SW.State;
    const leader = C.leader(toId);
    const war = S.atWar(state, fromId, toId);
    const myP = C.power(state, toId), theirP = C.power(state, fromId);
    const stronger = myP >= theirP * 1.1;
    const weaker = myP * 1.1 <= theirP;
    const my = C.stats(state, toId);
    const seed = hashStr(text + '|' + fromId + '|' + toId + '|' + state.turn);
    const t = String(text || '').replace(/\s+/g, '').toLowerCase();
    const myName = meta(toId).name, theirShort = meta(fromId).short;
    const L = leader;

    // 明确拒绝停战
    if (/不(要|想|愿|会|肯)?(停战|和平|和谈|议和|休战)|别(停战|和谈|议和)/.test(t)) {
      return war ? pick(L.warFierce, seed) : pick(L.threat, seed);
    }
    if (/^(你好|您好|嗨|哈喽|在吗|早上好|上午好|中午好|下午好|晚上好)|^(hi|hello|hey)\b/i.test(t)) {
      return war ? pick(L.warGreeting, seed) : pick(L.greeting, seed);
    }
    if (/谢谢|多谢|感谢|辛苦了/.test(t)) return pick(L.thanks, seed);
    if (/再见|拜拜|回头见|下次聊|走了/.test(t)) return pick(L.bye, seed);
    if (/我?(投降|认输|服了|饶命)|别打了/.test(t)) {
      return war ? pick(L.surrender, seed) : pick(L.greeting, seed);
    }
    if (/停战|和平|和谈|议和|求和|休战|不打了/.test(t)) {
      if (!war) return pick(L.peaceNotWar, seed);
      if (weaker) return pick(L.peaceWilling, seed);
      return pick(L.peaceRefuse, seed);
    }
    if (/结盟|联盟|同盟|联手|合作|结伴|友好相处/.test(t)) {
      if (war) return pick(L.warFierce, seed);
      return pick(L.alliance, seed);
    }
    if (/宣战|开战|打你|打爆|灭了你|灭国|入侵|进攻你|等着瞧|小心(点|你的)|走着瞧/.test(t)) {
      if (war) return pick(L.warFierce, seed);
      return pick(L.threat, seed);
    }
    if (/赔款|赔钱|割地|割让|撤军|让步|赔/.test(t)) {
      return pick(L.demand, seed);
    }
    if (/弱|菜|垃圾|滚|蠢|笨|怂|纸老虎|废物|不行|差劲/.test(t)) {
      return pick(L.insult, seed);
    }
    if (/打得不错|厉害|佩服|强大|好强|太强|牛|漂亮|精彩|加油|了不起|真棒|很好/.test(t)) {
      return pick(L.praise, seed);
    }
    if (/建议|攻略|怎么玩|怎么办|策略|教教|指教|怎么打|怎么赢|下一步/.test(t)) {
      return pick(L.advice, seed);
    }
    if (/兵力|多少兵|多少军队|实力|强不强|家底|军队/.test(t)) {
      if (war && weaker) return `哼，问这个做什么？反正够守到你想通为止。（${L.short}）`;
      return `我军现有兵力约 ${SW.formatTroops(my.troops)}，控制 ${my.provs} 个省份。记住了，别打歪主意。（${L.short}）`;
    }
    if (/首都|首都在哪|最近怎么样|还好吗|情况|介绍一下|贵国|国家/.test(t)) {
      const cap = state.world.provinces.find(p => p.owner === toId && p.capital);
      const capName = cap ? cap.city.name.replace(/市$/, '') : '都城';
      if (war) return `${myName}的首都${capName}固若金汤。反倒是你，该多关心关心自己的前线吧。`;
      return `${myName}，都于${capName}，现有 ${my.provs} 省、驻军 ${SW.formatTroops(my.troops)}、库银 ${my.treasury}${my.wars ? `，正在与 ${my.wars} 国交战` : '，四境还算太平'}。`;
    }
    if (/你是谁|你叫什么|名字|哪位/.test(t)) {
      return `我是${myName}${L.title}${L.name}。${war ? '战场上见真章，聊天就免了吧。' : '很高兴认识你。'}`;
    }
    if (/干嘛|做什么|想怎样|想干什么|意图/.test(t)) {
      return war ? pick(L.warTaunt, seed) : pick(L.smalltalk, seed);
    }
    // 默认闲聊：按战和与实力给出上下文
    if (war) {
      if (weaker) return pick([pick(L.peaceBeg, seed), pick(L.warGreeting, seed)], seed);
      return pick([pick(L.warTaunt, seed), pick(L.warGreeting, seed)], seed);
    }
    return pick(L.smalltalk, seed);
  };

  C.send = function (state, fromId, toId, text) {
    if (!state || !fromId || !toId || fromId === toId || !isMajor(fromId) || !isMajor(toId)) {
      return { ok: false, msg: '无法发送：联络对象无效' };
    }
    const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 240);
    if (!clean) return { ok: false, msg: '请输入要发送的内容' };
    const th = C.ensureIntro(state, fromId, toId);
    const msg = { from: fromId, text: clean, turn: state.turn };
    th.push(msg);
    if (isHuman(state, toId)) {
      bumpUnread(state, toId, fromId, 1);
      return { ok: true, delivered: true };
    }
    const reply = C.makeReply(state, fromId, toId, clean);
    th.push({ from: toId, text: reply, turn: state.turn });
    if (th.length > 200) th.splice(0, th.length - 200);
    return { ok: true, reply };
  };

  /* ---------- 每回合自动来电 ---------- */
  C.onTurnResolved = function (state, rng, turnNo) {
    ensureState(state);
    const incoming = [];
    if (!rng || !SW.State) return incoming;
    const t = turnNo === undefined ? Math.max(1, state.turn - 1) : turnNo;
    for (const hId of (state.humanCountries || [])) {
      if (!isMajor(hId)) continue;
      let sent = 0;
      for (const m of SW.COUNTRIES) {
        if (m.id === hId || isHuman(state, m.id) || sent >= 2) continue;
        const leader = C.leader(m.id);
        const war = SW.State.atWar(state, hId, m.id);
        const myP = C.power(state, m.id), theirP = C.power(state, hId);
        let text = null;
        if (war) {
          if (myP < theirP * 0.68 && rng.chance(0.45)) text = rng.pick(leader.peaceBeg);
          else if (rng.chance(0.5)) text = rng.pick(leader.warTaunt);
        } else if (rng.chance(0.16)) {
          text = rng.pick(leader.smalltalk);
        }
        if (!text) continue;
        const th = C.thread(state, hId, m.id);
        th.push({ from: m.id, text, turn: t, auto: true });
        bumpUnread(state, hId, m.id, 1);
        incoming.push({ from: m.id, to: hId, text, leader: leader.short, country: m.short, turn: t });
        sent++;
      }
    }
    return incoming;
  };
})(window.SW);
