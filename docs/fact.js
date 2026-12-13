/* 事實關係圖引擎：去識別化 → 斷句 → 抽人物／組織／金額／日期 → 依關係詞建邊（每條邊附原句）→ 對應法律關係與條文。
   全部在本機執行。原則：每一條邊都來自原文的一句話；沒有被分類的句子不丟掉，列為「未分類」，確保不漏。 */
(function (G) {
'use strict';
const SURNAME = '王李張劉陳楊黃趙吳周徐孫馬朱胡郭何高林羅鄭梁謝宋唐許韓馮鄧曹彭曾蕭田董袁潘于蔣蔡余杜葉程蘇魏呂丁任沈姚盧姜崔鍾譚陸汪范金石廖賈夏韋方白鄒孟熊秦邱江尹薛閻段雷侯龍史陶黎賀顧毛郝龔邵萬錢嚴武戴莫孔向湯常溫康施文樊葛邢安齊易喬伍龐顏倪莊聶章魯岳翟殷詹申歐耿關蘭焦俞左柳甘祝包寧尚符舒阮紀梅童凌畢單季裴霍涂成苗谷盛曲翁冉駱藍路游辛靳管柴蒙鮑華喻祁蒲房滕屈饒解牟艾尤陽時穆農司卓古吉繆簡車項連芮洪柯賴巫';
const COMPOUND = ['歐陽', '司馬', '諸葛', '上官', '東方', '皇甫', '長孫', '慕容', '司徒', '張簡', '范姜', '張廖'];
const STOP = '向於與及在將已即並因則對把被為之的和、，。；：「」『』（）()以由給從就跟同共自至到又也均皆都所而且或等其該此如若乃是有無不未應得須請稱說表示告知先後再遂竟便';
const ROLES = '原告|被告|上訴人|被上訴人|抗告人|相對人|聲請人|告訴人|告發人|被害人|證人|鑑定人|債權人|債務人|出賣人|買受人|出租人|承租人|貸與人|借用人|借款人|委任人|受任人|保證人|連帶保證人|法定代理人|訴訟代理人|代理人|選任辯護人|辯護人|被繼承人|繼承人|要保人|被保險人|受益人|負責人|董事長|董事|監察人|經理人|經理|股東|會計|司機|房東|房客|雇主|員工|老闆|店員|船長|漁工|配偶|妻|夫|母親|父親|長子|次子|長女|次女|兒子|女兒|朋友|友人|鄰居|同事|男友|女友|幼童|老人|行人|路人|警員|員警|檢察官|法官';
const ORG_SUF = '股份有限公司|有限公司|有限合夥|商業銀行|銀行|信用合作社|農會|漁會|基金會|協會|工會|事務所|醫院|診所|大學|學院|學校|市政府|縣政府|政府|公所|地方檢察署|檢察署|地方法院|高等法院|法院|警察局|分局|派出所|調查局|國稅局|公司|商行|工廠|企業社|銀樓|當舖';
const ORGHEAD = new RegExp('^(?:' + ORG_SUF + '|股份|保險|建設|科技|集團|證券|投信|投顧|商行|銀)');
const ORG_STOP = '，。、；：「」『』（）()與及和向對由之被將在於的為把給從跟同即並且或等其該此若乃是有';
const GENERIC = /股票|公開發行|非公開發行|上市|上櫃|興櫃|外國|本國|保險|證券|關係|控股|投資|發行|新設|存續|消滅|被|股份有限|有限|子|母|他|一|該|此|本|其|貴|某|各/g;
const MONEY = /(?:新臺幣|新台幣|台幣|臺幣|美金|美元|人民幣|日圓|NT\$|US\$|\$)?\s*(?:[\d０-９]{1,3}(?:[,，][\d０-９]{3})+|[\d０-９]+)(?:\.\d+)?\s*(?:萬|億|千)?\s*元|[一二三四五六七八九十百千萬億零〇兩]{2,}元/g;
const DATE = /(?:民國|西元)?\s*(?:\d{2,4}|[一二三四五六七八九十百〇]{2,4})\s*年\s*(?:\d{1,2}|[一二三四五六七八九十]{1,3})\s*月(?:\s*(?:\d{1,2}|[一二三四五六七八九十]{1,3})\s*日)?|(?<![\d年])\d{1,2}\s*月\s*\d{1,2}\s*日/g;
const PII = [['身分證號', /[A-Z][12]\d{8}/g], ['電話', /09\d{2}[-\s]?\d{3}[-\s]?\d{3}|0\d{1,2}-\d{3,4}-\d{4}/g], ['帳號', /帳號[：:\s]*[\d-]{8,}/g],
  ['地址', /[一-鿿]{2}[市縣][一-鿿]{1,3}[區鄉鎮市][一-鿿\d]{1,8}[路街道][一-鿿\d段巷弄之-]{0,12}\d+號(?:\d+樓)?(?:之\d+)?/g]];
const NOTCODE = /自己|知己|異己|己見|一己|利己|克己|辛苦|辛勞|艱辛|辛辣|辛酸|園丁|壯丁|人丁|丁字|丁點|指甲|甲級|盔甲|裝甲|甲板|甲狀|甲醛|乙級|乙醇|乙烯|丙級|丙烯|甲子|庚子|辛亥|戊戌|甲乙丙丁|一丁/;

// 關係詞 → 法律關係（條文是檢索起點，仍需人工判斷）。dir:'rev' 表示關係詞在被動方（受僱、受騙）
const REL = [
  ['借款', '消費借貸', /借款|借貸|貸與|借給|借予|借錢|週轉|周轉|借用.{0,3}(?:金|錢|元)/, [['民法', '474'], ['民法', '478']]],
  ['買賣', '買賣', /買賣|購買|購入|出售|售予|賣給|賣予|出賣|買受|價金|訂購/, [['民法', '345'], ['民法', '348'], ['民法', '367']]],
  ['租賃', '租賃', /租賃|承租|出租|租金|租用/, [['民法', '421'], ['民法', '439']]],
  ['贈與', '贈與', /贈與|贈送/, [['民法', '406']]],
  ['委任', '委任', /委任|委託|代為處理|代辦/, [['民法', '528'], ['民法', '535']]],
  ['僱傭', '僱傭', /僱用|雇用|聘僱|聘用/, [['民法', '482'], ['民法', '188']]],
  ['受僱', '僱傭', /受僱|受雇|任職於|擔任.{0,6}(?:員工|職員|司機|會計|經理|漁工|船員|店員)/, [['民法', '482'], ['民法', '188']], 'rev'],
  ['承攬', '承攬', /承攬|承包|工程款|裝修/, [['民法', '490'], ['民法', '505']]],
  ['保證', '保證', /保證人|連帶保證|擔任保證|作保/, [['民法', '739'], ['民法', '745']]],
  ['抵押', '抵押權', /抵押/, [['民法', '860']]],
  ['質押', '質權', /質押|質權|設質/, [['民法', '884']]],
  ['代理', '代理', /代理|以.{1,6}名義/, [['民法', '103'], ['民法', '170']]],
  ['合夥', '合夥', /合夥|共同出資/, [['民法', '667']]],
  ['寄託', '寄託', /寄託|寄放/, [['民法', '589']]],
  ['和解', '和解', /和解|調解成立/, [['民法', '736']]],
  ['票據', '票據關係', /本票|支票|匯票|背書/, [['票據法', '5']]],
  ['婚姻', '婚姻', /結婚|離婚|夫妻/, [['民法', '1001'], ['民法', '1052']]],
  ['繼承', '繼承', /繼承|遺產|遺囑/, [['民法', '1138'], ['民法', '1148']]],
  ['投保', '保險契約', /投保|要保|保險契約|保費/, [['保險法', '1'], ['保險法', '21']]],
  ['投資', '投資／持股', /投資|持股|入股|增資|認股|轉投資/, [['公司法', '13']]],
  ['金流', '金流', /匯款|匯入|匯至|轉帳|轉匯|轉入|提領|交付.{0,6}(?:現金|款|元)|給付|支付|付款|收受|收取/, []],
  ['詐欺', '詐欺', /詐騙|詐欺|詐取|佯稱|假冒|騙取|謊稱|施用詐術/, [['中華民國刑法', '339'], ['民法', '184'], ['民法', '92']]],
  ['受騙', '詐欺', /受騙|被騙|遭騙|陷於錯誤/, [['中華民國刑法', '339'], ['民法', '92']], 'rev'],
  ['侵占', '侵占', /侵占|侵吞|據為己有/, [['中華民國刑法', '335'], ['中華民國刑法', '336']]],
  ['背信', '背信', /背信|違背.{0,6}任務/, [['中華民國刑法', '342']]],
  ['偽造', '偽造文書', /偽造|變造|冒用.{0,4}(?:名義|印章)|盜蓋/, [['中華民國刑法', '210'], ['中華民國刑法', '216']]],
  ['竊盜', '竊盜', /竊取|竊盜|偷竊|偷走/, [['中華民國刑法', '320']]],
  ['傷害', '傷害', /毆打|打傷|踹|揮拳|攻擊|撞倒|撞向|刺傷|砍傷|傷害/, [['中華民國刑法', '277'], ['民法', '184'], ['民法', '195']]],
  ['恐嚇', '恐嚇', /恐嚇|威脅|脅迫/, [['中華民國刑法', '305'], ['中華民國刑法', '346']]],
  ['妨害自由', '妨害自由', /剝奪.{0,4}自由|拘禁|禁食|限制.{0,4}行動|強迫/, [['中華民國刑法', '302'], ['中華民國刑法', '304']]],
  ['損害賠償', '損害賠償', /損害賠償|請求.{0,6}(?:賠償|給付|返還)/, [['民法', '184'], ['民法', '213']]],
  ['解除', '契約解除／終止', /解除.{0,4}(?:契約|合約|買賣|租約)|終止.{0,4}(?:契約|合約|租約|委任|僱傭)/, [['民法', '254'], ['民法', '259']]],
  ['阻止', '不作為', /不阻止|未阻止|從不阻止|袖手旁觀|未加阻止/, [['中華民國刑法', '15']]],
  ['責罵', '其他行為', /責罵|辱罵|斥責|勸戒|指責/, [['中華民國刑法', '309']]],
];
const LAW_IDS = { '民法': '708175a0', '中華民國刑法': '86abb8ae', '票據法': '2f7e2781', '公司法': '6a573edc', '證券交易法': '8e747ccc', '保險法': '2051911f', '刑事訴訟法': 'fddd83b2', '民事訴訟法': '68a0bd26' };
const PCODES = '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥'.split('');
const OCODES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const isCode = n => /^(?:[甲乙丙丁戊己庚辛壬癸][一二三1-9]?|[A-Z][1-9]?)$/.test(n);
const isOrgCode = n => /^(?:[甲乙丙丁戊己庚辛壬癸A-Z][1-9]?)(?:股份有限公司|有限公司|公司|銀行|保險公司|商行)$/.test(n);

function splitSents(text) {
  const out = []; let start = 0; const re = /[。！？；!?]+|\n+/g; let m;
  while ((m = re.exec(text))) { const s = text.slice(start, m.index + m[0].length); if (s.trim()) out.push({ s: s.trim(), a: start }); start = m.index + m[0].length; }
  if (text.slice(start).trim()) out.push({ s: text.slice(start).trim(), a: start });
  return out;
}
function grabName(t, i) {
  const sn = COMPOUND.find(c => t.startsWith(c, i)); let j = i + (sn ? 2 : 1);
  if (!sn && !SURNAME.includes(t[i])) return null;
  let n = 0; while (n < 2 && j < t.length && /[一-鿿○Ｏ〇]/.test(t[j]) && !STOP.includes(t[j])) { j++; n++; }
  return n ? t.slice(i, j) : null;
}

function entities(text) {
  const ents = {};
  const add = (name, type, role) => { name = name.trim(); if (!name || name.length > 24) return; const e = ents[name] || (ents[name] = { name, type, roles: new Set() }); if (type === 'org') e.type = 'org'; if (role) e.roles.add(role); };
  // 1. 組織（先做，供後面排除）
  const orgRe = new RegExp(ORG_SUF, 'g'); let m, lastEnd = 0;
  while ((m = orgRe.exec(text))) {
    let a = m.index, k = 0; while (a > lastEnd && k < 14 && !ORG_STOP.includes(text[a - 1]) && !/\s/.test(text[a - 1])) { a--; k++; }
    lastEnd = m.index + m[0].length;
    let nm = text.slice(a, lastEnd).replace(new RegExp('^(?:' + ROLES + ')'), '').replace(/^(?:請問|若|如|而|惟|但|則|並|且|即|又|及|另|由|經|將|於|為|向|對|與|和|擬|欲|投資|轉投資|收購|併購|一家|一間|這家|那家)+/, '');
    nm = nm.replace(/^.*(?:提出|檢附|提供|寄送|送交|委請|聘請|就讀於?|任職於?|前往|轉至|匯至|匯入|存入|向|至|到|在|於|據)(?=[\u4e00-\u9fffA-Z].{1,})/, '');
    const cm = nm.match(/(?:[A-Z][1-9]?|[甲乙丙丁戊己庚辛壬癸])(?:股份有限公司|有限公司|保險公司|公司|銀行|商行)$/); if (cm) nm = cm[0];
    if (/(?:法院|政府|檢察署|警察局|分局|派出所|調查局|國稅局|公所)$/.test(nm) && !/^(?:臺灣|台灣|福建|最高|智慧財產|[\u4e00-\u9fff]{1,3}(?:市|縣|鄉|鎮|區))/.test(nm)) continue;
    const core = nm.replace(new RegExp('(?:' + ORG_SUF + ')$'), '').replace(GENERIC, '');
    if (nm.length >= 3 && core.length >= 1 && !/^(?:下稱|簡稱|以下稱|目前|故|未|亦|現任|主導|擬|出清|另|係|乃|均|皆|並|且|而|則|但|惟|又|再|已|曾|將|於|在|向|對|為|與|和|及|自|從|由|經|因|所)/.test(nm)) add(nm, 'org');
  }
  const orgNames = Object.keys(ents);
  const inOrg = i => orgNames.some(o => { let p = text.indexOf(o); while (p >= 0) { if (i >= p && i < p + o.length) return true; p = text.indexOf(o, p + 1); } return false; });
  // 2. 角色＋姓名／代號／遮名
  const roleRe = new RegExp('(' + ROLES + ')(?:即|兼)?', 'g');
  while ((m = roleRe.exec(text))) { const i = m.index + m[0].length, role = m[1]; if (inOrg(m.index)) continue;
    const rest = text.slice(i, i + 8);
    const ph = rest.match(/^(?:[甲乙丙丁戊己庚辛壬癸](?:[1-9]|[一二三](?=[、，。；：與及和向對由被將在於的為把給從跟同即並或等之]))?|[A-Z][1-9]?)/);
    if (ph && !ORGHEAD.test(rest.slice(ph[0].length))) { add(ph[0], 'person', role); continue; }
    const mk = rest.match(/^[一-鿿][○Ｏ〇OoＸX×＊*]{1,2}[一-鿿]?/); if (mk) { add(mk[0], 'person', role); continue; }
    const nm = grabName(text, i); if (nm && !inOrg(i)) add(nm, 'person', role);
  }
  // 2b. 姓名＋職稱（王大明律師、陳○○法官）
  for (const x of text.matchAll(/(律師|法官|檢察官|書記官|司法事務官|先生|小姐|女士|董事長|總經理|副總經理|經理|醫師|教授|議員|委員|市長|局長|處長|科長|主任|會計師|代書|地政士)/g)) {
    const i = x.index; if (inOrg(i)) continue;
    for (const L of [3, 2, 4]) { const nm = text.slice(i - L, i); if (nm.length < L) continue;
      const sn = COMPOUND.some(c => nm.startsWith(c)) || SURNAME.includes(nm[0]);
      if (sn && /^[\u4e00-\u9fff○Ｏ〇]+$/.test(nm) && ![...nm.slice(1)].some(ch => STOP.includes(ch))) { add(nm, 'person', x[1]); break; } }
  }
  // 3. 遮名
  for (const x of text.matchAll(/[一-鿿][○Ｏ〇ＯＸ×＊*]{1,2}([一-鿿])?/g)) { let n = x[0]; if (x[1] && STOP.includes(x[1])) n = n.slice(0, -1); if (!inOrg(x.index)) add(n, 'person'); }
  // 4. 甲乙丙…與 A、B 代號
  for (const x of text.matchAll(/[甲乙丙丁戊己庚辛壬癸](?:[1-9](?![\d年月日])|[一二三](?=[、，。；：與及和向對由被將在於的為把給從跟同即並或等之]))?/g)) {
    const i = x.index; if (inOrg(i)) continue;
    if (NOTCODE.test(text.slice(Math.max(0, i - 2), i + 3))) continue;
    if (ORGHEAD.test(text.slice(i + x[0].length))) continue;
    add(x[0], 'person');
  }
  for (const x of text.matchAll(/(?<![A-Za-z0-9])([A-Z][1-9]?)(?![A-Za-z0-9])/g)) { if (inOrg(x.index) || ORGHEAD.test(text.slice(x.index + x[0].length))) continue; add(x[1], 'person'); }
  // 5. 計次
  const out = Object.values(ents).map(e => ({ ...e, roles: [...e.roles], n: text.split(e.name).length - 1, first: text.indexOf(e.name) })).filter(e => e.n > 0);
  // 同一組織不同寫法（A股份有限公司／A公司）→ 合併
  const alias = {};
  const orgs2 = out.filter(e => e.type === 'org');
  for (const e of orgs2) { const tail = orgs2.find(o => o !== e && o.name.length >= 4 && e.name.endsWith(o.name)); if (tail) alias[e.name] = tail.name; }
  for (const e of out.filter(e => e.type === 'org')) { const core = e.name.replace(/股份有限公司$|有限公司$/, '公司'); if (core !== e.name && out.some(o => o.name === core)) alias[e.name] = core; }
  return { list: out.filter(e => !alias[e.name]), alias };
}

function codes(ents) {
  const map = {}; let pi = 0, oi = 0;
  const usedP = new Set(ents.filter(e => isCode(e.name)).map(e => e.name[0]));
  const usedO = new Set(ents.filter(e => isOrgCode(e.name)).map(e => e.name[0]));
  for (const e of ents.slice().sort((a, b) => a.first - b.first)) {
    if (isCode(e.name) || isOrgCode(e.name)) { map[e.name] = e.name; continue; }
    if (e.type === 'person') { while (usedP.has(PCODES[pi])) pi++; map[e.name] = PCODES[pi++] || ('人' + pi); }
    else { while (usedO.has(OCODES[oi])) oi++; const suf = /銀行/.test(e.name) ? '銀行' : (e.name.match(/(地方法院|高等法院|法院|檢察署|市政府|縣政府|公所|警察局|派出所|醫院|診所|大學|學校|基金會|協會)$/) || [, '公司'])[1]; map[e.name] = (OCODES[oi++] || 'Z') + suf; }
  }
  return map;
}

function analyze(text, opt = {}) {
  text = text.replace(/\r/g, '').replace(/[ \t　]+/g, ' ').trim();
  const { list, alias } = entities(text);
  // 使用者手動加的人、手動合併：重新分析時保留
  for (const [k, v] of Object.entries(opt.alias || {})) if (k !== v && text.includes(k)) { alias[k] = v; const i = list.findIndex(e => e.name === k); if (i >= 0 && list.some(e => e.name === v)) list.splice(i, 1); }
  for (const x of opt.extra || []) if (!list.some(e => e.name === x.name) && !alias[x.name] && text.includes(x.name)) list.push({ name: x.name, type: x.type, roles: [], n: text.split(x.name).length - 1 });
  for (const e of list) if (alias[e.name]) alias[e.name] = undefined;
  for (const k of Object.keys(alias)) if (!alias[k]) delete alias[k];
  const map = Object.assign(codes(list), opt.map || {});
  const pii = []; for (const [k, re] of PII) for (const x of text.matchAll(re)) pii.push({ kind: k, raw: x[0], at: x.index });
  const sents = splitSents(text);
  const names = [...list.map(e => e.name), ...Object.keys(alias)].sort((a, b) => b.length - a.length);
  const canon = n => alias[n] || n;
  const hitsIn = s => { const out = [], used = []; for (const n of names) { let i = s.indexOf(n); while (i >= 0) { if (!used.some(([a, b]) => i < b && i + n.length > a)) { out.push({ name: canon(n), at: i, len: n.length }); used.push([i, i + n.length]); } i = s.indexOf(n, i + 1); } } return out.sort((a, b) => a.at - b.at); };
  const raw = [], events = [], roleAdd = {};
  sents.forEach((st, si) => {
    const s = st.s, hs = hitsIn(s), who = [...new Set(hs.map(h => h.name))];
    const money = [...s.matchAll(MONEY)].map(x => x[0].trim()), date = (s.match(DATE) || [])[0];
    if (date || money.length) events.push({ si, date: date ? date.replace(/\s/g, '') : '', who, money });
    if (!who.length) return;
    // 子句：以逗號切；主詞沿用前一子句
    const cl = []; let a = 0; for (const mm of s.matchAll(/[，,：:]/g)) { cl.push([a, mm.index]); a = mm.index + 1; } cl.push([a, s.length]);
    let subj = null, subjG = []; let any = false;
    for (const [ca, cb] of cl) {
      const ch = hs.filter(h => h.at >= ca && h.at < cb);
      for (const [lab, legal, re, laws, dir] of REL) {
        const seg = s.slice(ca, cb); const k = seg.match(re); if (!k) continue;
        const kAt = ca + k.index;
        let before = ch.filter(h => h.at < kAt), after = ch.filter(h => h.at > kAt);
        let from = before.length ? before[before.length - 1].name : null, to = after.length ? after[0].name : null;
        const pas = s.slice(Math.max(ca, kAt - 10), kAt).match(/(?:被|遭|遭到|受到|受)([^，。]{0,6})$/);
        if (pas && before.length >= 2) { from = before[before.length - 1].name; to = before[before.length - 2].name; }
        else if (pas && before.length === 1 && !after.length) { to = before[0].name; from = null; }
        if (!from && !pas) from = subj;
        if (dir === 'rev') { // 受僱、受騙：主詞是被動方；原文沒寫另一方就不猜，記在人物身上
          const passive = from ? [from, ...(before.length ? [] : subjG.filter(x => x !== from))] : [];
          if (!to) { passive.forEach(x => (roleAdd[x] = roleAdd[x] || new Set()).add(lab)); any = any || passive.length > 0; continue; }
          const t = to; to = from; from = t; }
        if (!to) { const o = who.filter(w => w !== from); if (o.length === 1 && from && !pas) to = o[0]; }
        if (from && to && from !== to) { raw.push({ si, from, to, kind: lab, legal, laws, kw: k[0], money, date: date || '' }); any = true;
          // 「乙、丙均受僱」：並列主詞各建一條
          const grp = before.slice(0, -1).filter(h => /^[、及和與]$/.test(s[h.at + h.len] || ''));
          for (const g of grp) if (g.name !== to) raw.push({ si, from: dir === 'rev' ? from : g.name, to: dir === 'rev' ? g.name : to, kind: lab, legal, laws, kw: k[0], money, date: date || '' });
        }
      }
      if (ch.length) { subj = ch[0].name; subjG = ch.filter((h, j) => j === 0 || /^[、及和與]$/.test(s[ch[j - 1].at + ch[j - 1].len] || '')).map(h => h.name); }
    }
    if (!any && who.length >= 2) raw.push({ si, from: who[0], to: who[1], kind: '未分類', legal: '', laws: [], kw: '', money, date: date || '' });
  });
  const merged = {};
  for (const e of raw) { const k = [e.from, e.to, e.kind].join('|'); if (!merged[k]) merged[k] = { ...e, sis: [e.si], money: [...e.money] }; else { if (!merged[k].sis.includes(e.si)) merged[k].sis.push(e.si); merged[k].money.push(...e.money); } }
  const edges = Object.values(merged).map((e, i) => ({ id: 'e' + i, from: e.from, to: e.to, kind: e.kind, legal: e.legal, laws: e.laws, kw: e.kw, money: [...new Set(e.money)], date: e.date, sis: e.sis, auto: true }));
  const nodes = list.map(e => ({ id: e.name, name: e.name, code: map[e.name] || e.name, type: e.type, roles: [...new Set([...e.roles, ...(roleAdd[e.name] || [])])], n: e.n, alias: Object.keys(alias).filter(k => alias[k] === e.name) }));
  const covered = new Set(edges.flatMap(e => e.sis));
  const cnt = i => new Set(hitsIn(sents[i].s).map(h => h.name)).size;
  const withEnt = sents.map((_, i) => i).filter(i => cnt(i) >= 1), multi = withEnt.filter(i => cnt(i) >= 2);
  const mention = {}; sents.forEach((st, i) => hitsIn(st.s).forEach(h => { (mention[h.name] = mention[h.name] || new Set()).add(i); }));
  nodes.forEach(n => n.sis = [...(mention[n.id] || [])]);
  return { text, sents, nodes, edges, events, pii, map, alias,
    coverage: { total: sents.length, withEnt: withEnt.length, multi: multi.length, inGraph: multi.filter(i => covered.has(i)).length, notInGraph: multi.filter(i => !covered.has(i)), noEnt: sents.map((_, i) => i).filter(i => !cnt(i)) } };
}

function deidentify(text, nodes, pii) {
  let t = text; for (const p of pii || []) t = t.split(p.raw).join('〔' + p.kind + '〕');
  const pairs = []; for (const n of nodes) { if (n.code && n.code !== n.name) { pairs.push([n.name, n.code]); for (const a of n.alias || []) pairs.push([a, n.code]); } }
  pairs.sort((a, b) => b[0].length - a[0].length);
  for (const [a, b] of pairs) t = t.split(a).join('\u0000' + b + '\u0001');
  return t.replace(/[\u0000\u0001]/g, '');
}

const API = { analyze, entities, codes, deidentify, splitSents, REL, LAW_IDS };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else G.FM = API;
})(typeof window !== 'undefined' ? window : globalThis);
