/* =====================================================================
   近代风云录 · 历史游戏专属扩展
   1) 首页八关“时空长卷”SVG 地图  2) 时空长廊  3) 时空排序  4) 风云人物连线
   ===================================================================== */

/* ---------- 时空长廊：26 个关键事件 ---------- */
const HIST_EVENTS = [
  { id:'e1', year:1839, date:'1839年6月', title:'虎门销烟', icon:'🔥', unit:'第一单元', mid:'m1', desc:'林则徐在虎门海滩当众销毁两万多箱鸦片，是中国人民禁烟斗争的伟大胜利，显示了中华民族反抗外来侵略的坚强意志，也成为英国发动鸦片战争的借口。' },
  { id:'e2', year:1840, date:'1840年6月', title:'鸦片战争爆发', icon:'⚓', unit:'第一单元', mid:'m1', desc:'英国舰队封锁广东海面，鸦片战争爆发。1842年清政府战败签订《南京条约》，中国开始沦为半殖民地半封建社会，鸦片战争成为中国近代史的开端。' },
  { id:'e3', year:1851, date:'1851年1月11日', title:'金田起义', icon:'⚔️', unit:'第一单元', mid:'m1', desc:'洪秀全在广西桂平金田村发动起义，建号太平天国，太平天国运动开始。这是中国历史上规模最宏大的一次反封建反侵略的农民战争。' },
  { id:'e4', year:1856, date:'1856年10月', title:'第二次鸦片战争爆发', icon:'🔥', unit:'第一单元', mid:'m1', desc:'英法联军发动第二次鸦片战争，1860年火烧圆明园，迫使清政府签订《天津条约》《北京条约》，中国半殖民地化程度进一步加深。' },
  { id:'e5', year:1861, date:'19世纪60年代', title:'洋务运动开始', icon:'⚙️', unit:'第二单元', mid:'m2', desc:'洋务派以“自强”“求富”为口号，创办近代军事工业、民用企业、新式学堂和新式海军。洋务运动是中国历史上第一次近代化运动，但只学技术、不改变封建制度，没有使中国走上富强道路。' },
  { id:'e6', year:1894, date:'1894年7月', title:'甲午中日战争爆发', icon:'🚢', unit:'第二单元', mid:'m2', desc:'1894—1895年甲午中日战争爆发。黄海海战中邓世昌英勇殉国，威海卫战役中北洋舰队全军覆没。1895年《马关条约》签订，大大加深了中国半殖民地化程度。' },
  { id:'e7', year:1898, date:'1898年6月11日', title:'戊戌变法（百日维新）', icon:'📜', unit:'第二单元', mid:'m2', desc:'光绪帝颁布“明定国是”诏书，康有为、梁启超等维新派推动变法。9月慈禧太后发动戊戌政变，变法失败。戊戌变法在思想文化方面起了思想启蒙作用。' },
  { id:'e8', year:1900, date:'1900年6月', title:'八国联军侵华', icon:'🛡️', unit:'第二单元', mid:'m2', desc:'英、美、俄、日、法、德、意、奥八国联军侵华，1901年强迫清政府签订《辛丑条约》，中国完全陷入半殖民地半封建社会的深渊。' },
  { id:'e9', year:1905, date:'1905年8月', title:'中国同盟会成立', icon:'⭐', unit:'第三单元', mid:'m3', desc:'孙中山在日本东京成立中国同盟会，提出“驱除鞑虏，恢复中华，创立民国，平均地权”的政治纲领，这是第一个全国规模的、统一的资产阶级革命政党。' },
  { id:'e10', year:1911, date:'1911年10月10日', title:'辛亥革命（武昌起义）', icon:'🎉', unit:'第三单元', mid:'m3', desc:'武昌起义爆发，各省纷纷响应。辛亥革命推翻了清王朝反动统治，宣告中国两千多年君主专制制度终结，极大推动了中华民族的思想解放。' },
  { id:'e11', year:1915, date:'1915年', title:'新文化运动兴起', icon:'📰', unit:'第四单元', mid:'m4', desc:'陈独秀在上海创办《青年杂志》（后改名《新青年》），高举民主与科学两面大旗，掀起思想解放潮流，为五四运动起了思想宣传和铺垫作用。' },
  { id:'e12', year:1919, date:'1919年5月4日', title:'五四运动', icon:'📣', unit:'第四单元', mid:'m4', desc:'巴黎和会上中国外交失败引发五四运动。它是一场彻底反帝反封建的伟大爱国革命运动，是中国旧民主主义革命走向新民主主义革命的转折点（新民主主义革命开端）。' },
  { id:'e13', year:1921, date:'1921年7月', title:'中国共产党成立', icon:'🚩', unit:'第四单元', mid:'m4', desc:'中共一大在上海开幕，后转移到浙江嘉兴南湖游船。中国共产党的诞生是中国历史上开天辟地的大事变，中国革命的面貌焕然一新。' },
  { id:'e14', year:1924, date:'1924年1月', title:'国共第一次合作', icon:'🤝', unit:'第五单元', mid:'m5', desc:'国民党一大在广州召开，把旧三民主义发展为新三民主义，确定联俄、联共、扶助农工三大政策，标志国共两党第一次合作正式建立。' },
  { id:'e15', year:1927.6, date:'1927年8月1日', title:'南昌起义', icon:'💥', unit:'第五单元', mid:'m5', desc:'周恩来、贺龙、叶挺、朱德、刘伯承等领导南昌起义，打响武装反抗国民党反动派的第一枪，是中国共产党独立领导革命战争、创建人民军队和武装夺取政权的开端。' },
  { id:'e16', year:1927.9, date:'1927年10月', title:'井冈山革命根据地', icon:'⛰️', unit:'第五单元', mid:'m5', desc:'毛泽东率秋收起义部队到达井冈山，创建第一个农村革命根据地，开辟了“农村包围城市、武装夺取政权”的革命道路。' },
  { id:'e17', year:1931, date:'1931年9月18日', title:'九一八事变', icon:'💣', unit:'第六单元', mid:'m6', desc:'日军进攻沈阳北大营，制造九一八事变。由于蒋介石不抵抗政策，东北三省沦陷，中国人民的局部抗战开始。' },
  { id:'e18', year:1934, date:'1934年10月', title:'红军长征开始', icon:'🥾', unit:'第五单元', mid:'m5', desc:'第五次反“围剿”失利，中央红军被迫从江西瑞金出发开始长征，进行伟大的战略转移。' },
  { id:'e19', year:1935, date:'1935年1月', title:'遵义会议', icon:'🧭', unit:'第五单元', mid:'m5', desc:'遵义会议开始确立以毛泽东为主要代表的马克思主义正确路线在党中央的领导地位，挽救了党、挽救了红军、挽救了中国革命，是党的历史上生死攸关的转折点。' },
  { id:'e20', year:1936, date:'1936年12月12日', title:'西安事变', icon:'🕊️', unit:'第六单元', mid:'m6', desc:'张学良、杨虎城发动西安事变，中共派周恩来等赴西安调停，主张和平解决。西安事变和平解决，揭开了国共两党由内战到联合抗日的序幕，抗日民族统一战线初步形成。' },
  { id:'e21', year:1937, date:'1937年7月7日', title:'七七事变', icon:'🌉', unit:'第六单元', mid:'m6', desc:'日军炮轰卢沟桥，制造七七事变（卢沟桥事变），标志着中国全民族抗战的开始。1937年12月13日日军攻陷南京，制造了南京大屠杀。' },
  { id:'e22', year:1940, date:'1940年下半年', title:'百团大战', icon:'⚡', unit:'第六单元', mid:'m6', desc:'彭德怀指挥八路军发动百团大战，破袭日军交通线、拔除据点，是抗日战争中中国军队主动出击日军的最大规模战役。' },
  { id:'e23', year:1945, date:'1945年8月15日', title:'抗日战争胜利', icon:'🏆', unit:'第六单元', mid:'m6', desc:'1945年8月15日日本宣布无条件投降，9月2日正式签署投降书；10月25日台湾光复。抗日战争是中国近代以来第一次取得完全胜利的民族解放战争。' },
  { id:'e24', year:1946, date:'1946年6月', title:'全面内战爆发', icon:'⚔️', unit:'第七单元', mid:'m7', desc:'国民党军队20多万人进攻中原解放区，全面内战爆发。人民解放军在中共中央领导下，粉碎了国民党军队的全面进攻和重点进攻。' },
  { id:'e25', year:1948, date:'1948年9月', title:'三大战役开始', icon:'🎯', unit:'第七单元', mid:'m7', desc:'辽沈、淮海、平津三大战役从1948年9月进行到1949年1月，共歼灭和改编国民党军队150多万人，国民党军队主力基本被消灭。' },
  { id:'e26', year:1949, date:'1949年4月23日', title:'渡江战役·南京解放', icon:'🎊', unit:'第七单元', mid:'m7', desc:'1949年4月21日渡江战役开始，百万雄师横渡长江，4月23日解放南京，统治中国22年的国民党政权垮台。' }
];

/* ---------- 时空排序：4 组事件链 ---------- */
const HIST_ORDER_ROUNDS = [
  { title:'列强侵华与近代化探索', tip:'从鸦片战争到八国联军侵华，中国半殖民地化程度一步步加深；洋务运动开启了中国近代化的探索。',
    events:[
      { t:'鸦片战争爆发', y:1840, yr:'1840年' },
      { t:'第二次鸦片战争爆发', y:1856, yr:'1856年' },
      { t:'洋务运动开始', y:1861, yr:'19世纪60年代' },
      { t:'甲午中日战争爆发', y:1894, yr:'1894年' },
      { t:'戊戌变法', y:1898, yr:'1898年' },
      { t:'八国联军侵华', y:1900, yr:'1900年' }
    ] },
  { title:'革命与觉醒', tip:'新文化运动 → 五四运动 → 中共成立 → 国共合作 → 北伐 → 南昌起义，新民主主义革命兴起。',
    events:[
      { t:'新文化运动兴起', y:1915, yr:'1915年' },
      { t:'五四运动', y:1919, yr:'1919年' },
      { t:'中国共产党成立', y:1921, yr:'1921年' },
      { t:'国民党一大召开（国共合作）', y:1924, yr:'1924年' },
      { t:'北伐战争开始', y:1926, yr:'1926年' },
      { t:'南昌起义', y:1927.6, yr:'1927年8月' }
    ] },
  { title:'从局部抗战到全民族抗战', tip:'九一八事变（局部抗战开始）→ 长征 → 遵义会议 → 西安事变 → 七七事变（全民族抗战开始）→ 百团大战。',
    events:[
      { t:'九一八事变', y:1931, yr:'1931年' },
      { t:'红军长征开始', y:1934, yr:'1934年' },
      { t:'遵义会议', y:1935, yr:'1935年' },
      { t:'西安事变', y:1936, yr:'1936年' },
      { t:'七七事变', y:1937, yr:'1937年' },
      { t:'百团大战', y:1940, yr:'1940年' }
    ] },
  { title:'走向新中国', tip:'中共七大 → 重庆谈判 → 全面内战爆发 → 挺进大别山 → 三大战役 → 渡江战役，国民党政权垮台。',
    events:[
      { t:'中共七大召开', y:1945.4, yr:'1945年4月' },
      { t:'重庆谈判', y:1945.8, yr:'1945年8月' },
      { t:'全面内战爆发', y:1946, yr:'1946年' },
      { t:'挺进大别山', y:1947, yr:'1947年' },
      { t:'三大战役开始', y:1948.9, yr:'1948年9月' },
      { t:'渡江战役开始', y:1949.4, yr:'1949年4月' }
    ] }
];

/* ---------- 风云人物连线：4 轮 ---------- */
const HIST_MATCH_ROUNDS = [
  { title:'近代前期的探索者', tip:'林则徐、洪秀全、李鸿章、邓世昌、康有为、严复——面对民族危机，不同阶级、不同人物都在寻找救国之路。',
    pairs:[
      { p:'林则徐', d:'领导虎门销烟，显示中华民族反抗外来侵略的坚强意志' },
      { p:'洪秀全', d:'金田起义，领导太平天国运动' },
      { p:'李鸿章', d:'创办江南机器制造总局，洋务运动地方代表人物' },
      { p:'邓世昌', d:'黄海海战中率致远舰英勇作战，壮烈殉国' },
      { p:'康有为', d:'发起公车上书，领导戊戌变法' },
      { p:'严复', d:'翻译《天演论》，宣传“物竞天择”' }
    ] },
  { title:'革命与思想觉醒', tip:'孙中山领导辛亥革命；新文化运动高举民主与科学的旗帜，马克思主义开始在中国传播。',
    pairs:[
      { p:'孙中山', d:'创建中国同盟会，领导辛亥革命' },
      { p:'邹容', d:'撰写《革命军》，宣传民主革命思想' },
      { p:'陈独秀', d:'创办《青年杂志》，掀起新文化运动' },
      { p:'李大钊', d:'在中国率先传播马克思主义' },
      { p:'胡适', d:'发表《文学改良刍议》，主张用白话文代替文言文' },
      { p:'鲁迅', d:'创作《狂人日记》，揭露封建礼教吃人的本质' }
    ] },
  { title:'星火与长征', tip:'毛泽东开辟井冈山道路；红军长征中遵义会议是生死攸关的转折点；西安事变后抗日民族统一战线初步形成。',
    pairs:[
      { p:'毛泽东', d:'领导秋收起义，创建井冈山革命根据地' },
      { p:'周恩来', d:'参与领导南昌起义；西安事变中赴西安调停' },
      { p:'朱德', d:'与毛泽东井冈山会师，任中国工农红军第四军军长' },
      { p:'彭德怀', d:'指挥百团大战' },
      { p:'张学良', d:'与杨虎城发动西安事变' },
      { p:'杨靖宇', d:'东北抗日联军主要领导人之一' }
    ] },
  { title:'建设与决战', tip:'近代科技文化与人民解放战争中的杰出人物：京张铁路、侯氏制碱法、挺进大别山、北平和平解放……',
    pairs:[
      { p:'詹天佑', d:'主持修建京张铁路' },
      { p:'张謇', d:'提出“实业救国”，创办大生纱厂' },
      { p:'侯德榜', d:'发明“侯氏制碱法”' },
      { p:'刘伯承、邓小平', d:'率军挺进大别山，揭开战略进攻序幕' },
      { p:'傅作义', d:'接受和平改编，北平和平解放' },
      { p:'聂耳', d:'创作《义勇军进行曲》' }
    ] }
];

/* ---------- 自定义成就（在基础成就构建前注册） ---------- */
registerAchievement({ id:'tl_master', icon:'🕰️', name:'时空旅人', desc:'在时空长廊点亮 12 个历史事件', test:function(s){ return (s.timelineSeen || []).length >= 12; } });
registerAchievement({ id:'order_master', icon:'⏳', name:'时间大师', desc:'完成全部 4 组时空排序', test:function(s){ return (s.orderRounds || []).length >= HIST_ORDER_ROUNDS.length; } });
registerAchievement({ id:'match_master', icon:'🧩', name:'知人论世', desc:'完成全部 4 轮风云人物连线', test:function(s){ return (s.matchRounds || []).length >= HIST_MATCH_ROUNDS.length; } });

/* =====================================================================
   首页：时空长卷 SVG 地图 + 自定义模式按钮
   ===================================================================== */
const HIST_MAP_NODES = [
  { id:'m1', x:7, y:62, year:'1840' }, { id:'m2', x:19, y:34, year:'1860s' },
  { id:'m3', x:31, y:64, year:'1905' }, { id:'m4', x:43, y:32, year:'1915' },
  { id:'m5', x:55, y:62, year:'1924' }, { id:'m6', x:67, y:34, year:'1931' },
  { id:'m7', x:79, y:64, year:'1945' }, { id:'m8', x:91, y:30, year:'1949' }
];
function histSmoothPath(pts){
  if(!pts.length) return '';
  var d = 'M ' + pts[0].x + ' ' + pts[0].y;
  for(var i = 1; i < pts.length - 1; i++){
    var mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
    d += ' Q ' + pts[i].x + ' ' + pts[i].y + ' ' + mx + ' ' + my;
  }
  var last = pts[pts.length - 1];
  d += ' L ' + last.x + ' ' + last.y;
  return d;
}
function histMapSvg(road){
  var stars = [[52,48,1.8],[128,76,1.2],[212,40,1.8],[296,88,1.1],[372,52,1.5],[456,84,1.2],[540,38,1.8],[618,80,1.2],[702,44,1.6],[766,92,1.2],[842,42,1.6],[88,112,1.1]].map(function(s){
    return '<circle cx="' + s[0] + '" cy="' + s[1] + '" r="' + s[2] + '" fill="#fff"/>';
  }).join('');
  return '<svg viewBox="0 0 1000 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="中国近代史时空长卷地图">' +
    '<defs>' +
      '<linearGradient id="hmSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1026"/><stop offset=".55" stop-color="#1c1730"/><stop offset="1" stop-color="#3a2415"/></linearGradient>' +
      '<radialGradient id="hmSun" cx=".4" cy=".4"><stop offset="0" stop-color="#fff3c4"/><stop offset=".6" stop-color="#fbbf24"/><stop offset="1" stop-color="#ea580c"/></radialGradient>' +
      '<linearGradient id="hmRoad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f59e0b"/><stop offset=".6" stop-color="#fbbf24"/><stop offset="1" stop-color="#ef4444"/></linearGradient>' +
      '<filter id="hmGlow"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
    '</defs>' +
    '<rect width="1000" height="400" fill="url(#hmSky)"/>' +
    '<g opacity=".7">' + stars + '</g>' +
    '<circle cx="905" cy="84" r="42" fill="url(#hmSun)" filter="url(#hmGlow)" opacity=".95"/>' +
    '<path d="M0 250 L90 170 L170 230 L260 140 L360 236 L470 160 L580 240 L690 150 L800 238 L900 180 L1000 250 L1000 400 L0 400 Z" fill="#17162b" opacity=".82"/>' +
    '<path d="M0 292 C140 252 240 312 380 282 C520 252 620 322 760 284 C870 252 930 278 1000 264 L1000 400 L0 400 Z" fill="#221e2e" opacity=".94"/>' +
    '<path d="M0 342 C180 312 320 362 500 332 C680 302 820 358 1000 328 L1000 400 L0 400 Z" fill="#14100e"/>' +
    '<path d="M20 272 L60 260 L60 252 L74 252 L74 262 L110 250 L110 242 L124 242 L124 252 L170 238 L170 230 L184 230 L184 240 L240 224" fill="none" stroke="#c9a36b" stroke-width="5" opacity=".32" stroke-linejoin="round"/>' +
    '<path d="' + road + '" fill="none" stroke="url(#hmRoad)" stroke-width="15" stroke-linecap="round" opacity=".22" filter="url(#hmGlow)"/>' +
    '<path d="' + road + '" fill="none" stroke="url(#hmRoad)" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="3 12" opacity=".95"/>' +
    '<g transform="translate(938,266)"><line x1="0" y1="0" x2="0" y2="-58" stroke="#e5c07b" stroke-width="3"/><path d="M0 -56 L38 -46 L0 -34 Z" fill="#e03131"/><circle cx="11" cy="-47" r="4" fill="#fde047"/></g>' +
    '<text x="24" y="34" fill="#fde68a" font-size="15" font-weight="800" opacity=".9">1840 · 鸦片战争</text>' +
    '<text x="976" y="34" text-anchor="end" fill="#fca5a5" font-size="15" font-weight="800" opacity=".9">1949 · 新中国曙光</text>' +
    '</svg>';
}
function ensureHistoryMap(){
  var grid = document.getElementById('missionGrid');
  if(!grid) return;
  var map = document.getElementById('histMap');
  if(!map){
    map = document.createElement('div');
    map.id = 'histMap'; map.className = 'hist-map';
    grid.parentNode.insertBefore(map, grid);
    var sub = document.createElement('div');
    sub.className = 'hist-subhead'; sub.id = 'histSub';
    sub.innerHTML = '📌 关卡列表 <span class="muted small">（也可以点地图上的年份地标）</span>';
    grid.parentNode.insertBefore(sub, grid);
  }
  var pts = [{ x:34, y:330 }].concat(HIST_MAP_NODES.map(function(n){ return { x:n.x * 10, y:n.y * 4 }; }));
  var road = histSmoothPath(pts);
  map.innerHTML = '<div class="hist-svg">' + histMapSvg(road) + '</div>' +
    '<div class="hist-markers" id="histMarkers"></div>' +
    '<div class="hist-caption">👆 沿着时间线从左到右闯关 · 1949 年迎来新中国的曙光！</div>';
  var box = document.getElementById('histMarkers');
  box.innerHTML = HIST_MAP_NODES.map(function(n, i){
    var m = MISSIONS.find(function(x){ return x.id === n.id; }) || { name:'', icon:'📘', color:'#fbbf24', desc:'' };
    var locked = (i + 1) > S.unlocked;
    var b = S.best[m.id];
    var stars = b ? ('★'.repeat(b.stars) + '<span class="off">' + '★'.repeat(3 - b.stars) + '</span>') : '<span class="off">★★★</span>';
    var cur = (!locked && !b) ? ' current' : '';
    return '<button class="h-node' + (locked ? ' locked' : '') + (b ? ' done' : '') + cur + '" data-mid="' + m.id + '" style="left:' + n.x + '%;top:' + n.y + '%;--c:' + (m.color || '#fbbf24') + '" title="' + esc(m.name) + '：' + esc(m.desc || '') + '">' +
      '<span class="h-year">' + n.year + '</span>' +
      '<span class="h-dot">' + (locked ? '🔒' : (m.icon || '📘')) + '</span>' +
      '<span class="h-label">0' + (i + 1) + ' ' + esc(m.name) + '</span>' +
      '<span class="h-stars">' + stars + '</span></button>';
  }).join('');
  box.querySelectorAll('.h-node').forEach(function(el){
    el.onclick = function(){
      ac();
      if(el.classList.contains('locked')){ toast('先完成上一关，才能解锁这个历史地点哦'); return; }
      sfx('click');
      startMission(el.getAttribute('data-mid'));
    };
  });
}
function addCustomModeButtons(){
  var rail = document.getElementById('modeRail');
  if(!rail) return;
  rail.hidden = false;
  var seen = (S.timelineSeen || []).length;
  var or = (S.orderRounds || []).length;
  var mr = (S.matchRounds || []).length;
  rail.insertAdjacentHTML('beforeend',
    '<button class="mode-btn" id="btnTimeline" style="--mc:rgba(234,179,8,.28)"><span class="mode-ic">🕰️</span>' +
      '<span class="mode-tx"><b>时空长廊</b><span>点亮时间轴上的事件，穿越 1840—1949</span></span>' +
      '<span class="mode-arrow">' + (seen >= HIST_EVENTS.length ? '点亮 ✓' : seen + '/' + HIST_EVENTS.length + ' →') + '</span></button>' +
    '<button class="mode-btn" id="btnOrder" style="--mc:rgba(249,115,22,.26)"><span class="mode-ic">📜</span>' +
      '<span class="mode-tx"><b>时空排序</b><span>把打乱的历史事件按时间先后排好队</span></span>' +
      '<span class="mode-arrow">' + (or >= HIST_ORDER_ROUNDS.length ? '完成 ✓' : or + '/' + HIST_ORDER_ROUNDS.length + ' →') + '</span></button>' +
    '<button class="mode-btn" id="btnMatch" style="--mc:rgba(239,68,68,.24)"><span class="mode-ic">🧑</span>' +
      '<span class="mode-tx"><b>风云人物连线</b><span>把历史人物和他们的贡献配成一对</span></span>' +
      '<span class="mode-arrow">' + (mr >= HIST_MATCH_ROUNDS.length ? '完成 ✓' : mr + '/' + HIST_MATCH_ROUNDS.length + ' →') + '</span></button>'
  );
  document.getElementById('btnTimeline').onclick = function(){ ac(); sfx('click'); openTimeline(); };
  document.getElementById('btnOrder').onclick = function(){ ac(); sfx('click'); openOrder(); };
  document.getElementById('btnMatch').onclick = function(){ ac(); sfx('click'); openMatch(); };
}
/* 包装首页渲染，确保每次首页刷新都重新绘制地图与按钮 */
var __histBaseRenderHome = renderHome;
renderHome = function(){
  __histBaseRenderHome();
  if(typeof S === 'undefined' || !S) return;
  addCustomModeButtons();
  ensureHistoryMap();
};

/* =====================================================================
   互动一：时空长廊
   ===================================================================== */
var tlSelected = null;
function tlX(year){ return 52 + (year - 1839) / (1949 - 1839) * 1096; }
function renderTimeline(){
  var box = document.getElementById('tlSvg');
  if(!box) return;
  var axisY = 142;
  var seen = S.timelineSeen || [];
  var laneY = { 0:62, 1:94, 2:188, 3:220 };
  var laneOrder = [1, 2, 0, 3];
  var lastX = { 0:-999, 1:-999, 2:-999, 3:-999 };
  var placed = [];
  HIST_EVENTS.slice().sort(function(a, b){ return a.year - b.year; }).forEach(function(ev){
    var x = tlX(ev.year);
    var lane = laneOrder.find(function(l){ return x - lastX[l] >= 46; });
    if(lane === undefined) lane = 3;
    lastX[lane] = x;
    placed.push({ ev:ev, x:x, y:laneY[lane] });
  });
  var xStart = tlX(1839), x1919 = tlX(1919), xEnd = tlX(1949);
  var svg = '<svg viewBox="0 0 1180 268" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="中国近代史时空长廊">';
  svg += '<defs><linearGradient id="tlBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a130c"/><stop offset="1" stop-color="#0c0a08"/></linearGradient></defs>';
  svg += '<rect width="1180" height="268" fill="url(#tlBg)"/>';
  svg += '<rect x="' + xStart + '" y="40" width="' + (x1919 - xStart) + '" height="196" fill="rgba(251,191,36,.06)"/>';
  svg += '<rect x="' + x1919 + '" y="40" width="' + (xEnd - x1919) + '" height="196" fill="rgba(239,68,68,.07)"/>';
  svg += '<text x="' + ((xStart + x1919) / 2) + '" y="28" text-anchor="middle" fill="#fde68a" font-size="13" font-weight="700">旧民主主义革命时期（1840—1919）</text>';
  svg += '<text x="' + ((x1919 + xEnd) / 2) + '" y="28" text-anchor="middle" fill="#fca5a5" font-size="13" font-weight="700">新民主主义革命时期（1919—1949）</text>';
  svg += '<line x1="40" y1="' + axisY + '" x2="1158" y2="' + axisY + '" stroke="#d6b06b" stroke-width="3" stroke-linecap="round"/>';
  svg += '<path d="M1150 ' + (axisY - 6) + ' L1164 ' + axisY + ' L1150 ' + (axisY + 6) + ' Z" fill="#d6b06b"/>';
  [1840, 1860, 1880, 1900, 1920, 1940, 1949].forEach(function(yr){
    var x = tlX(yr);
    svg += '<line x1="' + x + '" y1="' + (axisY - 5) + '" x2="' + x + '" y2="' + (axisY + 5) + '" stroke="#d6b06b" stroke-width="1.6"/>';
    svg += '<text x="' + x + '" y="' + (axisY + 21) + '" text-anchor="middle" fill="#b9a98a" font-size="11" font-family="Bahnschrift,Consolas,monospace">' + yr + '</text>';
  });
  placed.forEach(function(p){
    var ev = p.ev, on = seen.indexOf(ev.id) >= 0, sel = tlSelected === ev.id;
    svg += '<line x1="' + p.x + '" y1="' + axisY + '" x2="' + p.x + '" y2="' + p.y + '" stroke="' + (on ? 'rgba(163,230,53,.5)' : 'rgba(251,191,36,.35)') + '" stroke-width="1.3"/>';
    svg += '<g class="tl-event" data-id="' + ev.id + '" tabindex="0" role="button" aria-label="' + esc(ev.date + ' ' + ev.title) + '">';
    svg += '<title>' + esc(ev.date + ' · ' + ev.title) + '</title>';
    svg += '<circle cx="' + p.x + '" cy="' + p.y + '" r="13.5" fill="' + (on ? '#1d3a16' : '#1a130b') + '" stroke="' + (sel ? '#ffffff' : (on ? '#a3e635' : '#fbbf24')) + '" stroke-width="' + (sel ? '2.8' : '2') + '"/>';
    svg += '<text x="' + p.x + '" y="' + (p.y + 4.5) + '" text-anchor="middle" font-size="13">' + ev.icon + '</text>';
    svg += '</g>';
  });
  svg += '</svg>';
  box.innerHTML = svg;
  var cnt = document.getElementById('tlCount');
  if(cnt) cnt.textContent = seen.length;
  box.querySelectorAll('.tl-event').forEach(function(g){
    g.addEventListener('click', function(){ showTimelineEvent(g.getAttribute('data-id')); });
  });
}
function renderTimelineDetail(ev){
  var box = document.getElementById('tlDetail');
  if(!box) return;
  if(!ev){
    box.innerHTML = '<div class="tl-empty">👆 点一点时间轴上发光的圆点，看看那一年发生了什么。<br>每点亮一个新事件 <b>+2 XP</b>，点亮 12 个事件可解锁成就「时空旅人」。</div>';
    return;
  }
  var era = ev.year >= 1919 ? '新民主主义革命时期' : '旧民主主义革命时期';
  box.innerHTML = '<div class="tl-d-head"><span class="tl-d-year">' + esc(ev.date) + '</span><h3>' + ev.icon + ' ' + esc(ev.title) + '</h3><span class="pill">' + esc(era) + '</span></div>' +
    '<p>' + esc(ev.desc) + '</p>' +
    '<div class="tl-unit">关联单元：' + esc(ev.unit) + '</div>' +
    '<div class="tl-nav"><button class="btn sm ghost" id="tlRandom">🎲 随机穿越一个事件</button><button class="btn sm" id="tlToUnit">去对应关卡闯关 →</button></div>';
  document.getElementById('tlRandom').onclick = function(){
    sfx('click');
    var pick = HIST_EVENTS[Math.floor(Math.random() * HIST_EVENTS.length)];
    showTimelineEvent(pick.id);
  };
  document.getElementById('tlToUnit').onclick = function(){
    sfx('click');
    if(ev.mid) startMission(ev.mid);
  };
}
function showTimelineEvent(id){
  var ev = HIST_EVENTS.find(function(e){ return e.id === id; });
  if(!ev) return;
  tlSelected = id;
  if(!Array.isArray(S.timelineSeen)) S.timelineSeen = [];
  if(S.timelineSeen.indexOf(id) < 0){
    S.timelineSeen.push(id);
    saveState();
    awardXp(2);
    var nw = checkAchievements();
    saveState();
    sfx('right');
    if(nw.length) setTimeout(function(){ toast('🏅 解锁成就：' + nw.map(function(a){ return a.icon + a.name; }).join('、')); }, 350);
  } else {
    sfx('click');
  }
  renderTimeline();
  renderTimelineDetail(ev);
}
function openTimeline(){
  try{ speechSynthesis.cancel(); }catch(e){}
  tlSelected = null;
  showScreen('screen-timeline');
  renderTimeline();
  renderTimelineDetail(null);
}

/* =====================================================================
   互动二：时空排序
   ===================================================================== */
var orderState = { round:0, placed:[], order:[], mistakes:0, hint:'', hintType:'' };
function orderSortedIdx(r){
  var evs = HIST_ORDER_ROUNDS[r].events;
  return evs.map(function(_, i){ return i; }).sort(function(a, b){ return evs[a].y - evs[b].y; });
}
function startOrderRound(r){
  orderState = {
    round:r, placed:[],
    order: shuffle(HIST_ORDER_ROUNDS[r].events.map(function(_, i){ return i; })),
    mistakes:0, hint:'', hintType:''
  };
  renderOrder();
}
function openOrder(){
  try{ speechSynthesis.cancel(); }catch(e){}
  var done = S.orderRounds || [], start = 0;
  for(var i = 0; i < HIST_ORDER_ROUNDS.length; i++){
    if(done.indexOf(i) < 0){ start = i; break; }
  }
  showScreen('screen-order');
  startOrderRound(start);
}
function renderOrder(){
  var box = document.getElementById('orderBody');
  if(!box) return;
  var r = orderState.round, rd = HIST_ORDER_ROUNDS[r], evs = rd.events, n = evs.length;
  var doneRounds = S.orderRounds || [];
  var complete = orderState.placed.length === n;
  var html = '<div class="game-head"><span class="pill">第 ' + (r + 1) + ' / ' + HIST_ORDER_ROUNDS.length + ' 组</span><h3>' + esc(rd.title) + '</h3><span class="muted small">按时间先后依次点击下方事件卡片</span></div>';
  html += '<div class="round-pills">' + HIST_ORDER_ROUNDS.map(function(x, i){
    return '<button class="round-pill' + (i === r ? ' on' : '') + (doneRounds.indexOf(i) >= 0 ? ' done' : '') + '" data-ri="' + i + '">第 ' + (i + 1) + ' 组' + (doneRounds.indexOf(i) >= 0 ? ' ✓' : '') + '</button>';
  }).join('') + '</div>';
  html += '<div class="order-slots">';
  for(var s = 0; s < n; s++){
    var idx = orderState.placed[s];
    if(idx !== undefined){
      html += '<div class="order-slot filled"><span class="os-n">' + (s + 1) + '</span><div class="os-t"><div class="os-name">' + esc(evs[idx].t) + '</div><div class="os-year">' + esc(evs[idx].yr) + '</div></div></div>';
    } else {
      html += '<div class="order-slot"><span class="os-n">' + (s + 1) + '</span><div class="os-t"><div class="os-name" style="color:#7d705d;font-weight:600">第 ' + (s + 1) + ' 个事件</div></div></div>';
    }
  }
  html += '</div>';
  html += '<div class="order-bank">' + orderState.order.filter(function(i){ return orderState.placed.indexOf(i) < 0; }).map(function(i){
    return '<button class="order-card-btn" data-ei="' + i + '">' + esc(evs[i].t) + '</button>';
  }).join('') + '</div>';
  if(complete){
    var allDone = doneRounds.length >= HIST_ORDER_ROUNDS.length;
    html += '<div class="game-done"><div style="font-size:34px">' + (r === HIST_ORDER_ROUNDS.length - 1 ? '🏆' : '🎉') + '</div>' +
      '<h4>' + (allDone ? '4 组全部排对！你就是时间大师！' : '第 ' + (r + 1) + ' 组全部排对！') + '</h4>' +
      '<p>' + esc(rd.tip) + '</p><div class="row" style="justify-content:center;flex-wrap:wrap">' +
      (r < HIST_ORDER_ROUNDS.length - 1 ? '<button class="btn sm gold" id="orderNext">下一组 →</button>' : '') +
      '<button class="btn sm ghost" id="orderAgain">🔁 再玩一次</button></div></div>';
  } else {
    html += '<div class="order-msg ' + (orderState.hintType || '') + '" id="orderMsg">' + (orderState.hint || '💡 提示：按事件发生的先后顺序点击。') + '</div>';
    html += '<div class="game-actions"><button class="btn sm ghost" id="orderReset">🔄 重新打乱本组</button><button class="btn sm ghost" id="orderBackHome">🏠 返回首页</button></div>';
  }
  html += '<div class="order-msg muted small" style="margin-top:6px">已排对 ' + orderState.placed.length + ' / ' + n + '　本组失误 ' + orderState.mistakes + ' 次</div>';
  box.innerHTML = html;
  box.querySelectorAll('.round-pill').forEach(function(b){
    b.onclick = function(){ sfx('click'); startOrderRound(parseInt(b.getAttribute('data-ri'), 10)); };
  });
  box.querySelectorAll('.order-card-btn').forEach(function(b){
    b.onclick = function(){
      var i = parseInt(b.getAttribute('data-ei'), 10), evs2 = HIST_ORDER_ROUNDS[orderState.round].events;
      var sorted = orderSortedIdx(orderState.round);
      var expected = sorted[orderState.placed.length];
      if(i === expected){
        sfx('right');
        orderState.placed.push(i);
        orderState.hint = ''; orderState.hintType = '';
        if(orderState.placed.length === evs2.length) markRoundDone('orderRounds', orderState.round, HIST_ORDER_ROUNDS.length);
        renderOrder();
      } else {
        orderState.mistakes++;
        sfx('wrong');
        b.classList.add('bad');
        setTimeout(function(){ b.classList.remove('bad'); }, 380);
        var y = evs2[expected].y, decade = Math.floor(y / 10) * 10;
        orderState.hint = '✖ 顺序不对哦。提示：下一个事件发生在 ' + decade + ' 年代，再想一想～';
        orderState.hintType = 'bad';
        var msg = document.getElementById('orderMsg');
        if(msg){ msg.textContent = orderState.hint; msg.className = 'order-msg bad'; }
      }
    };
  });
  var nx = document.getElementById('orderNext');
  if(nx) nx.onclick = function(){ sfx('click'); startOrderRound(r + 1); };
  var ag = document.getElementById('orderAgain');
  if(ag) ag.onclick = function(){ sfx('click'); startOrderRound(0); };
  var rs = document.getElementById('orderReset');
  if(rs) rs.onclick = function(){ sfx('click'); startOrderRound(r); };
  var bh = document.getElementById('orderBackHome');
  if(bh) bh.onclick = function(){ sfx('click'); showScreen('home'); renderHome(); };
}

/* =====================================================================
   互动三：风云人物连线
   ===================================================================== */
var matchState = { round:0, selP:null, matched:[], pOrder:[], dOrder:[], mistakes:0 };
function startMatchRound(r){
  var idxs = HIST_MATCH_ROUNDS[r].pairs.map(function(_, i){ return i; });
  matchState = { round:r, selP:null, matched:[], pOrder:shuffle(idxs), dOrder:shuffle(idxs), mistakes:0 };
  renderMatch();
}
function openMatch(){
  try{ speechSynthesis.cancel(); }catch(e){}
  var done = S.matchRounds || [], start = 0;
  for(var i = 0; i < HIST_MATCH_ROUNDS.length; i++){
    if(done.indexOf(i) < 0){ start = i; break; }
  }
  showScreen('screen-match');
  startMatchRound(start);
}
function renderMatch(){
  var box = document.getElementById('matchBody');
  if(!box) return;
  var r = matchState.round, rd = HIST_MATCH_ROUNDS[r], pairs = rd.pairs, n = pairs.length;
  var doneRounds = S.matchRounds || [];
  var complete = matchState.matched.length === n;
  var html = '<div class="game-head"><span class="pill">第 ' + (r + 1) + ' / ' + HIST_MATCH_ROUNDS.length + ' 轮</span><h3>' + esc(rd.title) + '</h3><span class="muted small">先点左边人物，再点右边事迹</span></div>';
  html += '<div class="round-pills">' + HIST_MATCH_ROUNDS.map(function(x, i){
    return '<button class="round-pill' + (i === r ? ' on' : '') + (doneRounds.indexOf(i) >= 0 ? ' done' : '') + '" data-ri="' + i + '">第 ' + (i + 1) + ' 轮' + (doneRounds.indexOf(i) >= 0 ? ' ✓' : '') + '</button>';
  }).join('') + '</div>';
  html += '<div class="match-cols"><div class="match-col"><h4>🧑 历史人物</h4>' + matchState.pOrder.map(function(i){
    var done = matchState.matched.indexOf(i) >= 0;
    return '<button class="match-item' + (done ? ' done' : '') + (matchState.selP === i ? ' sel' : '') + '" data-pi="' + i + '"' + (done ? ' disabled' : '') + '>' + esc(pairs[i].p) + '</button>';
  }).join('') + '</div><div class="match-col"><h4>📜 事迹 / 贡献</h4>' + matchState.dOrder.map(function(i){
    var done = matchState.matched.indexOf(i) >= 0;
    return '<button class="match-item' + (done ? ' done' : '') + '" data-di="' + i + '"' + (done ? ' disabled' : '') + '>' + esc(pairs[i].d) + '</button>';
  }).join('') + '</div></div>';
  if(complete){
    var allDone = doneRounds.length >= HIST_MATCH_ROUNDS.length;
    html += '<div class="game-done"><div style="font-size:34px">' + (r === HIST_MATCH_ROUNDS.length - 1 ? '🏆' : '🎉') + '</div>' +
      '<h4>' + (allDone ? '4 轮全部完成！知人论世小达人！' : '第 ' + (r + 1) + ' 轮全部配对成功！') + '</h4>' +
      '<p>' + esc(rd.tip) + '</p><div class="row" style="justify-content:center;flex-wrap:wrap">' +
      (r < HIST_MATCH_ROUNDS.length - 1 ? '<button class="btn sm gold" id="matchNext">下一轮 →</button>' : '') +
      '<button class="btn sm ghost" id="matchAgain">🔁 再玩一次</button></div></div>';
  } else {
    html += '<div class="order-msg" id="matchMsg">' + (matchState.selP !== null ? '已选中「' + esc(pairs[matchState.selP].p) + '」，请点击他/她的事迹。' : '💡 点一个人物，再点对应的贡献。') + '</div>';
    html += '<div class="game-actions"><button class="btn sm ghost" id="matchReset">🔄 重新打乱本轮</button><button class="btn sm ghost" id="matchBackHome">🏠 返回首页</button></div>';
  }
  html += '<div class="order-msg muted small" style="margin-top:6px">已配对 ' + matchState.matched.length + ' / ' + n + ' 对　本轮失误 ' + matchState.mistakes + ' 次</div>';
  box.innerHTML = html;
  box.querySelectorAll('.round-pill').forEach(function(b){
    b.onclick = function(){ sfx('click'); startMatchRound(parseInt(b.getAttribute('data-ri'), 10)); };
  });
  box.querySelectorAll('.match-item[data-pi]').forEach(function(b){
    b.onclick = function(){
      if(b.disabled) return;
      sfx('click');
      var i = parseInt(b.getAttribute('data-pi'), 10);
      matchState.selP = (matchState.selP === i ? null : i);
      renderMatch();
    };
  });
  box.querySelectorAll('.match-item[data-di]').forEach(function(b){
    b.onclick = function(){
      if(b.disabled) return;
      var j = parseInt(b.getAttribute('data-di'), 10);
      if(matchState.selP === null){ toast('先点左边的人物，再点右边的事迹哦'); return; }
      if(j === matchState.selP){
        sfx('right');
        matchState.matched.push(j);
        matchState.selP = null;
        if(matchState.matched.length === n) markRoundDone('matchRounds', r, HIST_MATCH_ROUNDS.length);
        renderMatch();
      } else {
        matchState.mistakes++;
        sfx('wrong');
        var pBtn = box.querySelector('.match-item[data-pi="' + matchState.selP + '"]');
        if(pBtn) pBtn.classList.add('bad');
        b.classList.add('bad');
        var msg = document.getElementById('matchMsg');
        if(msg){ msg.textContent = '✖ 不是一对哦，再想一想～'; msg.className = 'order-msg bad'; }
        setTimeout(function(){ matchState.selP = null; renderMatch(); }, 430);
      }
    };
  });
  var nx = document.getElementById('matchNext');
  if(nx) nx.onclick = function(){ sfx('click'); startMatchRound(r + 1); };
  var ag = document.getElementById('matchAgain');
  if(ag) ag.onclick = function(){ sfx('click'); startMatchRound(0); };
  var rs = document.getElementById('matchReset');
  if(rs) rs.onclick = function(){ sfx('click'); startMatchRound(r); };
  var bh = document.getElementById('matchBackHome');
  if(bh) bh.onclick = function(){ sfx('click'); showScreen('home'); renderHome(); };
}

/* ---------- 轮次完成记录：+8 XP/组，全部完成额外 +20 XP ---------- */
function markRoundDone(key, roundIndex, totalRounds){
  if(!Array.isArray(S[key])) S[key] = [];
  var isNew = S[key].indexOf(roundIndex) < 0;
  if(isNew){
    S[key].push(roundIndex);
    saveState();
    awardXp(8);
    if(S[key].length >= totalRounds && !S[key + 'Bonus']){
      S[key + 'Bonus'] = true;
      saveState();
      awardXp(20);
      toast('🎉 全部完成！额外 +20 XP');
    }
    var nw = checkAchievements();
    saveState();
    if(nw.length) setTimeout(function(){ toast('🏅 解锁成就：' + nw.map(function(a){ return a.icon + a.name; }).join('、')); }, 520);
  }
  return isNew;
}

/* ---------- 返回按钮绑定 ---------- */
(function bindHistoryBack(){
  function back(id){
    var el = document.getElementById(id);
    if(el) el.onclick = function(){ sfx('click'); try{ speechSynthesis.cancel(); }catch(e){} showScreen('home'); renderHome(); };
  }
  back('tlBack'); back('orderBack'); back('matchBack');
})();
