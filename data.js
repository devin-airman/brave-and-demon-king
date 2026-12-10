/* =========================================================
   樓層、三系怪物、裝備、跨層寶箱與測試者無敵套裝資料庫 (data.js — 第七版 v7)
   資料來源：《勇者與魔王_全樓層怪物與裝備數值表.xlsx》與第七版方案 B 定案規格
   註：怪物強化的攻防直接加於怪物自身的 baseStats 上，不改動掉落裝備數值
   ========================================================= */

// 1–5 層探索樓層基本資訊（第十六版 v16：第 5 層調整為【原典迴廊】，第 5 層第 6 回合踏入第 6 層【文字聖殿】）
const FLOORS = [
  { floor: 1, name: "殘墨林徑", desc: "林間的草木皆已化為扭曲的黑墨字元，微風中傳來紙頁摩擦的沙沙聲。" },
  { floor: 2, name: "蝕骨石窟", desc: "陰暗的石窟內壁刻滿了尖銳的部首與筆畫，踏入一步便覺寒意刺骨。" },
  { floor: 3, name: "亂碼陵墓", desc: "古老的墓碑上閃爍著錯亂的字節與遺言，死去的守衛已被文字重構。" },
  { floor: 4, name: "斷章深淵", desc: "失去了上下文的斷章裂谷，星辰與深淵的文字在此處劇烈碰撞。" },
  { floor: 5, name: "原典迴廊", desc: "通往最深處聖殿的最後迴廊，四周遊蕩著效忠王座的原典禁衛。" },
];

// 第 6 層【文字聖殿】（終局魔王戰專屬樓層）
const BOSS_SANCTUARY_FLOOR = {
  floor: 6,
  name: "文字聖殿",
  desc: "萬物文字化的源頭，純白與漆黑的原典文字拱衛著最深處的王座。",
};

// 測試者專屬無敵套裝（點擊左上角「測試者」按鈕一鍵獲得：物理武器、魔法武器、物防、魔防全部 999）
const TESTER_EQUIP_SET = {
  physWeapon: {
    slot: "physWeapon",
    name: "測試者無敵聖劍",
    physAtk: TESTER_STAT_VAL,
    isTesterItem: true,
    textDesc: "【測試者模式】已裝備無敵物理武器（物攻 999）。",
  },
  magWeapon: {
    slot: "magWeapon",
    name: "測試者無敵魔典",
    magAtk: TESTER_STAT_VAL,
    isTesterItem: true,
    textDesc: "【測試者模式】已裝備無敵魔法武器（魔攻 999）。",
  },
  armor: {
    slot: "armor",
    name: "測試者無敵神甲",
    physDef: TESTER_STAT_VAL,
    magDef: TESTER_STAT_VAL,
    isTesterItem: true,
    textDesc: "【測試者模式】已裝備無敵裝甲（物防 999／魔防 999）。",
  },
};

// 1–5 層怪物與攜帶裝備設定表（方案 B：小怪 HP +10%，baseStats 輕量加成攻擊 +1~+2、弱點防禦 +1~+3，掉落 items 維持原始數值）
const FLOOR_MONSTERS = {
  1: [
    {
      name: "墨染史萊姆", type: "phys", typeLabel: "物理怪", hp: 20, weight: 40,
      baseStats: { physAtk: 0, magAtk: 0, physDef: 0, magDef: 1 },
      introDesc: "由林間黑墨凝聚而成的軟泥魔物，半透明的軀體內翻湧著被吞噬的草木殘字……",
      items: [
        { slot: "physWeapon", name: "墨痕鈍刺", physAtk: 3, textDesc: "右手掌被黏稠的黑墨浸染，化作了「刺」字...力量湧現。" },
        { slot: "armor", name: "凝墨外皮", physDef: 6, magDef: 1, textDesc: "胸口肌膚浮現墨色硬甲，化為「革」字...防護提升。" },
      ],
    },
    {
      name: "漂浮符文妖", type: "mag", typeLabel: "魔法怪", hp: 15, weight: 40,
      baseStats: { physAtk: 0, magAtk: 0, physDef: 1, magDef: 0 },
      introDesc: "原本是林間飛舞的螢火與微風，被詛咒改寫後化作懸浮半空、不斷低語的幽藍符文……",
      items: [
        { slot: "magWeapon", name: "散佚字元杖", magAtk: 4, textDesc: "右臂蔓延出幽藍的筆畫，握柄處凝成了「杖」字...魔力湧動。" },
        { slot: "armor", name: "虛質殘頁", physDef: 0, magDef: 7, textDesc: "肩頭飄落半透明書頁，皮膚化作了「紋」字...魔抗增強。" },
        { slot: "shield", name: "浮文字力場", shield: 2, textDesc: "左手浮起旋轉的字元屏障，生成了「盾」字護體力場。" },
      ],
    },
    {
      name: "墨痕聚合體", type: "chaos", typeLabel: "渾沌怪", hp: 26, weight: 20,
      baseStats: { physAtk: 0, magAtk: 0, physDef: 1, magDef: 1 },
      introDesc: "無數散落的動物與村民殘字強行扭結而成的怪異肉塊，刀刃與咒文在體表交錯暴走……",
      items: [
        { slot: "physWeapon", name: "錯亂墨骨刃", physAtk: 5, textDesc: "右手骨骼劇痛並扭曲，凝結成一把墨色「刃」字骨刃。" },
        { slot: "magWeapon", name: "錯亂符文刃", magAtk: 5, textDesc: "左臂被流動的藍光符碼覆蓋，化作散發微光的「咒」字短刃。" },
        { slot: "armor", name: "拼湊符號殼", physDef: 4, magDef: 4, textDesc: "身軀被交錯的標點符號包裹，化作「甲」字保護內臟。" },
        { slot: "shield", name: "殘墨重圓盾", shield: 4, textDesc: "左手凝固為厚重墨石，堅實的「壁」字環繞四周。" },
      ],
    },
  ],
  2: [
    {
      name: "蝕刻穴居人", type: "phys", typeLabel: "物理怪", hp: 29, weight: 40,
      baseStats: { physAtk: 1, magAtk: 0, physDef: 0, magDef: 1 },
      introDesc: "曾試圖躲入石窟避難的採礦村民，全身骨骼已被尖銳的部首刺穿並同化為冰冷的石刻魁儡……",
      items: [
        { slot: "physWeapon", name: "粗糙岩鑿斧", physAtk: 6, textDesc: "小臂肌肉骨化為粗獷的「斧」字...揮擊沉重有力。" },
        { slot: "armor", name: "石刻重甲", physDef: 10, magDef: 2, textDesc: "軀幹石化剝落，背後烙印著厚重的「磐」字...物防大增。" },
        { slot: "shield", name: "石板骨盾", shield: 3, textDesc: "一面粗糙的石質骨盾融入左腕，浮現「障」字。" },
      ],
    },
    {
      name: "洞窟秘術咒靈", type: "mag", typeLabel: "魔法怪", hp: 24, weight: 40,
      baseStats: { physAtk: 0, magAtk: 1, physDef: 1, magDef: 0 },
      introDesc: "徘徊在陰暗岩壁間的怨念字靈，指尖流瀉著能將活人血肉腐蝕成墨水的暗色咒文……",
      items: [
        { slot: "magWeapon", name: "石窟咒印杖", magAtk: 8, textDesc: "指尖流瀉暗色咒文，化作閃耀的「術」字...魔能澎湃。" },
        { slot: "armor", name: "低語法袍", physDef: 2, magDef: 11, textDesc: "輕柔的絮語纏繞胸膛，皮膚化為幽暗的「霧」字抵禦法術。" },
        { slot: "shield", name: "幽微咒靈盾", shield: 4, textDesc: "靈體光環在身前結成「御」字符印，吸收衝擊。" },
      ],
    },
    {
      name: "裂隙蝕骨獸", type: "chaos", typeLabel: "渾沌怪", hp: 37, weight: 20,
      baseStats: { physAtk: 1, magAtk: 1, physDef: 1, magDef: 1 },
      introDesc: "從石窟地底裂隙爬出的四足魔獸，外翻的肋骨與幽紫爪痕間不斷迸發出錯亂的字元火花……",
      items: [
        { slot: "physWeapon", name: "裂隙碎骨爪", physAtk: 8, textDesc: "右手五指化作泛著骨白的「爪」字...撕裂皮肉。" },
        { slot: "magWeapon", name: "蝕隙咒魂爪", magAtk: 8, textDesc: "左手纏繞著幽紫色的文字「痕」...魔力破壞力劇增。" },
        { slot: "armor", name: "骨甲與岩紋", physDef: 7, magDef: 7, textDesc: "肋骨外翻硬化，全身覆蓋「鎧」字符文，防禦均衡。" },
        { slot: "shield", name: "蝕裂晶盾", shield: 6, textDesc: "晶體碎片在左臂聚合為「晶」字盾牌，堅固無比。" },
      ],
    },
  ],
  3: [
    {
      name: "亂碼骸骨死士", type: "phys", typeLabel: "物理怪", hp: 40, weight: 40,
      baseStats: { physAtk: 1, magAtk: 0, physDef: 0, magDef: 2 },
      introDesc: "長眠於古墓中的歷代守衛遺骸，被錯亂的墓誌銘與金屬字元強行拼湊甦醒，只剩下揮劍的本能……",
      items: [
        { slot: "physWeapon", name: "鏽蝕斷碼劍", physAtk: 10, textDesc: "手骨徹底金屬文字化，凝結出殘破的「劍」字鋒刃。" },
        { slot: "armor", name: "骨片鏈甲", physDef: 15, magDef: 4, textDesc: "鏈條與骨片穿透皮肉，在胸腹拼湊出冰冷的「鐵」字。" },
        { slot: "shield", name: "亡者木盾", shield: 5, textDesc: "死寂的腐木附著於左臂，化為枯朽的「干」字格擋傷害。" },
      ],
    },
    {
      name: "哀號字節幽魂", type: "mag", typeLabel: "魔法怪", hp: 33, weight: 40,
      baseStats: { physAtk: 0, magAtk: 1, physDef: 2, magDef: 0 },
      introDesc: "亡者臨終前未能說出口的遺言與悲鳴，在陵墓上空匯聚成發出刺耳噪點的怨靈……",
      items: [
        { slot: "magWeapon", name: "噪點引魂幡", magAtk: 13, textDesc: "耳旁響起淒厲噪音，掌心文字炸裂為「魄」字魔引。" },
        { slot: "armor", name: "虛無靈衣", physDef: 4, magDef: 16, textDesc: "身體漸趨透明虛化，軀幹化為空洞的「虛」字避開魔法。" },
        { slot: "shield", name: "相位符文障", shield: 6, textDesc: "扭曲的字節在周身流轉，形成「界」字阻隔結界。" },
      ],
    },
    {
      name: "亂碼編譯魔像", type: "chaos", typeLabel: "渾沌怪", hp: 53, weight: 20,
      baseStats: { physAtk: 1, magAtk: 1, physDef: 2, magDef: 2 },
      introDesc: "由整座陵墓的破碎墓碑與錯誤代碼重構而成的巨型魔像，每一次踏步都伴隨著沉重的字節轟鳴……",
      items: [
        { slot: "physWeapon", name: "編譯破壞槌", physAtk: 12, textDesc: "右臂化作沉重的符碼巨槌，砸下時顯現「碎」字威力。" },
        { slot: "magWeapon", name: "重構解碼杖", magAtk: 12, textDesc: "左腕重組為閃爍錯誤代碼的法杖，激盪「析」字魔力。" },
        { slot: "armor", name: "重構金屬軀", physDef: 11, magDef: 11, textDesc: "全身皮膚徹底質變為冰冷符文金屬，「鋼」字入骨。" },
        { slot: "shield", name: "邏輯壁壘盾", shield: 8, textDesc: "縝密的編譯邏輯化作厚實光盾，顯露「絕」字屏障。" },
      ],
    },
  ],
  4: [
    {
      name: "淵面行刑者", type: "phys", typeLabel: "物理怪", hp: 53, weight: 40,
      baseStats: { physAtk: 2, magAtk: 0, physDef: 0, magDef: 2 },
      introDesc: "駐守在深淵斷崖的漆黑處刑官，手中的「斬」字巨斧曾無情斬斷無數反抗者的血肉與記憶……",
      items: [
        { slot: "physWeapon", name: "斷頭重鋼斧", physAtk: 15, textDesc: "肌肉撕裂並重組，化為充斥殺戮血光的「斬」字巨刃。" },
        { slot: "armor", name: "淵黑重鎧", physDef: 22, magDef: 6, textDesc: "深淵重鐵吸附於骨骼，化作沉重而不可撼動的「固」字。" },
        { slot: "shield", name: "深淵棘盾", shield: 8, textDesc: "尖刺自盾面暴突，刻印著漆黑的「拒」字反斥外力。" },
      ],
    },
    {
      name: "斷章星象術士", type: "mag", typeLabel: "魔法怪", hp: 44, weight: 40,
      baseStats: { physAtk: 0, magAtk: 2, physDef: 2, magDef: 0 },
      introDesc: "因窺探世界原典而被文字徹底吞噬的古代學者，雙眼已被旋轉的星辰字元取代……",
      items: [
        { slot: "magWeapon", name: "虛空星象儀", magAtk: 18, textDesc: "星辰軌跡在眼中轉動，指引出無窮星輝的「星」字法器。" },
        { slot: "armor", name: "星痕深淵袍", physDef: 6, magDef: 23, textDesc: "法袍如同深空夜幕披身，體內鐫刻「曜」字吞噬法能。" },
        { slot: "shield", name: "星穹光環盾", shield: 9, textDesc: "群星光暈化作環形光幕，在體表形成「域」字護罩。" },
      ],
    },
    {
      name: "虛空斷章巨靈", type: "chaos", typeLabel: "渾沌怪", hp: 72, weight: 20,
      baseStats: { physAtk: 2, magAtk: 2, physDef: 2, magDef: 2 },
      introDesc: "在失去上下文的深淵裂谷中誕生的空間巨靈，周身環繞著能將萬物碾碎成字元的引力漩渦……",
      items: [
        { slot: "physWeapon", name: "湮滅碎裂核", physAtk: 17, textDesc: "右掌中文字崩塌為引力核心，爆發「坍」字物理重擊。" },
        { slot: "magWeapon", name: "虛無噬靈核", magAtk: 17, textDesc: "左手浮現深空文字漩渦，釋放撕裂維度的「噬」字魔能。" },
        { slot: "armor", name: "次元褶皺護甲", physDef: 16, magDef: 16, textDesc: "空間褶皺化為戰衣，身軀化為折射萬物的「界」字防甲。" },
        { slot: "shield", name: "虛無湮滅盾", shield: 12, textDesc: "空間虛無深洞化作巨盾，浮現「封」字抵禦衝擊。" },
      ],
    },
  ],
  5: [
    {
      name: "原典禁衛巨兵", type: "phys", typeLabel: "物理怪", hp: 68, weight: 40,
      baseStats: { physAtk: 2, magAtk: 0, physDef: 0, magDef: 3 },
      introDesc: "拱衛著聖殿大門的純白重甲巨兵，全身由最古老、最嚴苛的原典律令文字鍛造而成……",
      items: [
        { slot: "physWeapon", name: "王座金敕戟", physAtk: 21, textDesc: "神聖金光貫通右臂，血肉完形為神聖威嚴的「敕」字金戟。" },
        { slot: "armor", name: "原典神聖板甲", physDef: 30, magDef: 8, textDesc: "宛如聖殿梁柱般的純白文字化作胸甲，「城」字固若金湯。" },
        { slot: "shield", name: "原初巨壁盾", shield: 12, textDesc: "原初文字構成的通天巨壁，散發不可逾越的「塹」字神威。" },
      ],
    },
    {
      name: "王座吟唱主教", type: "mag", typeLabel: "魔法怪", hp: 57, weight: 40,
      baseStats: { physAtk: 0, magAtk: 2, physDef: 3, magDef: 0 },
      introDesc: "狂熱效忠於原典王座的高階祭司，口中不間斷地頌唱著抹殺血肉、讚美文字同化的神聖經文……",
      items: [
        { slot: "magWeapon", name: "終焉聖典", magAtk: 25, textDesc: "原典之言在心頭響起，右手捧起散發耀眼光芒的「典」字之書。" },
        { slot: "armor", name: "審判聖輝袍", physDef: 8, magDef: 31, textDesc: "聖潔經文流淌周身，皮膚化作「聖」字，一切魔法皆化泡影。" },
        { slot: "shield", name: "聖言庇護盾", shield: 14, textDesc: "頌唱之聲具象化為聖光壁，形成「佑」字終極聖盾。" },
      ],
    },
    {
      name: "文字同化核心", type: "chaos", typeLabel: "渾沌怪", hp: 94, weight: 20,
      baseStats: { physAtk: 2, magAtk: 2, physDef: 3, magDef: 3 },
      introDesc: "漂浮在聖殿門前的純粹文字結晶體，散發著將世間一切血肉萬象強制改寫為文字的終極威壓……",
      items: [
        { slot: "physWeapon", name: "原典創生之刃", physAtk: 23, textDesc: "右臂文字凝聚為萬物實體，化為裁斷因果的「創」字巨劍。" },
        { slot: "magWeapon", name: "原典終焉法杖", magAtk: 23, textDesc: "左手文字昇華為能量狂潮，點燃終結萬象的「滅」字法杖。" },
        { slot: "armor", name: "文字萬象本體", physDef: 22, magDef: 22, textDesc: "全身完全同化為純粹文字，浮現「元」字不可摧毀之體。" },
        { slot: "shield", name: "本源真理盾", shield: 16, textDesc: "真理文字構築的絕對防禦，展現終極「極」字力場。" },
      ],
    },
  ],
};

// 第 1–4 層跨層寶箱裝備池（每層 4 件：物理武器、魔法武器、裝甲、護盾各 1 件，開寶箱時隨機 4 抽 1）
const FLOOR_CHEST_ITEMS = {
  1: [
    { slot: "physWeapon", name: "篆刻黑鐵劍", physAtk: 6, textDesc: "右手掌浮現鋒利的黑鐵筆畫，化作「鋒」字...斬擊更為凌厲。" },
    { slot: "magWeapon", name: "螢光殘卷杖", magAtk: 6, textDesc: "左手指尖凝聚微光字元，化作「螢」字法杖...魔力穩定輸出。" },
    { slot: "armor", name: "碑文護心鏡", physDef: 6, magDef: 6, textDesc: "胸前烙印出古樸的碑文，化作「護」字...物魔防護同時提升。" },
    { slot: "shield", name: "凝字方盾", shield: 3, textDesc: "左臂文字緊密交織，化為堅固的「防」字方盾。" },
  ],
  2: [
    { slot: "physWeapon", name: "碎岩重字錘", physAtk: 9, textDesc: "右臂骨肉與岩石文字融合，化作「錘」字...一擊足以碎石。" },
    { slot: "magWeapon", name: "幽谷迴響杖", magAtk: 10, textDesc: "左手繚繞著石窟的低語文字，化作「響」字...魔能激盪。" },
    { slot: "armor", name: "刻紋岩晶鎧", physDef: 9, magDef: 9, textDesc: "全身覆蓋上結晶化的岩紋文字，化作「堅」字重鎧。" },
    { slot: "shield", name: "石髓壁壘盾", shield: 5, textDesc: "深層石髓文字在左腕隆起，化作厚重的「壘」字護盾。" },
  ],
  3: [
    { slot: "physWeapon", name: "破碼斬鐵刀", physAtk: 14, textDesc: "右手徹底化為閃爍寒光的代碼刀刃，浮現「斷」字鋒芒。" },
    { slot: "magWeapon", name: "亂流演算杖", magAtk: 15, textDesc: "左手被高速流動的演算符碼吞沒，化作「算」字魔杖。" },
    { slot: "armor", name: "秘銀代碼甲", physDef: 14, magDef: 14, textDesc: "軀幹被精密的符文鎖甲覆蓋，烙印出無懈可擊的「密」字。" },
    { slot: "shield", name: "防禦矩陣盾", shield: 8, textDesc: "立體文字矩陣在身前展開，凝結成「陣」字光盾。" },
  ],
  4: [
    { slot: "physWeapon", name: "深淵裂界槍", physAtk: 19, textDesc: "右臂與深淵文字同化，延伸出貫穿空間的「裂」字長槍。" },
    { slot: "magWeapon", name: "星淵詠嘆書", magAtk: 21, textDesc: "左手懸浮著吞吐星光的深淵法典，化作「詠」字魔導器。" },
    { slot: "armor", name: "虛空星鎧", physDef: 19, magDef: 19, textDesc: "星辰與虛空文字交織成戰甲，胸口閃耀著「宙」字神威。" },
    { slot: "shield", name: "次元折躍盾", shield: 12, textDesc: "扭曲的次元文字固定在左臂，化為偏轉萬物的「折」字巨盾。" },
  ],
};

// 第 5 層一階段魔王設定（方案 B：HP 120，加上 baseStats +2/+2 後總雙攻 30、總雙防 28；擊敗前完全不顯示前勇者字眼）
const BOSS = {
  name: "文字魔王",
  fullTitle: "文字魔王",
  type: "chaos",
  typeLabel: "魔王",
  hp: 120,
  isBoss: true,
  baseStats: { physAtk: 2, magAtk: 2, physDef: 2, magDef: 2 },
  items: [
    { slot: "physWeapon", name: "褪色誓約聖劍·破甲", physAtk: 28, textDesc: "昔日聖劍的物理鋒芒，鏽跡斑斑卻飽含殺意。" },
    { slot: "magWeapon", name: "褪色誓約聖劍·魔湧", magAtk: 28, textDesc: "昔日聖劍的殘留光輝，如今轉化為文字詛咒魔潮。" },
    { slot: "armor", name: "破碎文字枷鎖鎧", physDef: 26, magDef: 26, textDesc: "被無數文字生生烙印在肉身骨髓的束縛重甲，無法脫卸。" },
    { slot: "shield", name: "苦痛抗爭之盾", shield: 20, textDesc: "殘留著微弱抗爭意識的盾牌，偶爾發出低沉哀鳴。" },
  ],
};

// 擊敗一階段魔王後獲得之特殊遺物飾品【勇者之劍】（方案 B：回復 80% 最大生命、初始攻擊 ×1.45、擋死 2 次且每次衰減 0.15 並重鑄滿額護盾）
const HERO_SWORD_ITEM = {
  slot: "accessory",
  name: "勇者之劍",
  isHeroSword: true,
  atkMult: HERO_SWORD_ATK_MULT,
  blocksLeft: HERO_SWORD_MAX_BLOCKS,
  desc: "前代勇者託付的非文字遺物。初始攻擊力 ×1.45，首次取得回復 80% 最大生命，並由劍中殘魂替勇者擋下最多 2 次致命傷（鎖 1 血並重鑄護盾，每擋死 1 次攻擊倍率下降 0.15）。",
};

// 第 5 層二階段心魔設定（方案 B：HP 135，半血前只顯示 @$+%^&¥，不寫真魔王或沙坦）
const PHASE2_BOSS = {
  name: PHASE2_BOSS_HIDDEN_NAME,
  trueName: PHASE2_BOSS_TRUE_NAME,
  type: "chaos",
  typeLabel: PHASE2_BOSS_HIDDEN_NAME,
  hp: PHASE2_BOSS_HP,
  isPhase2Boss: true,
};


// 52 張標準撲克牌設定（不含鬼牌，A=1, 2–10, J=11, Q=12, K=13）
const POKER_SUITS = [
  { key: "S", symbol: "♠", name: "黑桃", colorClass: "is-black" },
  { key: "H", symbol: "♥", name: "紅心", colorClass: "is-red" },
  { key: "D", symbol: "♦", name: "方塊", colorClass: "is-red" },
  { key: "C", symbol: "♣", name: "梅花", colorClass: "is-black" },
];

const POKER_RANKS = [
  { rank: "A",  value: 1 },
  { rank: "2",  value: 2 },
  { rank: "3",  value: 3 },
  { rank: "4",  value: 4 },
  { rank: "5",  value: 5 },
  { rank: "6",  value: 6 },
  { rank: "7",  value: 7 },
  { rank: "8",  value: 8 },
  { rank: "9",  value: 9 },
  { rank: "10", value: 10 },
  { rank: "J",  value: 11 },
  { rank: "Q",  value: 12 },
  { rank: "K",  value: 13 },
];

// 標準撲克牌 2～10 點數的花色座標 (x%, y%, 是否 180 度倒置)
const POKER_PIP_LAYOUTS = {
  2: [[50, 18, false], [50, 82, true]],
  3: [[50, 16, false], [50, 50, false], [50, 84, true]],
  4: [[28, 18, false], [72, 18, false], [28, 82, true], [72, 82, true]],
  5: [[28, 18, false], [72, 18, false], [50, 50, false], [28, 82, true], [72, 82, true]],
  6: [[28, 16, false], [72, 16, false], [28, 50, false], [72, 50, false], [28, 84, true], [72, 84, true]],
  7: [[28, 16, false], [72, 16, false], [50, 33, false], [28, 50, false], [72, 50, false], [28, 84, true], [72, 84, true]],
  8: [[28, 16, false], [72, 16, false], [50, 33, false], [28, 50, false], [72, 50, false], [50, 67, true], [28, 84, true], [72, 84, true]],
  9: [[26, 14, false], [74, 14, false], [26, 38, false], [74, 38, false], [50, 50, false], [26, 62, true], [74, 62, true], [26, 86, true], [74, 86, true]],
  10: [[26, 14, false], [74, 14, false], [50, 26, false], [26, 38, false], [74, 38, false], [26, 62, true], [74, 62, true], [50, 74, true], [26, 86, true], [74, 86, true]],
};


/* =========================================================
   第十一版（v11）新增：15種局內技能資料庫（三大類別各5種，全數物魔通用）
   按鈕邊框顏色：攻擊類（紅色 #ff4d4d）、防禦類（黃色 #ffd23f）、蓄力類（綠色 #38d399）
   ========================================================= */
const SKILLS = [
  // ── 1. 【攻擊類】（紅色邊框，專注破盾、真傷、燃燒、破防與吸血） ──
  {
    id: "shield_slash",
    name: "破盾斬",
    category: "attack",
    categoryLabel: "攻擊類",
    cd: 3,
    skipAttack: true,
    desc: "冷卻 3 回合｜跳過攻擊：免擲骰／免抽牌必中，依雙攻中較高者造成 0.9 倍無視防禦基礎傷害；對敵方護盾造成雙倍（200%）摧毀效果，護盾歸零後剩餘基礎傷害直接扣除生命。",
  },
  {
    id: "desperate_strike",
    name: "捨身決絕",
    category: "attack",
    categoryLabel: "攻擊類",
    cd: 3,
    skipAttack: true,
    desc: "冷卻 3 回合｜跳過攻擊：燃燒自身鮮血，消耗 15% 最大生命值（最低保留 1 點生命不致死），對敵方造成（消耗生命 × 3.2 + 100% 較高攻擊力）的真實傷害（完全無視護盾與防禦）。",
  },
  {
    id: "ink_flame",
    name: "墨焰燃蝕",
    category: "attack",
    categoryLabel: "攻擊類",
    cd: 3,
    skipAttack: false,
    desc: "冷卻 3 回合｜不跳過攻擊：引燃字元之火，本回合發動的物理或魔法攻擊命中且實際造成傷害（> 0）後，使目標陷入【燃燒】狀態（每回合結束自動扣除目標當前剩餘生命值的 1/6 真實傷害，單跳上限 16 點，持續 3 回合）。",
  },
  {
    id: "flaw_insight",
    name: "破綻洞悉",
    category: "attack",
    categoryLabel: "攻擊類",
    cd: 2,
    skipAttack: false,
    desc: "冷卻 2 回合｜不跳過攻擊：看破敵方文字結構裂隙，使本回合發動的物理或魔法攻擊無視目標 40% 的對應防禦力。",
  },
  {
    id: "word_leech",
    name: "文字汲取",
    category: "attack",
    categoryLabel: "攻擊類",
    cd: 3,
    skipAttack: false,
    desc: "冷卻 3 回合｜不跳過攻擊：本回合發動的物理或魔法攻擊命中後，將本次攻擊實際造成的總傷害（含護盾抵扣，不含溢出）的 50% 轉化為自身生命回復。",
  },

  // ── 2. 【防禦類】（黃色邊框，全面強化護盾生成、反震、減傷溢傷保護、吸盾與雙回） ──
  {
    id: "shield_rebuild",
    name: "護盾重構",
    category: "defense",
    categoryLabel: "防禦類",
    cd: 3,
    skipAttack: false,
    desc: "冷卻 3 回合｜不跳過攻擊：念動防禦咒文快速構築防線，立即為自身生成（4 + 25% 較高防禦力）的護盾值（可突破初始護盾上限），本回合仍可發動普通攻擊。",
  },
  {
    id: "shield_reflect",
    name: "護盾反震",
    category: "defense",
    categoryLabel: "防禦類",
    cd: 3,
    skipAttack: false,
    desc: "冷卻 3 回合｜不跳過攻擊：本回合受到敵方傷害時發動反擊，造成（護盾受到的傷害 × 1 + 生命受到的傷害 × 0.8）的反擊傷害（需先擊破敵方護盾後才扣除生命）。",
  },
  {
    id: "crystal_wall",
    name: "晶化壁壘",
    category: "defense",
    categoryLabel: "防禦類",
    cd: 4,
    skipAttack: false,
    desc: "冷卻 4 回合｜不跳過攻擊：立即補充 3 點護盾；本回合內護盾受到的所有傷害降低 50%，若護盾被擊碎，溢出的剩餘傷害完全無效化（生命絕不扣血）；且具穿盾免疫效果（若敵方發動穿盾攻擊，護盾不扣減且傷害完全無效化）。",
  },
  {
    id: "word_shield_leech",
    name: "文字汲盾",
    category: "defense",
    categoryLabel: "防禦類",
    cd: 3,
    skipAttack: false,
    desc: "冷卻 3 回合｜不跳過攻擊：本回合發動的物理或魔法攻擊命中後，將本次攻擊實際造成的總傷害（含護盾抵扣，不含溢出）的 40% 轉化為自身護盾值。",
  },
  {
    id: "barrier_revive",
    name: "屏障復甦",
    category: "defense",
    categoryLabel: "防禦類",
    cd: 4,
    skipAttack: false,
    desc: "冷卻 4 回合｜不跳過攻擊：調動防護能量溫養身軀，無論當前有無護盾，立即回復 15% 最大生命（保底 3 點），並重新生成 8 點護盾。",
  },

  // ── 3. 【蓄力類】（綠色邊框，當回合跳過攻擊蓄勢、下一回合顯露強大爆發效果） ──
  {
    id: "full_focus",
    name: "全神蓄勢",
    category: "charge",
    categoryLabel: "蓄力類",
    cd: 3,
    skipAttack: true,
    desc: "冷卻 3 回合｜跳過攻擊：本回合專注聚氣，受到的所有傷害降低 30%；下一回合發動的物理或魔法攻擊造成 2.25 倍最終總傷害。",
  },
  {
    id: "condense_qi",
    name: "凝神聚氣",
    category: "charge",
    categoryLabel: "蓄力類",
    cd: 3,
    skipAttack: true,
    desc: "冷卻 3 回合｜跳過攻擊：本回合鎖定命門；下一回合攻擊基礎攻擊力臨時 +25%，且必定觸發極限點數與破甲穿盾（骰子必出 20 大成功／撲克必出同花色 K 並觸發 A 穿甲）。",
  },
  {
    id: "limit_overload",
    name: "極限過載",
    category: "charge",
    categoryLabel: "蓄力類",
    cd: 4,
    skipAttack: true,
    desc: "冷卻 4 回合｜跳過攻擊：本回合壓縮能量並立即獲得 6 點護盾；下一回合發動的物理或魔法攻擊，未計算防禦前的基礎攻擊力直接翻倍（×2.0），且無視敵方 50% 護盾。",
  },
  {
    id: "bulwark_convert",
    name: "壁壘轉化",
    category: "charge",
    categoryLabel: "蓄力類",
    cd: 3,
    skipAttack: true,
    desc: "冷卻 3 回合｜跳過攻擊：本回合先補充 6 點護盾再將總護盾直接翻倍（×2）；下一回合發動攻擊時，將當前剩餘護盾值的 100% 全額附加至基礎攻擊力上（護盾保留不消耗）。",
  },
  {
    id: "desperate_break",
    name: "絕境突破",
    category: "charge",
    categoryLabel: "蓄力類",
    cd: 5,
    skipAttack: true,
    hpLimitRatio: 0.40,
    desc: "冷卻 5 回合｜跳過攻擊（限生命 ≤40% 施放）：本回合立即回復 20% 最大生命（保底 4 點）；下一回合立即重置另一個技能的冷卻時間，且雙攻雙防永久 +5（持續至戰鬥結束）。",
  },
];


/* =========================================================
   gemini_v1 新增：前代勇者遺留飾品資料庫（共 10 件：6 件雙模式通用 ＋ 4 件撲克四大花色專屬）
   - 全數採用「強力正面 Buff ＋ 明確負面代價」高風險高回報設計
   - 皆為前代勇者遺留的實物遺物（isRelic: true），不計入文字裝備件數、不影響徒手通關、不被二階段魔王複製
   - 與【勇者之劍】獨立共存，互不覆蓋
   ========================================================= */
const ACCESSORIES = [
  // ── A. 雙模式通用飾品（6 件） ──
  {
    id: "blood_oath_ring",
    name: "染血誓約指環",
    slot: "accessory",
    isRelic: true,
    mode: "all",
    suitKey: null,
    suitBadge: "雙模式通用",
    buffText: "普通攻擊命中且實際造成傷害時，將實際造成總傷害（含護盾抵扣，不含溢出）的 15% 轉為自身生命回復（保底 1 點）",
    costText: "每場戰鬥開局，裝備提供的藍色基礎護盾歸零（技能黃盾不受影響）",
    desc: "普攻命中吸血 15%（含破盾、保底 1 點）｜代價：開戰裝備藍盾歸零",
    flavor: "指環內側刻著前代勇者的血誓——捨棄防線，以戰養戰。",
  },
  {
    id: "broken_pocket_watch",
    name: "殘破懷錶",
    slot: "accessory",
    isRelic: true,
    mode: "all",
    suitKey: null,
    suitBadge: "雙模式通用",
    buffText: "所有戰鬥必定由勇者先攻，且所有技能冷卻上限 −1 回合（最低 1 回合）",
    costText: "勇者最大生命值 −10%（卸下或替換時還原）",
    desc: "必先攻＋技能冷卻上限 −1｜代價：最大生命 −10%",
    flavor: "錶面裂開卻仍在逆轉的銅製懷錶，似乎能偷取片刻先機。",
  },
  {
    id: "worn_whetstone",
    name: "磨損磨刀石",
    slot: "accessory",
    isRelic: true,
    mode: "all",
    suitKey: null,
    suitBadge: "雙模式通用",
    buffText: "物理攻擊與魔法攻擊同時 +6",
    costText: "物理防禦與魔法防禦同時 −4",
    desc: "物攻 +6、魔攻 +6｜代價：物防 −4、魔防 −4",
    flavor: "被無數次打磨得凹陷的粗糙砥石，讓每一次揮擊都更加鋒利凌厲。",
  },
  {
    id: "heavy_iron_cross",
    name: "沉重鐵十字架",
    slot: "accessory",
    isRelic: true,
    mode: "all",
    suitKey: null,
    suitBadge: "雙模式通用",
    buffText: "物理防禦與魔法防禦同時 +2，且每場戰鬥開局額外獲得 +5 黃色護盾",
    costText: "勇者發動普通攻擊時，擲骰／抽牌點數 −3（最低降至 1，不觸發 0 失手；骰子 20 減點後將失去大成功）",
    desc: "物防 +2、魔防 +2、開戰 +5 黃盾｜代價：普攻點數 −3（最低 1）",
    flavor: "沉甸甸的純鐵護符，雖拖慢了出手力道，卻能穩穩扛住猛攻。",
  },
  {
    id: "charred_traveler_cloak",
    name: "焦黑旅人斗篷",
    slot: "accessory",
    isRelic: true,
    mode: "all",
    suitKey: null,
    suitBadge: "雙模式通用",
    buffText: "所有直接攻擊技能與強化普攻的最終傷害 +25%",
    costText: "施放可獲得 +25% 增傷之技能（直接攻擊／強化普攻／蓄力普攻）時，額外消耗自身 4 點生命（最低降至 1 血，不致死；純防禦／回血／非增傷技不扣血）",
    desc: "直接攻擊技能與強化普攻傷害 +25%｜代價：施放增傷類技能扣 4 血",
    flavor: "邊緣被烈焰燒焦的舊斗篷，將燃燒意志傾注於每一次戰技之中。",
  },
  {
    id: "cracked_coin",
    name: "裂紋雙面硬幣",
    slot: "accessory",
    isRelic: true,
    mode: "all",
    suitKey: null,
    suitBadge: "雙模式通用",
    buffText: "低點數保底（骰子 0–8 提升為 10 且免疫 0 失手；撲克 2–6 提升為 8）",
    costText: "營地休息與跨層傳送門的回血量減半（−50%）",
    desc: "骰子 0–8 保底 10／撲克 2–6 保底 8｜代價：營地與傳送門回血減半",
    flavor: "一枚佈滿裂痕的古銅幣，替持有者穩住命運下限，卻也吸收了休養的生機。",
  },

  // ── B. 撲克模式專屬花色飾品（4 件｜僅撲克模式出現，骰子模式自動過濾） ──
  {
    id: "spade_broken_emblem",
    name: "黑桃殘鋒徽章",
    slot: "accessory",
    isRelic: true,
    mode: "poker",
    suitKey: "S",
    suitBadge: "♠ 黑桃專屬",
    buffText: "抽到 ♠黑桃 時，額外無視敵方 35% 防禦且物攻額外再 +4",
    costText: "抽到紅色花色（♥／♦）時，最終傷害 −20%",
    desc: "♠黑桃無視 35% 防禦＋物攻 +4｜代價：抽到紅花色傷害 −20%",
    flavor: "前代勇者刻上黑桃記號的鐵製徽章，專為撕裂敵方防線而生。",
  },
  {
    id: "heart_warm_pendant",
    name: "紅心溫熱吊墜",
    slot: "accessory",
    isRelic: true,
    mode: "poker",
    suitKey: "H",
    suitBadge: "♥ 紅心專屬",
    buffText: "抽到 ♥紅心 時，立即回復自身 6 點生命且魔攻額外再 +3",
    costText: "每場戰鬥開始時，先扣除自身 5 點生命（最低降至 1 血，不致死）",
    desc: "♥紅心回血 6 點＋魔攻 +3｜代價：每戰開局扣 5 血",
    flavor: "仍殘留著體溫的紅寶石吊墜，以開戰的劇痛換取源源不絕的生機。",
  },
  {
    id: "diamond_arcane_prism",
    name: "方塊奧術稜鏡",
    slot: "accessory",
    isRelic: true,
    mode: "poker",
    suitKey: "D",
    suitBadge: "♦ 方塊專屬",
    buffText: "抽到 ♦方塊 時，直接無視敵方護盾，且魔攻額外 +6／物攻額外 +3",
    costText: "勇者自身物理防禦 −2",
    desc: "♦方塊無視護盾＋魔攻 +6／物攻 +3｜代價：物防 −2",
    flavor: "能折射魔力的菱形水晶稜鏡，讓魔力穿透一切屏障，代價是身軀更加脆弱。",
  },
  {
    id: "club_ward_amulet",
    name: "梅花守護護符",
    slot: "accessory",
    isRelic: true,
    mode: "poker",
    suitKey: "C",
    suitBadge: "♣ 梅花專屬",
    buffText: "抽到 ♣梅花 時，立即獲得 +5 點黃色護盾且冷卻中技能冷卻額外 −1 回合",
    costText: "勇者自身魔法防禦 −2",
    desc: "♣梅花 +5 黃盾＋冷卻 −1｜代價：魔防 −2",
    flavor: "雕刻著三葉梅花紋路的木質護符，能在危急時刻重整氣息與護盾。",
  },
];
