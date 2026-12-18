// 纯逻辑单元测试：用 brace-matching 从源码抽取函数体，在 Node 中执行。
// 只测不依赖 DOM 的函数；依赖 DOM 的部分交给 integration.test.js（真实 Chrome）。
const fs = require('fs');
const path = require('path');

const SRC = fs.readFileSync(path.join(__dirname, '..', '问卷星.js'), 'utf8');

let pass = 0, fail = 0;
const failures = [];
function ok(cond, name, extra) {
  if (cond) { pass++; }
  else { fail++; failures.push(name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); }
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra !== undefined ? '  ' + JSON.stringify(extra) : ''}`);
}
function eq(actual, expected, name) {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  ok(a === b, name, { actual, expected });
}

// 抽取顶层 function 定义
function pull(name) {
  const start = SRC.indexOf(`function ${name}(`);
  if (start < 0) throw new Error('未找到函数: ' + name);
  let i = SRC.indexOf('{', start), depth = 0;
  for (; i < SRC.length; i++) {
    if (SRC[i] === '{') depth++;
    else if (SRC[i] === '}') { depth--; if (!depth) break; }
  }
  return SRC.slice(start, i + 1);
}
function pullConst(name) {
  const idx = SRC.indexOf(`const ${name} =`);
  if (idx < 0) throw new Error('未找到常量: ' + name);
  // 处理数组/对象字面量多行
  let i = SRC.indexOf('=', idx) + 1;
  let depth = 0, started = false;
  for (; i < SRC.length; i++) {
    const c = SRC[i];
    if (c === '[' || c === '{' || c === '(') { depth++; started = true; }
    else if (c === ']' || c === '}' || c === ')') { depth--; }
    else if (c === ';' && started && depth === 0) break;
    else if (c === '\n' && !started) {
      // 简单字面量（正则/数字）
      const rest = SRC.slice(i + 1).trimStart();
      if (!/^[.[({]/.test(rest)) break;
    }
  }
  return SRC.slice(idx, i + 1);
}
function globalize(code) {
  return code.replace(/^(\s*)(async )?function (\w+)\(/, (m, ind, asy, nm) => `${ind}globalThis.${nm} = ${asy || ''}function ${nm}(`);
}

// ===== 加载被测函数 =====
const sandbox = {};
function load(...names) {
  for (const n of names) {
    const body = pull(n);
    // 把函数内引用的其他顶层函数也转为 global 调用
    eval(globalize(body));
  }
}
globalThis.randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

// 常量
eval(pullConst('ID_CARD_WEIGHTS').replace('const ID_CARD_WEIGHTS', 'globalThis.ID_CARD_WEIGHTS'));
eval(pullConst('ID_CARD_CHECK_CODES').replace('const ID_CARD_CHECK_CODES', 'globalThis.ID_CARD_CHECK_CODES'));
eval(pullConst('SPEED_FACTORS').replace('const SPEED_FACTORS', 'globalThis.SPEED_FACTORS'));
eval(pullConst('PLACEHOLDER_OPTION_PATTERN').replace('const PLACEHOLDER_OPTION_PATTERN', 'globalThis.PLACEHOLDER_OPTION_PATTERN'));
eval(pullConst('TYPE_LABELS').replace('const TYPE_LABELS', 'globalThis.TYPE_LABELS'));
eval(pullConst('TEXT_REQUIREMENT_LABELS').replace('const TEXT_REQUIREMENT_LABELS', 'globalThis.TEXT_REQUIREMENT_LABELS'));
eval(pullConst('TEXT_REQUIREMENT_TAGS').replace('const TEXT_REQUIREMENT_TAGS', 'globalThis.TEXT_REQUIREMENT_TAGS'));
eval(pullConst('EXCLUSIVE_SHORT_PATTERN').replace('const EXCLUSIVE_SHORT_PATTERN', 'globalThis.EXCLUSIVE_SHORT_PATTERN'));
eval(pullConst('EXCLUSIVE_PHRASE_PATTERN').replace('const EXCLUSIVE_PHRASE_PATTERN', 'globalThis.EXCLUSIVE_PHRASE_PATTERN'));

load('cleanText', 'clampScore', 'escapeHtml', 'trimOptionPrefix', 'dedupeTexts',
  'computeIdCardChecksum', 'isValidIdCard', 'isContentAllowedForRequirement',
  'generateValueForRequirement', 'suggestGapfillValue', 'randomInt',
  'pickWeightedIndex', 'pickMultipleIndices', 'allocateShares', 'distributeRatiosToTotal',
  'distributeCountsEvenly', 'fisherYatesShuffle', 'parseRelations',
  'normalizeDistributionMode', 'getQuestionTypeLabel', 'formatRequirementHint',
  'readNumericBound', 'getMatrixRowIndexBase', 'getMatrixQuotaRowIndex',
  'isExclusiveOptionLabel', 'resolveExclusiveIndices', 'extractLetterChoices',
  'suggestInlineValueByLabel', 'mergeConfig', 'findMatchingQuestion', 'mergeOptionFills');

// 需要别名的
globalThis.isElementVisible = () => true;

console.log('===== 1. 文本清洗 =====');
eq(cleanText('  a\n\tb  '), 'a b', 'cleanText 折叠空白');
eq(cleanText(null), '', 'cleanText 处理 null');
eq(trimOptionPrefix('A. 选项一'), '选项一', 'trimOptionPrefix 去字母前缀');
eq(trimOptionPrefix('1、选项'), '选项', 'trimOptionPrefix 去数字前缀');
eq(trimOptionPrefix('选项一*'), '选项一', 'trimOptionPrefix 去尾部星号');
eq(trimOptionPrefix('（请填写）mL*'), '（请填写）mL', 'trimOptionPrefix 复合选项');
eq(dedupeTexts(['a', 'a', ' b ', 'b', '']), ['a', 'b'], 'dedupeTexts 去重去空');
eq(escapeHtml('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;', 'escapeHtml 转义 XSS');

console.log('\n===== 2. 数值钳制 =====');
eq(clampScore(50, 1), 50, 'clampScore 正常值');
eq(clampScore(-5, 1), 0, 'clampScore 下界');
eq(clampScore(150, 1), 100, 'clampScore 上界');
eq(clampScore('abc', 42), 42, 'clampScore 非数字回退');
// 注意：Number(null) === 0，所以 clampScore(null, 7) 返回 0 而非 7。
// 这是既有语义（null 被当作 0 分），不改动，仅记录以避免误判为回归。
eq(clampScore(null, 7), 0, 'clampScore null 按 0 处理（既有语义）');
eq(clampScore(undefined, 7), 7, 'clampScore undefined 回退 fallback');

console.log('\n===== 3. 身份证 =====');
for (let i = 0; i < 200; i++) {
  const id = generateValueForRequirement('idcard', null);
  if (!isValidIdCard(id)) { ok(false, '生成的身份证应全部合法', id); break; }
}
ok(true, '生成 200 个身份证全部通过自身校验');
ok(!isValidIdCard('110101195309115197'), '校验位错误的号码被拒');
ok(isValidIdCard('11010519491231002X'), '合法号码通过');
ok(!isValidIdCard('11010119900307123456'), '19 位被拒');
ok(!isValidIdCard(''), '空串被拒');

console.log('\n===== 4. 校验类型过滤 =====');
ok(isContentAllowedForRequirement('12', 'number'), 'number 接受整数');
ok(isContentAllowedForRequirement('12.5', 'number'), 'number 接受小数');
ok(!isContentAllowedForRequirement('12a', 'number'), 'number 拒绝混合');
ok(isContentAllowedForRequirement('13800138000', 'phone'), 'phone 接受合法手机号');
ok(!isContentAllowedForRequirement('12345678901', 'phone'), 'phone 拒绝非法号段');
ok(isContentAllowedForRequirement('a@b.com', 'email'), 'email 接受');
ok(!isContentAllowedForRequirement('a@b', 'email'), 'email 拒绝无域名后缀');
ok(isContentAllowedForRequirement('任何文本', 'text'), 'text 全接受');

console.log('\n===== 5. 填空组取值 =====');
{
  let okYear = true, okMonth = true, okDay = true;
  for (let i = 0; i < 300; i++) {
    const y = Number(suggestGapfillValue('年'));
    const m = Number(suggestGapfillValue('月'));
    const d = Number(suggestGapfillValue('日'));
    if (!(y >= 1900 && y <= 2010)) okYear = false;
    if (!(m >= 1 && m <= 12)) okMonth = false;
    if (!(d >= 1 && d <= 31)) okDay = false;
  }
  ok(okYear, '年份在合理区间');
  ok(okMonth, '月份 1-12');
  ok(okDay, '日期 1-31');
}

console.log('\n===== 6. 权重抽取 =====');
{
  // 权重 [0,0,5] 必须只选到 index 2
  let allThird = true;
  for (let i = 0; i < 300; i++) {
    if (pickWeightedIndex([0, 0, 5]) !== 2) { allThird = false; break; }
  }
  ok(allThird, 'pickWeightedIndex 尊重零权重');
  ok(pickWeightedIndex([]) === 0, 'pickWeightedIndex 空数组返回 0');
  ok(pickWeightedIndex([0, 0, 0]) >= 0, 'pickWeightedIndex 全零不崩');
  ok(pickWeightedIndex(null) === 0, 'pickWeightedIndex null 不崩');
}
{
  // 多选：不能返回重复索引
  let dup = false, outOfRange = false;
  for (let i = 0; i < 300; i++) {
    const r = pickMultipleIndices([1, 1, 1, 1, 1], 1, 3);
    if (new Set(r).size !== r.length) dup = true;
    if (r.some((x) => x < 0 || x > 4)) outOfRange = true;
  }
  ok(!dup, 'pickMultipleIndices 无重复索引');
  ok(!outOfRange, 'pickMultipleIndices 索引在范围内');
  eq(pickMultipleIndices([], 1, 2), [], 'pickMultipleIndices 空数组');
  // min=max 时必须严格等于
  let exact = true;
  for (let i = 0; i < 100; i++) {
    if (pickMultipleIndices([1, 1, 1, 1], 2, 2).length !== 2) { exact = false; break; }
  }
  ok(exact, 'pickMultipleIndices min=max 时数量精确');
}

console.log('\n===== 7. 占比分配 =====');
{
  for (const total of [100, 50, 7, 1]) {
    const r = distributeRatiosToTotal(5, total);
    const sum = r.reduce((a, b) => a + b, 0);
    ok(sum === total, `distributeRatiosToTotal(5, ${total}) 合计等于 total`, { got: sum, r });
  }
  for (const n of [1, 2, 3, 10]) {
    const r = distributeCountsEvenly(n, 10);
    ok(r.length === n && r.reduce((a, b) => a + b, 0) === 10,
      `distributeCountsEvenly(${n}, 10) 正确`, r);
  }
  eq(distributeCountsEvenly(0, 10), [], 'distributeCountsEvenly 0 项');
}

console.log('\n===== 8. 关联题解析（问卷星真实语法） =====');
// jqmobo2.js 的 handleItemRelation 用 | 表示 AND，$ 表示 OR，组内分号表示任选。
eq(parseRelations({ getAttribute: () => '14,1' }), [{ topicId: '14', optionIndex: 1 }], 'parseRelations 单条');
eq(parseRelations({ getAttribute: () => '14,1;3' }),
  [{ topicId: '14', optionIndex: 1 }, { topicId: '14', optionIndex: 3 }], 'parseRelations 分号=同题多选项');
eq(parseRelations({ getAttribute: () => '6,2|7,2;3' }),
  [{ topicId: '6', optionIndex: 2, andGroup: 0 }, { topicId: '7', optionIndex: 2, andGroup: 1 }, { topicId: '7', optionIndex: 3, andGroup: 1 }],
  'parseRelations 竖线=跨题 AND（旧实现整条丢弃）');
eq(parseRelations({ getAttribute: () => '152,2;3$153,2;3' }),
  [{ topicId: '152', optionIndex: 2 }, { topicId: '152', optionIndex: 3 },
   { topicId: '153', optionIndex: 2 }, { topicId: '153', optionIndex: 3 }],
  'parseRelations 美元符=跨题 OR（旧实现拼成 3153）');
eq(parseRelations({ getAttribute: () => '0' }), [], 'parseRelations 0 视为无条件');
eq(parseRelations({ getAttribute: () => '' }), [], 'parseRelations 空');
eq(parseRelations({ getAttribute: () => '14' }), [], 'parseRelations 缺选项号');
eq(parseRelations({ getAttribute: () => '14,abc' }), [], 'parseRelations 非数字选项号');
eq(parseRelations({ getAttribute: () => null }), [], 'parseRelations null');

console.log('\n===== 9. 洗牌 =====');
{
  const src = [1, 2, 3, 4, 5];
  const out = fisherYatesShuffle(src);
  ok(out.length === 5 && JSON.stringify([...out].sort()) === JSON.stringify(src), 'shuffle 元素不丢');
  ok(JSON.stringify(src) === JSON.stringify([1, 2, 3, 4, 5]), 'shuffle 不修改原数组');
}

console.log('\n===== 10. 分布模式 =====');
eq(normalizeDistributionMode('count'), 'count', 'normalize count');
eq(normalizeDistributionMode('ratio'), 'ratio', 'normalize ratio');
eq(normalizeDistributionMode('垃圾'), 'ratio', 'normalize 非法值回退 ratio');
eq(normalizeDistributionMode(undefined), 'ratio', 'normalize undefined 回退');

console.log('\n===== 11. 题型标签 =====');
eq(getQuestionTypeLabel({ type: 'text', textRequirement: 'phone' }), '号码题', 'phone 标签');
eq(getQuestionTypeLabel({ type: 'text', textRequirement: 'number' }), '数字题', 'number 标签');
eq(getQuestionTypeLabel({ type: 'text', textRequirement: 'text' }), '填空题', 'text 标签');
eq(getQuestionTypeLabel({ type: 'gapfill' }), '填空组', 'gapfill 标签');
eq(getQuestionTypeLabel({ type: 'unknown' }), '未知题型', 'unknown 标签');
eq(getQuestionTypeLabel(null), '未知题型', 'null 不崩');

// ===== 以下为回归测试：每一项都对应一个已修复的真实缺陷 =====

console.log('\n===== 12. 数字题范围（minword/maxword） =====');
{
  // 真实题：verify='数字' minword='0' maxword='10'。
  // 旧实现只读 input.min / input.max，取不到就退化成 0~99999，几乎必定越界。
  const input = {
    getAttribute: (name) => {
      const attrs = { minword: '0', maxword: '10' };
      return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null;
    }
  };
  let inRange = true, seenMax = false;
  for (let i = 0; i < 500; i++) {
    const v = Number(generateValueForRequirement('number', input));
    if (!(v >= 0 && v <= 10)) { inRange = false; break; }
    if (v === 10) seenMax = true;
  }
  ok(inRange, 'minword/maxword 约束下 500 次生成全部落在 [0,10]');
  ok(seenMax, '上界 10 可达（不是永远取不到边界）');
  eq(readNumericBound(input, ['maxword', 'max'], NaN), 10, 'readNumericBound 优先 maxword');
  eq(readNumericBound({ getAttribute: () => null }, ['maxword', 'max'], 7), 7, 'readNumericBound 全缺失时回退');
  // 标准 min/max 仍作为兜底
  const stdInput = {
    getAttribute: (name) => (name === 'max' ? '5' : name === 'min' ? '2' : null)
  };
  let stdOk = true;
  for (let i = 0; i < 300; i++) {
    const v = Number(generateValueForRequirement('number', stdInput));
    if (!(v >= 2 && v <= 5)) { stdOk = false; break; }
  }
  ok(stdOk, '无 minword/maxword 时用 min/max 兜底');
  // 边界写反不能产生非法区间
  const reversed = {
    getAttribute: (name) => (name === 'minword' ? '9' : name === 'maxword' ? '3' : null)
  };
  const rv = Number(generateValueForRequirement('number', reversed));
  ok(Number.isFinite(rv) && rv >= 3, 'min>max 时以 min 为准，不产生非法值', rv);
}

console.log('\n===== 13. 多选零权重 =====');
{
  // 旧实现 Math.max(1, w) 把 0 抬成 1，于是 [0,0,0,100] 选 1 项时
  // 零权重项也有 3/103 ≈ 3% 的概率被选中，用户配的 0 等于失效。
  let leaked = 0;
  for (let i = 0; i < 2000; i++) {
    const r = pickMultipleIndices([0, 0, 0, 100], 1, 1);
    if (r.length !== 1 || r[0] !== 3) leaked++;
  }
  eq(leaked, 0, '选 1 项时永远选唯一正权重项');
  // 多项时正权重项必须始终在内（不因零权重干扰而落空）
  let alwaysHasPositive = true;
  for (let i = 0; i < 500; i++) {
    const r = pickMultipleIndices([0, 0, 0, 100], 2, 2);
    if (!r.includes(3)) { alwaysHasPositive = false; break; }
  }
  ok(alwaysHasPositive, '选 2 项时正权重项始终在内');
  // 明确要求选 2 项但只有一项正权重：用户写下的「2 项」是硬要求（卷面上有 minvalue/maxvalue），
  // 必须回落到零权重项补齐，且不重复。这条只在 minSelections 真的写成 2 时成立。
  let fillOk = true;
  for (let i = 0; i < 200; i++) {
    const r = pickMultipleIndices([0, 0, 0, 100], 2, 2);
    if (r.length !== 2 || new Set(r).size !== 2) { fillOk = false; break; }
  }
  ok(fillOk, 'minSelections 明确为 2 时用零权重项补齐，数量精确且不重复');
  // 卷面没约束项数（minSelections=1、maxSelections=0）时不能自行凑数：
  // 旧实现把上限退化成硬编码的 3，正权重只有「无」时就会拿零权重的「甜点」填坑。
  let overPicked = 0;
  for (let i = 0; i < 2000; i++) {
    const r = pickMultipleIndices([0, 0, 0, 0, 0, 3, 0], 1, 0);
    if (r.length !== 1 || r[0] !== 5) overPicked++;
  }
  eq(overPicked, 0, '无项数上限时只选唯一的正权重项，不凑数');
  // 全零权重退化为均等随机，不应崩
  let allZeroOk = true;
  for (let i = 0; i < 200; i++) {
    const r = pickMultipleIndices([0, 0, 0, 0], 1, 2);
    if (!r.length || r.some((idx) => idx < 0 || idx > 3)) { allZeroOk = false; break; }
  }
  ok(allZeroOk, '全零权重均等回退，不崩且索引合法');
}

console.log('\n===== 14. 矩阵配额行号 =====');
{
  const mkRow = (rowindex) => ({ getAttribute: (name) => (name === 'rowindex' ? rowindex : null) });
  // 真实存档（Qw71Alf / desktop_page / mobile_page）里 rowindex 都是 0 起。
  // 旧实现做 parsed > 0 ? parsed - 1 : parsed，把 0..9 映射成 0,0,1,2,...,8，
  // 导致第 1、2 行共用配额行 0，最后一行永远用不到自己的配额。
  const zeroBased = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(mkRow);
  eq(getMatrixRowIndexBase(zeroBased), 0, '0 起页面识别为 base=0');
  const mapped0 = zeroBased.map((row, i) => getMatrixQuotaRowIndex(row, i, 0));
  eq(mapped0, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], '0 起页面行号与原值一一对应');
  // 若某版本是 1 起，按整题基准换算不应错位
  const oneBased = [1, 2, 3].map(mkRow);
  eq(getMatrixRowIndexBase(oneBased), 1, '1 起页面识别为 base=1');
  eq(oneBased.map((row, i) => getMatrixQuotaRowIndex(row, i, 1)), [0, 1, 2], '1 起页面换算为 0 起配额行');
  // 缺 rowindex 时用 DOM 序号兜底
  eq(getMatrixQuotaRowIndex(mkRow(null), 4, 0), 4, '缺 rowindex 时回退 DOM 序号');
  eq(getMatrixRowIndexBase([]), 0, '无数据行时 base 为 0，不崩');
}

console.log('\n===== 15. 排他项互斥 =====');
{
  // 第 30 题的真实选项表：前 5 项是具体食物，「无」「拒绝回答或不清楚」是排他项。
  const labels = ['油炸食品', '甜点', '吃零食（适量坚果除外）', '经常吃快餐', '喝粥', '无', '拒绝回答或不清楚'];
  ok(isExclusiveOptionLabel('无'), '「无」识别为排他项');
  ok(isExclusiveOptionLabel('拒绝回答或不清楚'), '「拒绝回答或不清楚」识别为排他项');
  ok(isExclusiveOptionLabel('以上都不是'), '「以上都不是」识别为排他项');
  ok(isExclusiveOptionLabel('不适用'), '「不适用」识别为排他项');
  ok(isExclusiveOptionLabel('（无）'), '带括号的「（无）」也能识别');
  ok(isExclusiveOptionLabel('6. 无'), '带序号的「6. 无」也能识别');
  ok(!isExclusiveOptionLabel('无所事事'), '「无所事事」不能误判为排他项');
  ok(!isExclusiveOptionLabel('油炸食品'), '具体食物不是排他项');
  ok(!isExclusiveOptionLabel(''), '空标签不是排他项');

  // 具体项 + 排他项同时命中时保留具体项（排他项的意思是「都不选」，不能和具体项共存）
  eq(resolveExclusiveIndices([1, 5, 6], labels), [1], '甜点 + 无 + 拒绝回答 → 只留甜点');
  eq(resolveExclusiveIndices([5, 6], labels), [5], '只有两个排他项时只留第一个');
  eq(resolveExclusiveIndices([0, 1], labels), [0, 1], '无排他项时原样返回');
  eq(resolveExclusiveIndices([6], labels), [6], '单项不做处理');

  // 端到端：即使权重让两个排他项都被选中，结果也不能同时出现具体项
  let contradiction = 0;
  for (let i = 0; i < 2000; i++) {
    const r = pickMultipleIndices([1, 1, 1, 1, 1, 3, 3], 1, 3, labels);
    const hasRegular = r.some((idx) => !isExclusiveOptionLabel(labels[idx]));
    const hasExclusive = r.some((idx) => isExclusiveOptionLabel(labels[idx]));
    if (hasRegular && hasExclusive) contradiction++;
    if (new Set(r).size !== r.length) contradiction++;
  }
  eq(contradiction, 0, '2000 次抽样都没有「具体项 + 排他项」共存');
}

console.log('\n===== 16. 题干字母枚举 =====');
{
  // 第 30 题的真题干提示：取值格式只写在这里，选项标签没有任何单位信息
  const q30Hint = '请注意填写频率【下列字母】，不同食物的食用频率需要填入对应方框：a. 每天 b. 5-6天/周 c. 3-4天/周 d. 1-2天/周 e. 1-3天/月 f. 少于1天/月';
  eq(extractLetterChoices(q30Hint), ['a', 'b', 'c', 'd', 'e', 'f'], '从题干抽出 a~f 字母枚举');
  eq(extractLetterChoices('频率如何（请填写字母）a. 每天  b. 5-6天/周'), ['a', 'b'], '接受中文括号后的字母');
  eq(extractLetterChoices('无任何枚举'), null, '没有枚举时返回 null');
  eq(extractLetterChoices('a. 只有一个'), null, '只有一项时不算枚举');
  eq(extractLetterChoices(''), null, '空文本返回 null');
  // 关键回归：标签「油炸食品」里没有任何单位，只看标签会退化成数字 1~10
  let allLetters = true;
  for (let i = 0; i < 500; i++) {
    const v = suggestInlineValueByLabel('油炸食品', q30Hint);
    if (!/^[a-f]$/.test(v)) { allLetters = false; break; }
  }
  ok(allLetters, '第 30 题内嵌框只填 a~f 字母，不再填数字');
  // 字母分支必须先于数字分支：「5-6天/周」里的 5、6 不能把答案引到数字上
  let noDigit = true;
  for (let i = 0; i < 500; i++) {
    if (/\d/.test(suggestInlineValueByLabel('甜点', q30Hint))) { noDigit = false; break; }
  }
  ok(noDigit, '题干有字母枚举时不会因「5-6天/周」而退回数字');
  // 不带提示的普通复合题仍按标签单位走，行为不变
  ok(/^\d+$/.test(suggestInlineValueByLabel('（请填写）mL')), '无提示时 mL 仍填数字');
  const liang = Number(suggestInlineValueByLabel('（请填写）两'));
  ok(liang >= 1 && liang <= 5, '「两」仍在 1~5');
}

console.log('\n===== 14. 配置导入不能因缺字段而崩溃（回归） =====');
// 缺陷背景：normalizeImportedConfig 会给每道导入题补 weights: []，但问卷星扫描出的
// 填空组(gapfill)/文本题(text) 根本没有 weights 或 content 字段。旧 mergeConfig 写的是
//     previous.weights.length === question.weights.length
// 读 question.weights.length 时抛 TypeError，被 importConfigFromFile 的 catch 吞成
// 「配置文件解析失败，请检查 JSON 格式」。该缺陷从初始提交(2026-08-05)就存在，
// 因此 0.1.x 到 2.0.2 所有版本都无法导入自己导出的文件。
{
  const scanned = [
    { id: '6', type: 'radio', optionLabels: ['A', 'B'], weights: [1, 1] },
    { id: '31', type: 'text', content: ['页面默认值'], textRequirement: 'number' },
    { id: '5', type: 'gapfill', gapLabels: ['年', '月', '日'], gapValues: ['2000', '1', '1'], rowCount: 3 },
    { id: '223', type: 'matrix', optionLabels: ['A', 'B', 'C'], weights: [1, 1, 1] }
  ];
  // 导入结果：每道题都被归一化成带 weights 数组，text 题则完全没有 content 字段
  const imported = {
    targetCount: 30,
    distributionMode: 'ratio',
    questions: [
      { id: '6', type: 'radio', weights: [5, 0] },
      { id: '31', type: 'text', weights: [] },
      { id: '5', type: 'gapfill', weights: [], gapValues: ['1999', '9', '9'] },
      { id: '223', type: 'matrix', weights: [0, 7, 0] }
    ]
  };

  let merged = null;
  let threw = null;
  try {
    merged = mergeConfig(imported, [], null, scanned);
  } catch (error) {
    threw = error;
  }
  ok(!threw, '含 gapfill/text 的配置导入不再抛异常（旧实现 TypeError）',
    threw ? threw.message : undefined);
  if (merged) {
    const byId = {};
    merged.questions.forEach((q) => { byId[q.id] = q; });
    ok(JSON.stringify(byId['6'].weights) === '[5,0]', '单选权重按导入值生效', byId['6'].weights);
    ok(JSON.stringify(byId['223'].weights) === '[0,7,0]', '矩阵权重按导入值生效', byId['223'].weights);
    ok(Array.isArray(byId['31'].content) && byId['31'].content[0] === '页面默认值',
      'text 题缺 content 时回落到页面默认值，不崩溃', byId['31'].content);
    ok(JSON.stringify(byId['5'].gapValues) === '["1999","9","9"]',
      '填空组沿用导入的 gapValues', byId['5'].gapValues);
  }

  // weights 长度不一致时必须丢弃导入值、保留扫描值（旧行为不能变）
  const mismatch = mergeConfig(
    { distributionMode: 'ratio', questions: [{ id: '6', type: 'radio', weights: [1, 2, 3] }] },
    [], null, [{ id: '6', type: 'radio', optionLabels: ['A', 'B'], weights: [1, 1] }]
  );
  ok(JSON.stringify(mismatch.questions[0].weights) === '[1,1]',
    '权重长度不一致时保留扫描值，不被脏配置覆盖', mismatch.questions[0].weights);

  // 填空组缺 weights 时不能把页面的 gapValues 弄丢
  const noWeights = mergeConfig(
    { distributionMode: 'ratio', questions: [{ id: '5', type: 'gapfill', weights: [] }] },
    [], null, [{ id: '5', type: 'gapfill', gapLabels: ['年'], gapValues: ['2010'], rowCount: 1 }]
  );
  ok(JSON.stringify(noWeights.questions[0].gapValues) === '["2010"]',
    '填空组缺 weights 的导入项仍保留页面 gapValues', noWeights.questions[0].gapValues);
}

console.log(`\n===== ${pass} passed, ${fail} failed =====`);
if (fail) {
  console.log('\n失败项:');
  failures.forEach((f) => console.log('  ' + f));
}
process.exit(fail ? 1 : 0);
