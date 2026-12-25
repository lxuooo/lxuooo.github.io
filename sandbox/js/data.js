/* 《沙盘战争》静态数据：国家、地名、兵种、编制模板、建筑、地形、图层默认设置 */
window.SW = window.SW || {};
(function (SW) {
  'use strict';

  SW.WORLD_W = 2600;
  SW.WORLD_H = 2200;

  SW.formatTroops = function (n) {
    n = Math.max(0, Math.round(n || 0));
    if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
    return String(n);
  };

  SW.COUNTRIES = [
    {
      id: 'canglan', name: '苍澜共和国', short: '苍澜', adj: '苍澜军',
      color: '#49719f', dark: '#294a70', light: '#8aafd2', ink: '#16273a',
      flag: { field: '#3c6496', stripe: '#d9c58f', emblem: '#f0e6c8', style: 'stripe-v' },
      leader: '大总统', capitalHint: [1180, 860],
      desc: '据有华东、中原与江汉的工业共和国，钢铁与机械厂林立，财政与兵工俱佳。',
      bonus: '建筑费用 -8%，装配率 +5%',
      mods: { buildCost: 0.92, armament: 5 }
    },
    {
      id: 'beiyuan', name: '北原联邦', short: '北原', adj: '北原军',
      color: '#9d403a', dark: '#5d2320', light: '#d08277', ink: '#33110f',
      flag: { field: '#8f332e', stripe: '#e6dcc2', emblem: '#e6dcc2', style: 'stripe-v' },
      leader: '联邦执政', capitalHint: [1420, 470],
      desc: '据守东北、华北与内蒙古的北方联邦，矿场与坚固要塞众多，民风剽悍。',
      bonus: '防御 +10%，装配率 +3%',
      mods: { defense: 0.10, armament: 3 }
    },
    {
      id: 'donglan', name: '东岚王国', short: '东岚', adj: '东岚军',
      color: '#517c4d', dark: '#2e4d2b', light: '#93b78e', ink: '#142412',
      flag: { field: '#3f6a3b', stripe: '#e8d48e', emblem: '#e8d48e', style: 'stripe-h' },
      leader: '国王', capitalHint: [2070, 800],
      desc: '坐拥华南、东南与云贵的水乡王国，人口稠密、商埠繁荣，财政宽裕。',
      bonus: '人口增长 +20%，税收 +8%',
      mods: { popGrowth: 0.20, tax: 0.08 }
    },
    {
      id: 'ximu', name: '西漠汗国', short: '西漠', adj: '西漠军',
      color: '#a57e3f', dark: '#6a4d20', light: '#d6b47f', ink: '#3b2a10',
      flag: { field: '#967335', stripe: '#2f2b24', emblem: '#efe1b8', style: 'triangle' },
      leader: '大汗', capitalHint: [790, 1140],
      desc: '统辖西北与西南高原的汗国，幅员辽阔、地形险要，民风坚忍。',
      bonus: '进攻 +8%，防御 +5%',
      mods: { attack: 0.08, defense: 0.05 }
    }
  ];

  SW.countryById = function (id) {
    return SW.COUNTRIES.find(c => c.id === id) || null;
  };

  SW.NEUTRAL = { id: 'neutral', name: '无主之地', short: '无主', adj: '地方民团', color: '#6e685a', dark: '#423e34', light: '#9d9684', ink: '#26231d' };
  SW.REBEL = { id: 'rebel', name: '民变军', short: '民变', adj: '民变军', color: '#7a5140', dark: '#4a2c22', light: '#b08a78', ink: '#2b1913' };
  SW.countryMeta = function (id) {
    return SW.countryById(id) || (id === 'neutral' ? SW.NEUTRAL : id === 'rebel' ? SW.REBEL : SW.NEUTRAL);
  };

  SW.PROVINCE_NAMES = [
    '云州', '澜州', '青州', '白州', '石州', '松州', '鹤州', '安州', '宁州', '靖州',
    '定州', '远州', '平州', '阳州', '陵州', '淮州', '江州', '河州', '关州', '岭州',
    '原州', '朔州', '代州', '燕州', '赵州', '魏州', '韩州', '楚州', '秦州', '陇州',
    '凉州', '甘州', '肃州', '沙州', '瓜州', '伊州', '庭州', '西州', '越州', '明州',
    '台州', '温州', '福州', '泉州', '漳州', '潮州', '惠州', '端州', '梧州', '桂州',
    '邕州', '柳州', '象州', '融州', '宜州', '黔州', '辰州', '锦州', '叙州', '泸州',
    '嘉州', '眉州', '蜀州', '汉州', '绵州', '梓州', '遂州', '果州', '阆州', '巴州',
    '蓬州', '渠州', '通州', '开州', '万州', '忠州', '涪州', '渝州', '合州', '昌州',
    '荣州', '资州', '简州', '普州', '壁州', '集州', '洋州', '兴州', '成州', '凤州'
  ];

  SW.CITY_SUFFIX = ['城', '府', '关', '镇', '港', '驿'];
  SW.VILLAGE_NAMES = [
    '青禾村', '柳溪村', '桃坪村', '石桥村', '沙河村', '稻香村', '松林村', '杏花村',
    '白鹭村', '渔湾村', '竹山村', '黄泥村', '双井村', '马场村', '望江村', '李家坳',
    '陈家湾', '麦田村', '荷塘村', '枫树村', '黑水村', '石门村', '三岔村', '新桥村',
    '老营村', '野狐岭', '落雁坡', '晒谷坪', '打铁铺', '板桥集'
  ];

  SW.TERRAIN = {
    plain:    { id: 'plain',    name: '平原', defense: 0.00,  eco: 1.00, move: 1.00, color: '#7d8455', dark: '#4d5234' },
    paddy:    { id: 'paddy',    name: '水田', defense: -0.05, eco: 1.08, move: 0.92, color: '#7f8d58', dark: '#4f5a36' },
    forest:   { id: 'forest',   name: '林地', defense: 0.15,  eco: 0.90, move: 0.75, color: '#596b45', dark: '#344226' },
    hill:     { id: 'hill',     name: '丘陵', defense: 0.20,  eco: 0.95, move: 0.80, color: '#857b58', dark: '#514a33' },
    mountain: { id: 'mountain', name: '山地', defense: 0.35,  eco: 0.75, move: 0.60, color: '#7a7263', dark: '#49443b' },
    desert:   { id: 'desert',   name: '荒漠', defense: 0.00,  eco: 0.70, move: 0.95, color: '#a08c5f', dark: '#65583a' },
    steppe:   { id: 'steppe',   name: '草原', defense: -0.05, eco: 0.85, move: 1.15, color: '#8a8a52', dark: '#575734' }
  };

  SW.UNIT_TYPES = {
    infantry:  { id: 'infantry',  name: '步兵',   short: '步', power: 1.00, speed: 1.00, cost: 4,  upkeep: 0.04, squadSize: 6, sprite: 'soldier' },
    tank:      { id: 'tank',      name: '坦克',   short: '坦', power: 2.30, speed: 1.35, cost: 22, upkeep: 0.30, squadSize: 3, sprite: 'tank' },
    artillery: { id: 'artillery', name: '火炮',   short: '炮', power: 1.60, speed: 0.80, cost: 14, upkeep: 0.22, squadSize: 3, sprite: 'artillery' },
    aa:        { id: 'aa',        name: '防空兵', short: '防', power: 0.80, speed: 0.90, cost: 10, upkeep: 0.14, squadSize: 3, sprite: 'aa' }
  };

  SW.UNIT_LIST = ['infantry', 'tank', 'artillery', 'aa'];

  SW.TEMPLATES = [
    {
      id: 'inf', name: '步兵师', desc: '标准合成步兵师，攻守均衡，造价适中。',
      squads: { infantry: 22, artillery: 4, tank: 2, aa: 4 }
    },
    {
      id: 'armor', name: '装甲师', desc: '集中坦克突击，机动快、突击力强，但耗费高昂。',
      squads: { infantry: 14, artillery: 4, tank: 10, aa: 4 }
    },
    {
      id: 'fire', name: '火力师', desc: '重炮与防空并重，擅长攻坚与要地守备。',
      squads: { infantry: 16, artillery: 10, tank: 2, aa: 4 }
    }
  ];

  SW.DIVISION_SQUAD_SLOTS = 32; // 2 团 × 2 营 × 2 连 × 2 排 × 2 班

  SW.RANKS = [
    { level: 1, name: '师', key: 'division', char: '师' },
    { level: 2, name: '团', key: 'regiment', char: '团' },
    { level: 3, name: '营', key: 'battalion', char: '营' },
    { level: 4, name: '连', key: 'company', char: '连' },
    { level: 5, name: '排', key: 'platoon', char: '排' },
    { level: 6, name: '班', key: 'squad', char: '班' },
    { level: 7, name: '兵', key: 'soldier', char: '兵' }
  ];

  SW.BUILDINGS = {
    fort:      { id: 'fort',      name: '要塞',   cat: 'mil', cost: 520, ap: 8, turns: 3, max: 2, icon: 'fort',      desc: '每级 +25% 防御，抵御地面进攻。' },
    line:      { id: 'line',      name: '防线',   cat: 'mil', cost: 260, ap: 6, turns: 2, max: 2, icon: 'line',      desc: '每级 +12% 防御，可快速构筑。' },
    barracks:  { id: 'barracks',  name: '军营',   cat: 'mil', cost: 360, ap: 6, turns: 2, max: 2, icon: 'barracks',  desc: '每级使征兵费用 -8%，补充兵员更快。' },
    camp:      { id: 'camp',      name: '练兵营', cat: 'mil', cost: 420, ap: 6, turns: 3, max: 2, icon: 'camp',      desc: '每级使守军防御（训练）+10%。' },
    workshop:  { id: 'workshop',  name: '车间',   cat: 'mil', cost: 400, ap: 6, turns: 2, max: 3, icon: 'workshop',  desc: '每级装配率 +7%（地块模式）。' },
    farm:      { id: 'farm',      name: '农场',   cat: 'eco', cost: 200, ap: 4, turns: 2, max: 1, icon: 'farm',      desc: '+12 经济，人口增长 +10%。' },
    canal:     { id: 'canal',     name: '灌溉渠', cat: 'eco', cost: 180, ap: 4, turns: 1, max: 1, icon: 'canal',     desc: '水田 +18 经济，其他地形 +6 经济。' },
    textile:   { id: 'textile',   name: '纺织厂', cat: 'eco', cost: 320, ap: 5, turns: 2, max: 1, icon: 'textile',   desc: '+20 经济。' },
    steel:     { id: 'steel',     name: '钢铁厂', cat: 'eco', cost: 480, ap: 6, turns: 3, max: 1, icon: 'steel',     desc: '+30 经济，装配率 +2%。' },
    machine:   { id: 'machine',   name: '机械厂', cat: 'eco', cost: 460, ap: 6, turns: 3, max: 1, icon: 'machine',   desc: '+26 经济，装配率 +2%。' },
    power:     { id: 'power',     name: '发电厂', cat: 'eco', cost: 540, ap: 6, turns: 3, max: 1, icon: 'power',     desc: '+34 经济。' },
    mine:      { id: 'mine',      name: '矿场',   cat: 'eco', cost: 300, ap: 5, turns: 2, max: 1, icon: 'mine',      desc: '+24 经济；山地、丘陵额外 +10。' },
    port:      { id: 'port',      name: '商埠',   cat: 'eco', cost: 340, ap: 5, turns: 2, max: 1, icon: 'port',      desc: '+18 经济，税收 +8%。' },
    bank:      { id: 'bank',      name: '银行',   cat: 'eco', cost: 500, ap: 6, turns: 3, max: 1, icon: 'bank',      desc: '+14 经济，建成时支持率 +4。' },
    school:    { id: 'school',    name: '学堂',   cat: 'eco', cost: 280, ap: 5, turns: 2, max: 1, icon: 'school',    desc: '每回合支持率 +1。' },
    hospital:  { id: 'hospital',  name: '医馆',   cat: 'eco', cost: 260, ap: 4, turns: 2, max: 1, icon: 'hospital',  desc: '人口增长 +15%，战时伤亡 -8%。' }
  };

  SW.BUILDING_IDS = Object.keys(SW.BUILDINGS);
  SW.MIL_BUILDINGS = SW.BUILDING_IDS.filter(id => SW.BUILDINGS[id].cat === 'mil');
  SW.ECO_BUILDINGS = SW.BUILDING_IDS.filter(id => SW.BUILDINGS[id].cat === 'eco');

  SW.DEFAULT_LAYER_CONFIG = {
    count: 6,
    thresholds: [0, 0.95, 1.65, 2.40, 3.40, 4.80],
    features: {
      countryNames: 1, capitals: 1, government: 1, unitCounter: 1,
      rail: 2, importantCity: 2,
      provinceNames: 1, city: 3, tileBorders: 3,
      villages: 4, terrainDetail: 4, buildings: 4,
      paddy: 5, villageNames: 5
    }
  };

  SW.LAYER_NAMES = [
    '第一层 · 政权与首都',
    '第二层 · 铁路、重镇与兵力',
    '第三层 · 城市地块与省界',
    '第四层 · 乡村地块、建筑与地形',
    '第五层 · 水田与乡村地名',
    '第六层 · 像素街区细节',
    '第七层 · 极限放大',
    '第八层 · 极限放大'
  ];

  SW.FEATURE_LABELS = {
    countryNames: '国名',
    capitals: '首都',
    government: '省级政权/主城图标',
    unitCounter: '地块兵力数字',
    rail: '铁路与海路',
    importantCity: '重要城市（省会）',
    provinceNames: '省名',
    city: '城市地块',
    tileBorders: '城市/乡村地块分界',
    villages: '乡村地块',
    terrainDetail: '地形细节（山林）',
    buildings: '建筑图标',
    paddy: '水田与田埂',
    villageNames: '乡村地名'
  };

  SW.DEFAULT_SETTINGS = {
    daysPerTurn: 1,
    retreatSetting: 35,
    roeRealFight: false,
    sound: false,
    autoSave: true,
    layerConfig: null
  };

  SW.DATE_ERA = '景和';
  SW.HELP_SECTIONS = [
    {
      title: '基本流程',
      lines: [
        '地图以中国省级行政区为蓝本，全部由像素格组成；每省由若干城市地块与乡村地块拼成。全省兵力汇总为一个数字（如 8.0k、1.2M），不显示具体士兵与坦克编制。',
        '地图可拖动、滚轮缩放；缩小可看全图与各省兵力总和，放大可看到省内地块分界、城市、乡村、田地和建筑。',
        '每回合先由玩家下达命令（调动、进攻、征兵、建筑、同化、税率、外交等），点击「确定行动」；所有玩家确定后再点「推演回合」，所有国家（含 AI）同时结算。',
        '每回合默认 1 天，开局可选 3 天或 7 天，开局后不可更改。双人同机时两位玩家轮流下令并各自确认。'
      ]
    },
    {
      title: '地块兵力与战斗',
      lines: [
        '点击本方有驻军的省份（或左侧驻军列表），再点底部「调动」或「进攻」，地图会高亮相邻可行动省份：绿色为己方可调动，红色为敌方/可进攻。',
        '点击高亮省份即下达命令。可先用右侧的「调动/出兵比例」滑块决定派出多少兵力；一个省每回合只能保留一条调动或进攻命令。',
        '战斗按 兵力 × 装配率 × 地形与工事修正 × 随机概率 结算；每次进攻都会造成伤亡，攻方未能击溃守军会撤回出发地。',
        '撤退概率可调：0% 死守，100% 必撤；中间值主要由敌我兵力对比决定。守军撤退时随机撤往本国其他省份，无路可退则残部溃散。',
        '跨海调动（海南、台湾等海路）会造成 1.5%–4% 的非战斗减员。战斗过的省份会留下焦点标记。'
      ]
    },
    {
      title: '设施与建设',
      lines: [
        '军事设施：要塞、防线增加防御；练兵营提高守军战斗力；军营降低征兵费用；车间、钢铁厂、机械厂提升装配率。',
        '经济设施：农场、灌溉渠、纺织厂、钢铁厂、机械厂、发电厂、矿场、商埠、银行、学堂、医馆分别影响经济、税收、人口增长与支持率。',
        '每个省由若干城市地块与乡村地块组成：城市地块（省会城市与普通城市）经济、人口更高，乡村地块较低；省份经济为各地块之和再乘地形与建筑修正。',
        '无主之地（宁夏、海南、台湾、香港、澳门）被占领后直接纳入版图。'
      ]
    },
    {
      title: '内政与外交',
      lines: [
        '经济来源是乡村与城市地块；被占领且同化率低于 60% 的土地拿不到经济。',
        '同化在左侧「内政」页批量多选：同化率低于 60% 时尝试同化可能激起民变；当地有足够驻军可镇压（镇压后驻军留在当地），驻军太少则民变可能成功并夺走该地。',
        '税率越高收入越多，但高于 30% 会降低支持率；支持率低于 30% 可能发生叛变。首都失陷后，支持率高于 65 才能继续征兵（高支持率的乡村仍忠于原国）。',
        '可在「外交」页宣战、停战议和；停战时实力较弱的一方支付战败赔款，灭国时剩余国库作为赔款由战胜国接收。'
      ]
    }
  ];
})(window.SW);
