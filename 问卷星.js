// ==UserScript==
// @name         问卷星自动填写助手（增强版）
// @name:zh-CN   问卷星自动填写助手（增强版）
// @name:en      WJX Auto-Fill Assistant (Enhanced)
// @namespace    https://wjx.panel.local
// @version      2.0.6
// @updateLog 2.0.6 - 修复审计发现的 26 类缺陷：提交中断与暂停、成功回执、会话/配额隔离、关联题语义、配置保存、配额边界及题型填写校验。新增 40 项本地定向测试。
// @description  问卷星自动填写助手：自动批量填写并提交问卷，识别 11 类题型（单选/多选/下拉/矩阵/填空/填空组/排序/比重/地区/评分/关联题），按比例或次数配置选项，支持多页问卷、配置导入导出、风控自动暂停。纯前端，不联网、不上传、不收集任何数据。自动批量提交可能触发网站风控，请仅在获得授权的问卷中使用。
// @updateLog 2.0.4 - 只改元信息，不动任何逻辑（断言仍为 215）：① 脚本名由「问卷星答题配置助手」改为「问卷星自动填写助手」。「答题配置助手」是站在实现视角描述内部的配置面板，而用户在脚本平台实际搜的是「问卷星 自动填写」「问卷星 批量 提交」——旧名一个都命中不了，这是唯一能被搜到的字段，等于白放着。新名保留「问卷星」「自动填写」「助手」三个高频词，仍在 16 字内不会被列表页截断。② 同步补 @name:zh-CN / @name:en，让中英文界面各显示对应名称，不再占用 @name 长度。③ @description 开头从「问卷星填写辅助工具：识别常见题型」改为「问卷星自动填写助手：自动批量填写并提交问卷，识别 11 类题型」，把搜索结果里能展示的前 30 字塞满关键词并把题型数写成具体数字——描述前段是 GreasyFork 等平台在列表页唯一会展开的文本。④ 有意不采用「公益」「最强」这类词作为名字的一部分：本脚本以自动批量提交为主要用法，挂「公益」与 README 风险提示自相矛盾；而 README 里的「最强」是有出处的（与 4.1.4 及 3 个同类实现逐项对比、并主动交代调研边界），名字里那个无条件的「最强」会把它一起拉低可信度，且是同类作者挑刺与差评的最低成本靶子。 修「导入自己导出的配置必定失败」：0.1.0 到 2.0.2 所有版本的导出功能都是好的、导入功能全都是坏的，用户手里任何一份旧配置（0.1.x 的、2.0.0 的、2.0.1 的）都导不进去，提示却统一是「配置文件解析失败，请检查 JSON 格式」，于是只能怀疑文件本身坏了。根因在 mergeConfig：它写的是 previous.weights.length === question.weights.length，而问卷星扫描出的填空组（gapfill，如「出生日期：__年__月__日」）和文本题（text）根本没有 weights 字段，normalizeImportedConfig 又照例给每道导入题补上 weights: []，两者一叠加，读 question.weights.length 时抛 TypeError: Cannot read properties of undefined (reading 'length')。真正的致命之处是 importConfigFromFile 把 JSON.parse 和 applyImportedConfig 塞进了同一个 try/catch，这个 TypeError 被吞掉后直接报成「JSON 格式错误」。本次修三处：① mergeConfig 的 weights 分支显式判 Array.isArray(question.weights)，text 分支同样对 question.content 兜底（导入的 text 题不带 content）；② applyImportedConfig 里同名逻辑一并加固；③ 解析与应用拆成两个 try——JSON 坏了就说 JSON 坏了，应用阶段出错则提示「配置读取成功但应用时出错，请反馈该文件」，并走 logWarning 把真实异常写进控制台，不再让合法文件背上「格式错误」的锅。断言 208 → 215。
// @updateLog 2.0.2 - 只修行为正确性，不加功能：3 处「配置写对了、结果却相反」的缺陷，都在第 30 题（Qw71Alf）上复现，修完断言 186 → 208。① 未配项数上限的多选题会自行凑数：第 30 题卷面只写了 req='1'（必答），没有 minvalue/maxvalue，extractSelectionLimits 于是给出 min=1/max=0，pickMultipleIndices 把上限退化成硬编码的 3，count 在 1~3 之间随机。用户只给「无」配了权重 3，抽到 2~3 项时正权重池只剩一项，随即回落到零权重项填坑 —— 实测 20000 次里 66.8% 的答卷除了「无」还多勾了 1~2 项（甜点/油炸食品/喝粥…），面板上写的 0 等于没写。现在随机上限先用「正权重项数」封顶：正权重只有 1 项就只选 1 项。minSelections 是卷面硬要求（问卷星会校验「至少选 N 项」），不参与封顶，否则用户明确要求选 2 项时提交会被拦。② 排他项与具体项可以共存：第 30 题的「无」「拒绝回答或不清楚」语义上等于「其余都不选」，但问卷星前端不校验这层（三者能同时勾上并顺利提交），脚本之前也没有任何互斥逻辑，产出的就是「甜点 + 无 + 拒绝回答」这种自相矛盾的答卷。现在新增 isExclusiveOptionLabel/resolveExclusiveIndices，命中排他项时保留具体项、丢弃排他项，全是排他项时只留一个；判定分短词（无/没有，必须整词匹配，避免把「无所事事」误判）与短语（拒绝回答/以上都不是/不清楚，允许后接其他字）两档。③ 内嵌填空把数字填进只收字母的框：第 30 题题面写明「请注意填写频率【下列字母】…a. 每天 b. 5-6天/周 c. 3-4天/周 d. 1-2天/周 e. 1-3天/月 f. 少于1天/月」，但 suggestInlineValueByLabel 只看选项标签（「油炸食品」「甜点」这类没有任何单位信息的词）去匹配 岁/两/mL/克/度，匹配不到就落到 randomInt(1,10)——面板里那些「油炸食品=2、甜点=3」就是这么来的，数据质量上是错的。现在新增 extractLetterChoices 从题干提示与输入框 placeholder 里抽字母枚举，按 a~f 随机；字母分支必须先于数字分支，否则「5-6天/周」里的 5、6 会把答案引到数字上。题干提示一并存进模型（inlineHint），分页后按模型「一键随机」也能拿到取值范围。
// @updateLog 2.0.0 - 版本号里程碑：0.1.x 系列收束为 2.0.0，本版**不含功能改动**，内容与 0.1.20 完全一致。之所以一次性跨过 1.x：0.1.16-0.1.20 五个版本把「填写正确性」从事件契约层（keyup/blur/click 复刻、GB 11643 校验位、内嵌填空 otherTextEvent）到配置同步层（分页后模型驱动 collectCurrentQuestionsFromDom、randomizeAllQuestions 覆盖全页）都补齐了，配上 161 项自动化断言，才算第一份敢让人长期用的稳定版；0.1.x 的名字已不足以描述它。历史条目原样保留在下方，未做删改。
// @updateLog 0.1.20 - 面板重做与题目分页：① 按设计稿重做面板视觉（纯 CSS 实现，不引入 Tailwind CDN，避免 @grant none 下的外部依赖与断网失效）：标题栏加品牌图标、统计卡改渐变、分配模式改分段控件、主 CTA 拆到常驻底部操作栏。② 面板改为纯固定定位（position: fixed，右上角），移除 0.1.1 引入的拖拽逻辑与 _PANEL_POSITION 位置记忆——可拖动在多页问卷里经常被误拖到屏幕外且无法找回。③ 题目列表改为「列表内独立滚动 + 分页控件」：默认 10 题/页，支持每页条数（10/20/50/200）、上一页/下一页、页码直接跳转，并与搜索/题型筛选联动（改筛选自动回第 1 页，标题旁显示「已匹配 x / y 道」，无匹配给出明确空态）。这解决了题目多时必须一直往下翻的问题：147 题时面板渲染从 55.6ms 降到 27.1ms、卡片数从 148 张恒定降到 10 张，且此时已快于上游原版（35.3ms）。④ 分页的关键安全改动：collectCurrentQuestionsFromDom 改为模型驱动——旧实现「以 DOM 卡片为准重建配置数组」，分页后 DOM 只有当前页卡片，任何 syncStateFromDom+saveConfig 都会把未渲染页的配置从 localStorage 静默抹掉；现在以 State.config.questions 为骨架，只覆盖当前 DOM 中存在的卡片的可编辑字段。⑤ 同源缺陷一并修复：randomizeAllQuestions 旧实现遍历 DOM 卡片，分页后「一键随机全部」只会随机当前页，其余题的旧值会一直带到提交；现在改为按模型遍历全部题目并顺带回写已渲染卡片，同时把父子排序从「按卡片排序」改为「按模型关联深度排序」（卡片排序在分页后找不到父题，数量模式下会让子题按父题旧值算次数）。
// @updateLog 0.1.19 - 修复选项内嵌填空（复合题）写不进答案表：问卷星给 input.OtherText / input.OtherRadioText 绑定的是 "blur keyup"——keyup 走 otherTextEvent 把值同步进选项对象，blur 才调用 saveAnswer。此前这里只派发 input/change，界面看着填上了、答案表里却是空的，提交时该题仍被判「未作答」；现在统一走 writeTextInput（focus + input/change + keyup + blur），与填空题保持同一套事件序列。同时补上两处调用点的返回值检查：内嵌框写不进去时用 logWarning 报出来，不再静默当作成功。配额回滚 withQuotaRollback 的读取/恢复失败也从空 catch 改为 logWarning，避免份数凭空减少却查不到原因。清理从未被读写过的 optionTexts 字段（实际使用的是 optionFills）。
// @updateLog 0.1.18 - 修复身份证题与填空组（出生日期）填不上：① 身份证号的第 18 位是 GB 11643 加权校验码，此前生成器「前 17 位随机、末位随便写」，11 次里有 10 次会被问卷星的 checkIDCard 判「请输入正确的身份证号」，用户手填的号码也会被同样拒绝；现在按国标真算校验码，候选内容也改用完整校验（不再只判 18 位格式），实测生成的号码 500/500 通过问卷星自身的校验函数。② 填空题只派发 input/change，而问卷星在 input 上绑定的是 "keyup blur click"（verifyTxt + saveAnswer），导致界面有值但页面未校验、未存答案；现在补齐 focus/keyup/blur，让页面回调真正跑一遍。③ 填空组（type=9 / gapfill，如「出生日期：__年__月__日」）未被调用的根因是按题号 find 配置时不比对题型，升级后旧配置里的 unknown 条目抢先命中、走到 default 分支返回 false，页面即报「请回答此题」；现在同步时清理同题号的过时题型条目，并让查找同时匹配页面实际题型。
// @updateLog 0.1.17 - 填空题按校验类型细分显示与提示：此前所有 text 题型在面板上一律标为「填空题」，号码题（verify='手机'）虽已正确填入 11 位号码、数字题虽已按数值填充，但用户无法从面板判断脚本会写什么；现在标签按 textRequirement 显示为「号码题 / 数字题 / 身份证题 / 邮箱题」，卡片副标题给出「按手机号格式填充」等说明，题型筛选新增这四个细分项。同时补上弹层选择类题目处理：问卷星的「多级下拉」（verify='多级下拉' + input[readonly] + onclick=openCityBox）校验的是弹层内部选中状态，直接写 value 只会留下页面不认的假值，提交时仍报未作答；现在扫描时标记 pickerBased，填写时跳过并在面板提示「需手动选择」，避免静默填错掩盖问题。
// @updateLog 0.1.14 - 风控识别与自我保护：连续多次未通过人机验证时不再空撞，自动暂停并提示「疑似设备/IP 被风控、建议换网络」，避免把风控等级撞高；「设计份数」输入框下方新增份数建议提示，超过 100 份时用醒目样式提醒分批执行；「清除本地数据」按钮扩展为同时清理问卷星的作答残留（wjxanswerdata 等）与设备标识 Cookie（uuuvid / _c_WBKFRo / jac* / SERVERID），并在提示中给出换网络与冷却引导。
// @updateLog 0.1.13 - 修复手机版（v.wjx.cn）矩阵题填不上：手机版矩阵数据行没有标题列，旧逻辑无条件跳过首列并依赖「行文本非空」判定数据行，导致 6 行全部被跳过、表头行反被当成数据行点击，提交时提示「请回答此题」；现在按 tr[rowindex] 精确取数据行、排除表头/分组行，并按是否存在标题列决定是否跳过首列。同时缓解快速档提交被拦：快速档压缩系数由 0.68 放宽到 0.85，并为快速档加上操作与提交前等待的绝对下限。
// @updateLog 0.1.12 - 修复排序题（type=11）间歇性漏填：预览填写入口未复位上一轮自动化留下的停止标志，导致 fillSorting 按 isAutomationInterrupted 提前退出而静默跳过；现在预览入口会重置该标志，且排序题的逐项中断判断只在本题执行期间新出现的中断才收手。
// @updateLog 0.1.11 - 修复排序题适配代码语法问题，并补充原生排序回调兜底，确保填写状态能同步到问卷星内部答案。
// @updateLog 0.1.10 - 修复部分页面点击事件未响应：增加 li 原生点击、jQuery 点击和排序状态兜底，确保预览填写时显示排序编号。
// @updateLog 0.1.9 - 完善排序题校验与兼容：识别问卷星 sortnum 状态、清理残留排序、兼容原生和自定义排序列表，并更新排序题配置提示。
// @updateLog 0.1.8 - 修复排序题（type=11）填写失效：改为按问卷星真实点击协议逐项选中，点击顺序即排序位，遵循 minvalue/maxvalue 配额，填写前清理上一份残留的排序状态。
// @updateLog 0.1.7 - 新增星夜题库资源入口与 QQ 群反馈入口；所有外链均需用户主动点击打开，不传递问卷内容或本地配置。
// @updateLog 0.1.6 - 清理死代码：移除 fillMatrix 未使用的 weights 形参及其冗余实参；删除从未调用的 handleAliyunCaptchaCheckbox 函数（其能力已由 handleVerification 的轮询逻辑覆盖）。
// @updateLog 0.1.5 - 修复 19 个 bug：进度弹窗按钮泄漏（排除进度弹窗和 toast）；自动化启动防重入守卫；findQuestionNodes 缓存 TTL 从 16µs 恢复为 16ms；数量模式 checkbox 随机分配考虑最少选择数；fillLocation 选项查找兜底到 body；fillSorting 实现真实排序；fillMatrix 零行不再误判成功；pageSignature 捕获时机后移；pickRandomText 死代码移除；DOM 变化主动失效节点缓存；CSS 修复等。
// @updateLog 0.1.4 - 优化：添加 clearUsedTextAnswers 清理文本答案缓存；MutationObserver 添加 try/catch 保护；scheduleRescan 错误容错增强。
// @updateLog 0.1.3 - 修复：完成页会话旁路收紧为同 host 校验；failed 计数仅在用户跳过时累加；saveQuotaState 加 try/catch；fillToSubmit 防重入；triggerNativeNextPage 去 eval；多输入填空题按索引错开取值；checkbox 全零权重校验拦截；findQuestionNodes 加 16ms 缓存降低关联题扫描开销。
// @updateLog 0.1.2 - 修复：填空题多输入按字段类型生成内容；配额耗尽显式失败；地区题限定激活弹层；滑块验证按弹层消失判定成功。
// @updateLog 0.1.1 - 新增：配置导入导出功能；面板拖拽记忆位置；题目搜索和题型筛选；矩阵题、地区题、排序题支持；速度配置（慢速/正常/快速）；预览填写/高亮/填写到提交；自动化会话暂停/继续/跳过/停止。
// @updateLog 0.1.0 - 初始发布：基于原版二次开发，重构 UI 为可视化面板，支持比例/数量双模式，关联题联动，多页自动翻页循环提交，滑块验证模拟。
// @original-author x7R2p9、yangwenren
// @original-license MIT
// @original-script https://scriptcat.org/zh-CN/script-show-page/6321
// @original-script https://greasyfork.org/zh-CN/scripts/569375-%E9%80%9F%E6%98%9F-%E9%97%AE%E5%8D%B7%E6%98%9F%E8%87%AA%E5%8A%A8%E7%AD%94%E9%A2%98%E5%8A%A9%E6%89%8B-%E5%8F%AF%E8%A7%86%E5%8C%96%E6%AF%94%E4%BE%8B%E9%85%8D%E7%BD%AE-%E7%A0%B4%E8%A7%A3%E5%A4%8D%E5%88%B6%E9%99%90%E5%88%B6-%E6%89%B9%E9%87%8F%E5%BE%AA%E7%8E%AF%E6%8F%90%E4%BA%A4-%E8%BE%85%E5%8A%A9%E7%BB%95%E8%BF%87%E9%AA%8C%E8%AF%81
// @match        https://*.wjx.top/*
// @match        https://*.wjx.cn/*
// @match        https://*.wjx.com/*
// @grant        none
// @run-at       document-end
// @license      MIT
// @tag          问卷星
// @tag          自动填写
// @tag          配置工具
// @tag          批量提交
// @antifeature  自动批量提交
// @antifeature  生成式随机答案可能造成低质量或重复回答
// ==/UserScript==

(function() {
    'use strict';

    const PANEL_ID = 'wjx-commercial-panel';
    const STORAGE_PREFIX = 'WJX_CN_PANEL_';
    const REMAINING_COUNT_KEY = 'WJX_REMAINING_COUNT';
    const PANEL_COLLAPSED_KEY = 'WJX_PANEL_COLLAPSED_BEFORE_AUTOMATION';
    const QUOTA_STATE_KEY = 'WJX_COUNT_QUOTA_STATE';
    const AUTOMATION_STOPPED_KEY = 'WJX_AUTOMATION_STOPPED';
    const CONFIG_EXPORT_VERSION = 2;
    // 连续多少次「提交后未通过人机验证」就判定为设备/IP 已被风控并自动暂停。
    // 问卷星与阿里云验证码的风控判定在服务端，脚本无法绕过，只能尽早收手避免把风控等级撞高。
    const RISK_CONTROL_VERIFY_FAILURE_LIMIT = 2;
    const RISK_CONTROL_PAUSE_MESSAGE = '连续多次未通过人机验证，疑似当前网络环境已被问卷星风控；已自动暂停。建议更换网络（换出口 IP）后点「继续」，或等待数小时冷却后再试。';
    // 问卷星作答残留与设备标识（清缓存治不了根，但换环境后能少一点脏状态）。
    // 注意 acw_tc 等由 WAF 下发的 HttpOnly Cookie 无法从页面脚本清除，只能靠换网络绕开。
    const SURVEY_DEVICE_COOKIE_PATTERNS = [
        /^uuuvid$/i,
        /^_c_WBKFRo$/i,
        /^jac\d+$/i,
        /^SERVERID$/i,
        /^ASPXANONYMOUS$/i
    ];
    const SURVEY_RESIDUE_STORAGE_KEYS = [
        'wjxanswerdata',
        'wjxgguid',
        'wjxsa',
        'wjxea',
        'wjxge',
        'wjxed',
        'wjxeduloc',
        'wjxct'
    ];
    const MAX_AUTO_PAGES = 80;
    const PLACEHOLDER_OPTION_PATTERN = /请选择|请选择项|请选取|please\s*select/i;
    const QUESTION_NODE_SELECTORS = [
        '.field.ui-field-contain',
        '.div_question',
        '.div_table_radio_question',
        '.ui-field-contain'
    ];
    // 排他项：勾了它就等于「其余选项都不选」。问卷星自己不校验这层语义
    // （第 30 题「无 / 拒绝回答或不清楚」和「甜点」可以同时勾上并顺利提交），
    // 脚本也不加约束的话，产出的就是「甜点 + 无 + 拒绝回答」这种自相矛盾的数据。
    // 分两类写：光秃秃的短词（无 / 没有）后面不能再跟汉字，否则「无所事事」会被误判；
    // 带语义的短语（拒绝回答 / 以上都不是 / 不清楚）则允许后面还有字（「拒绝回答或不清楚」）。
    const EXCLUSIVE_SHORT_PATTERN = /^(无|没有|均无|都没|全无|不填|拒答)$/;
    const EXCLUSIVE_PHRASE_PATTERN = /^(以上都不|以上均不|以上都没|以上都没有|都不是|都不选|全不选|不适用|不清楚|不知道|说不清|无法回答|拒绝回答|拒绝作答|不曾)/;
    const DEFAULT_TEXT_LIBRARY = [
        '很好', '满意', '支持', '体验不错', '整体不错',
        '符合预期', '使用方便', '界面友好', '响应及时',
        '比较顺畅', '总体可以', '没什么问题', '值得推荐',
        '功能齐全', '运行稳定', '体验良好', '界面清晰',
        '操作简单', '服务周到', '效果不错'
    ];

    // 排他项判定：选项标签去掉前导序号/括号/空白后再比对，避免「（无）」「6. 无」漏判。
    function isExclusiveOptionLabel(rawLabel) {
        const label = String(rawLabel == null ? '' : rawLabel)
            .replace(/^[\s\d.．、,，:：)）\]】]+/, '')
            .replace(/^[(（\[【]\s*/, '')
            // 去掉尾部的右括号/句号/星号：「（无）」「无。」「无*」都要还原成「无」
            .replace(/[\s*＊。．.、,，:：)）\]】]+$/, '')
            .trim();
        return EXCLUSIVE_SHORT_PATTERN.test(label) || EXCLUSIVE_PHRASE_PATTERN.test(label);
    }

    // 一组选中项里若同时出现排他项和具体选项，按语义只保留一种。
    // 优先保留具体选项：排他项的意思是「都不选」，和一串具体项并存是矛盾数据；
    // 若没有具体项可选（例如配的全是排他项），只留一个排他项。
    function resolveExclusiveIndices(indices, optionLabels) {
        const list = Array.isArray(indices) ? indices.slice() : [];
        if (list.length < 2) {
            return list;
        }
        const labels = Array.isArray(optionLabels) ? optionLabels : [];
        const exclusive = list.filter((index) => isExclusiveOptionLabel(labels[index]));
        if (!exclusive.length) {
            return list;
        }
        const regular = list.filter((index) => !exclusive.includes(index));
        return regular.length ? regular : exclusive.slice(0, 1);
    }

    // 题干里的「字母枚举」提示，形如「a. 每天  b. 5-6天/周 …」或「请填写字母」。
    // 有些题的取值格式只写在题面提示里（第 30 题就是），选项标签只有「油炸食品」这种
    // 没有任何单位信息，只看标签就会退化成 randomInt(1, 10)，把数字填进一个只收字母的框。
    function extractLetterChoices(text) {
        const source = String(text || '');
        if (!source) {
            return null;
        }
        const letters = [];
        const re = /(^|[\s，。；、,;:/|：()（）\[\]【】])([a-hA-H])\s*[.．、:：)）]/g;
        let match;
        while ((match = re.exec(source)) !== null) {
            const letter = match[2].toLowerCase();
            if (!letters.includes(letter)) {
                letters.push(letter);
            }
        }
        return letters.length >= 2 ? letters.sort() : null;
    }

    function logWarning(label, error) {
        try {
            console.warn(`[问卷星助手] ${label}:`, error);
        } catch (e) {}
    }
    const TYPE_LABELS = {
        radio: '单选题',
        checkbox: '多选题',
        dropdown: '下拉题',
        text: '填空题',
        rating: '评分题',
        matrix: '矩阵题',
        slide: '滑块题',
        location: '地区题',
        sorting: '排序题',
        proportion: '占比题',
        gapfill: '填空组',
        unknown: '未知题型'
    };

    // 填空题按校验类型细分显示（号码题/数字题…都比笼统的「填空题」有用）。
    // 题目 type 仍是 text，只有面板上的标签随 textRequirement 变化。
    const TEXT_REQUIREMENT_LABELS = {
        text: '普通文本',
        number: '数字',
        phone: '手机号',
        idcard: '身份证号',
        email: '邮箱'
    };

    const TEXT_REQUIREMENT_TAGS = {
        number: '数字题',
        phone: '号码题',
        idcard: '身份证题',
        email: '邮箱题'
    };

    function getQuestionTypeLabel(question) {
        if (question && question.type === 'text') {
            const tag = TEXT_REQUIREMENT_TAGS[question.textRequirement];
            if (tag) {
                return tag;
            }
        }
        return TYPE_LABELS[question && question.type] || TYPE_LABELS.unknown;
    }

    const State = {
        surveyKey: '',
        config: {
            targetCount: 1,
            distributionMode: 'ratio',
            speedProfile: 'normal',
            questions: []
        },
        // 题目列表分页视图状态。只影响渲染，不进入配置、不入 localStorage：
        // 用户换页不该触发配置保存，也不该被当成「配置已修改」。
        pager: {
            page: 1,
            pageSize: 10
        }
    };

    // 每页条数候选。10 条对应面板可视高度约一屏半，是默认值；
    // 200 相当于「不分页」，给习惯整体扫一遍的用户留出口。
    const PAGER_PAGE_SIZES = [10, 20, 50, 200];
    const PAGER_DEFAULT_PAGE_SIZE = 10;

    const STYLE_TEXT = `
        :root {
            --wjx-bg: #f5f8ff;
            --wjx-surface: #ffffff;
            --wjx-surface-strong: #ffffff;
            --wjx-primary: #2563eb;
            --wjx-primary-deep: #1d4ed8;
            --wjx-primary-soft: #eff6ff;
            --wjx-brand-100: #dbeafe;
            --wjx-line: #e2e8f0;
            --wjx-line-soft: #f1f5f9;
            --wjx-text: #0f172a;
            --wjx-subtle: #64748b;
            --wjx-muted: #94a3b8;
            --wjx-shadow: 0 8px 30px rgba(0, 0, 0, 0.06);
            --wjx-card-shadow: 0 4px 20px -2px rgba(15, 23, 42, 0.05), 0 2px 6px -1px rgba(15, 23, 42, 0.02);
        }
        #${PANEL_ID} {
            position: fixed;
            top: 16px;
            right: 16px;
            width: 420px;
            min-width: 340px;
            max-width: min(560px, calc(100vw - 32px));
            max-height: calc(100vh - 32px);
            z-index: 2147483647;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            box-sizing: border-box;
            border-radius: 18px;
            border: 1px solid rgba(226, 232, 240, 0.9);
            background: var(--wjx-surface);
            color: var(--wjx-text);
            box-shadow: var(--wjx-shadow), 0 2px 6px rgba(15, 23, 42, 0.04);
            font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
            -webkit-font-smoothing: antialiased;
        }
        #${PANEL_ID}.is-collapsed {
            width: 240px;
            height: auto;
        }
        #${PANEL_ID}.is-collapsed .wjx-footer {
            display: none;
        }
        #${PANEL_ID}.is-automation-hidden {
            display: none !important;
        }
        /* 面板内统一收窄滚动条（设计稿的 custom-scrollbar） */
        #${PANEL_ID} ::-webkit-scrollbar {
            width: 5px;
            height: 5px;
        }
        #${PANEL_ID} ::-webkit-scrollbar-track {
            background: transparent;
        }
        #${PANEL_ID} ::-webkit-scrollbar-thumb {
            background: #cbd5e1;
            border-radius: 9999px;
        }
        #${PANEL_ID} ::-webkit-scrollbar-thumb:hover {
            background: #94a3b8;
        }
        .wjx-head {
            flex: 0 0 auto;
            padding: 10px 14px;
            background: rgba(255, 255, 255, 0.92);
            color: var(--wjx-text);
            border-bottom: 1px solid var(--wjx-line-soft);
        }
        .wjx-head-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
        }
        .wjx-brand {
            display: flex;
            align-items: center;
            gap: 9px;
            min-width: 0;
        }
        .wjx-brand-icon {
            display: grid;
            flex: 0 0 32px;
            width: 32px;
            height: 32px;
            place-items: center;
            border-radius: 11px;
            color: #ffffff;
            background: linear-gradient(135deg, #2563eb, #6366f1);
            box-shadow: 0 4px 10px -4px rgba(37, 99, 235, 0.6);
        }
        .wjx-brand-icon svg {
            width: 16px;
            height: 16px;
        }
        .wjx-brand-text {
            min-width: 0;
        }
        .wjx-title {
            margin: 0;
            font-size: 15.5px;
            font-weight: 700;
            line-height: 1.2;
            letter-spacing: -0.01em;
            color: var(--wjx-text);
        }
        .wjx-author {
            margin-top: 4px;
            font-size: 12px;
            font-weight: 700;
            color: var(--wjx-subtle);
        }
        .wjx-subtitle {
            display: block;
            margin-top: 2px;
            font-size: 10px;
            font-weight: 600;
            color: var(--wjx-primary);
            opacity: 0.85;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .wjx-toggle {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: 28px;
            padding: 0 10px;
            border: 1px solid var(--wjx-line);
            border-radius: 9999px;
            background: #f8fafc;
            color: var(--wjx-subtle);
            font-size: 11px;
            font-weight: 600;
            cursor: pointer;
            flex-shrink: 0;
            transition: background-color 0.18s ease, color 0.18s ease, border-color 0.18s ease;
        }
        .wjx-toggle:hover {
            background: var(--wjx-line-soft);
            border-color: #cbd5e1;
            color: var(--wjx-text);
        }
        #${PANEL_ID} .wjx-head-actions {
            display: flex;
            align-items: center;
            gap: 7px;
            flex-shrink: 0;
        }
        #${PANEL_ID} .wjx-feedback-link {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: 28px;
            padding: 0 11px;
            box-sizing: border-box;
            border-radius: 9999px;
            color: #ffffff;
            background: linear-gradient(100deg, #3b82f6, #2563eb);
            box-shadow: 0 4px 10px -6px rgba(37, 99, 235, 0.8);
            text-decoration: none;
            font-size: 11px;
            font-weight: 600;
            white-space: nowrap;
            transition: filter 0.18s ease, box-shadow 0.18s ease;
        }
        #${PANEL_ID} .wjx-feedback-link:hover {
            color: #ffffff;
            filter: brightness(1.06);
            box-shadow: 0 7px 14px -6px rgba(37, 99, 235, 0.85);
        }
        #${PANEL_ID} .wjx-feedback-link:focus-visible {
            outline: 3px solid rgba(37, 99, 235, 0.25);
            outline-offset: 2px;
        }
        /* 唯一的滚动容器：面板高度固定，设置区与题目区共享这一层滚动。
           题目列表本身另做一层独立滚动（见 .wjx-questions-body），
           这样翻页控件不会跟着长列表滚出视野。 */
        .wjx-body {
            flex: 1 1 auto;
            min-height: 0;
            padding: 12px;
            overflow-y: auto;
            overscroll-behavior: contain;
            background: var(--wjx-bg);
        }
        .wjx-section {
            margin-bottom: 10px;
            padding: 14px;
            border-radius: 16px;
            background: var(--wjx-surface);
            border: 1px solid var(--wjx-line);
            box-shadow: var(--wjx-card-shadow);
        }
        .wjx-section:last-child {
            margin-bottom: 0;
        }
        .wjx-section-title {
            display: flex;
            align-items: center;
            gap: 6px;
            margin: 0 0 10px;
            font-size: 13px;
            font-weight: 700;
            color: var(--wjx-text);
        }
        .wjx-section-title::before {
            content: "";
            display: block;
            width: 6px;
            height: 14px;
            border-radius: 9999px;
            background: var(--wjx-primary);
        }
        .wjx-metrics {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 10px;
        }
        .wjx-metric {
            padding: 12px;
            border-radius: 14px;
            background: linear-gradient(160deg, rgba(239, 246, 255, 0.9), #ffffff);
            border: 1px solid var(--wjx-brand-100);
            box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
        }
        .wjx-metric span {
            display: block;
        }
        .wjx-metric-label {
            font-size: 11px;
            font-weight: 500;
            color: var(--wjx-subtle);
            margin-bottom: 2px;
        }
        .wjx-metric-value {
            font-size: 22px;
            font-weight: 800;
            letter-spacing: -0.02em;
            line-height: 1.2;
            color: var(--wjx-text);
        }
        #${PANEL_ID} .wjx-tiku-promo {
            position: relative;
            margin: 0 0 10px;
            padding: 13px;
            border: 1px solid rgba(30, 41, 59, 0.9);
            border-radius: 16px;
            background: linear-gradient(100deg, #0f172a, #1e1b4b);
            box-shadow: 0 4px 16px -6px rgba(15, 23, 42, 0.5);
            overflow: hidden;
        }
        /* 设计稿里的背景氛围圆：用伪元素实现，不额外占 DOM 节点 */
        #${PANEL_ID} .wjx-tiku-promo::after {
            content: "";
            position: absolute;
            right: -24px;
            bottom: -24px;
            width: 96px;
            height: 96px;
            border-radius: 50%;
            background: rgba(59, 130, 246, 0.2);
            filter: blur(18px);
            pointer-events: none;
        }
        #${PANEL_ID} .wjx-tiku-promo-top {
            position: relative;
            z-index: 1;
            display: flex;
            align-items: flex-start;
            gap: 10px;
            min-width: 0;
            margin-bottom: 11px;
        }
        #${PANEL_ID} .wjx-tiku-promo-icon {
            display: grid;
            flex: 0 0 30px;
            width: 30px;
            height: 30px;
            place-items: center;
            border-radius: 10px;
            color: #fcd34d;
            background: rgba(255, 255, 255, 0.12);
            font-size: 15px;
        }
        #${PANEL_ID} .wjx-tiku-promo-copy {
            display: flex;
            flex: 1;
            flex-direction: column;
            min-width: 0;
            gap: 2px;
        }
        #${PANEL_ID} .wjx-tiku-promo-copy strong {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-wrap: wrap;
            color: #ffffff;
            font-size: 12.5px;
            font-weight: 600;
            line-height: 1.3;
        }
        #${PANEL_ID} .wjx-tiku-promo-copy strong em {
            padding: 1px 6px;
            border-radius: 9999px;
            border: 1px solid rgba(96, 165, 250, 0.35);
            background: rgba(59, 130, 246, 0.3);
            color: #bfdbfe;
            font-size: 10px;
            font-style: normal;
            font-weight: 500;
        }
        #${PANEL_ID} .wjx-tiku-promo-copy small {
            color: rgba(203, 213, 225, 0.9);
            font-size: 11.5px;
            font-weight: 400;
            line-height: 1.4;
        }
        #${PANEL_ID} .wjx-tiku-promo-actions {
            position: relative;
            z-index: 1;
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 7px;
        }
        #${PANEL_ID} .wjx-tiku-promo-link {
            display: inline-flex;
            flex: 1;
            align-items: center;
            justify-content: center;
            min-height: 30px;
            padding: 0 8px;
            border: 1px solid rgba(255, 255, 255, 0.16);
            border-radius: 10px;
            color: #ffffff;
            background: rgba(255, 255, 255, 0.1);
            text-decoration: none;
            font-size: 11px;
            font-weight: 500;
            line-height: 1;
            transition: background-color 0.18s ease, border-color 0.18s ease;
        }
        #${PANEL_ID} .wjx-tiku-promo-link:hover {
            border-color: rgba(255, 255, 255, 0.28);
            color: #ffffff;
            background: rgba(255, 255, 255, 0.2);
        }
        #${PANEL_ID} .wjx-tiku-promo-link:focus-visible {
            outline: 3px solid rgba(96, 165, 250, 0.45);
            outline-offset: 2px;
        }
        .wjx-field {
            display: flex;
            flex-direction: column;
            gap: 6px;
            margin-bottom: 12px;
        }
        .wjx-field label {
            font-size: 12px;
            font-weight: 600;
            color: #334155;
        }
        .wjx-input,
        .wjx-textarea {
            width: 100%;
            box-sizing: border-box;
            border: 1px solid var(--wjx-line);
            border-radius: 11px;
            padding: 8px 12px;
            font-size: 13px;
            font-family: inherit;
            color: var(--wjx-text);
            background: #ffffff;
            outline: none;
            transition: border-color 0.18s ease, box-shadow 0.18s ease, background-color 0.18s ease;
        }
        .wjx-input:hover:not(:focus),
        .wjx-textarea:hover:not(:focus) {
            border-color: #cbd5e1;
        }
        .wjx-input:focus,
        .wjx-textarea:focus {
            border-color: var(--wjx-primary);
            box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
        }
        .wjx-textarea {
            min-height: 84px;
            resize: vertical;
            line-height: 1.6;
        }
        .wjx-field-hint {
            margin-top: -2px;
            font-size: 11px;
            line-height: 1.55;
            color: var(--wjx-subtle);
        }
        .wjx-field-hint.is-warn {
            padding: 7px 9px;
            border-radius: 10px;
            border: 1px solid rgba(251, 191, 36, 0.55);
            background: rgba(255, 251, 235, 0.9);
            color: #92400e;
        }
        .wjx-option-fill-row {
            display: grid;
            grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
            gap: 8px;
            align-items: center;
            margin-bottom: 8px;
        }
        .wjx-option-fill-row > span {
            font-size: 12px;
            font-weight: 600;
            color: #334155;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        /* 分段控件（比例模式 / 数量模式）：底层为浅灰轨道，选中项为实心蓝块 */
        .wjx-mode-switch {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 4px;
            padding: 4px;
            border-radius: 12px;
            border: 1px solid rgba(226, 232, 240, 0.8);
            background: rgba(241, 245, 249, 0.9);
        }
        .wjx-mode-btn {
            min-height: 32px;
            border: 1px solid transparent;
            border-radius: 9px;
            padding: 0 10px;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            color: var(--wjx-subtle);
            background: transparent;
            transition: background-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
        }
        .wjx-mode-btn:hover:not(.is-active) {
            color: var(--wjx-text);
            background: rgba(226, 232, 240, 0.6);
        }
        .wjx-mode-btn.is-active {
            color: #ffffff;
            font-weight: 700;
            background: var(--wjx-primary);
            box-shadow: 0 1px 3px rgba(37, 99, 235, 0.32);
        }
        .wjx-mode-hint {
            margin: 0 0 10px;
            font-size: 11px;
            line-height: 1.55;
            color: var(--wjx-subtle);
        }
        .wjx-count-hint {
            margin: 6px 0 0;
            font-size: 11px;
            line-height: 1.55;
            color: var(--wjx-subtle);
        }
        .wjx-count-hint.is-warning {
            color: #b91c1c;
            font-weight: 600;
        }
        .wjx-actions {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
        }
        .wjx-btn {
            min-height: 36px;
            border-radius: 11px;
            padding: 0 12px;
            font-size: 12px;
            font-weight: 600;
            font-family: inherit;
            cursor: pointer;
            transition: background-color 0.18s ease, border-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease, transform 0.1s ease;
        }
        .wjx-btn:active {
            transform: scale(0.985);
        }
        .wjx-btn:hover {
            filter: none;
        }
        .wjx-btn-primary {
            color: #ffffff;
            background: var(--wjx-primary);
            border: 1px solid var(--wjx-primary);
            box-shadow: 0 2px 8px -2px rgba(37, 99, 235, 0.35);
        }
        .wjx-btn-primary:hover {
            background: var(--wjx-primary-deep);
            border-color: var(--wjx-primary-deep);
        }
        .wjx-btn-secondary {
            color: #334155;
            background: #ffffff;
            border: 1px solid var(--wjx-line);
            box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
        }
        .wjx-btn-secondary:hover {
            background: #f8fafc;
            border-color: #cbd5e1;
        }
        /* 主 CTA：渐变实心，放在设置区底部，与设计稿的一级按钮一致 */
        .wjx-btn-cta {
            grid-column: span 2;
            min-height: 44px;
            font-size: 13.5px;
            font-weight: 700;
            letter-spacing: 0.01em;
            color: #ffffff;
            background: linear-gradient(100deg, #2563eb, #4f46e5);
            border: 1px solid transparent;
            border-radius: 14px;
            box-shadow: 0 6px 16px -6px rgba(37, 99, 235, 0.55);
        }
        .wjx-btn-cta:hover {
            filter: brightness(1.05);
        }
        .wjx-list {
            display: flex;
            flex-direction: column;
            gap: 10px;
        }
        .wjx-card {
            padding: 13px;
            border-radius: 16px;
            background: var(--wjx-surface-strong);
            border: 1px solid rgba(219, 234, 254, 0.9);
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.03);
            transition: border-color 0.18s ease, box-shadow 0.18s ease;
        }
        .wjx-card:hover {
            border-color: #bfdbfe;
            box-shadow: 0 4px 14px -6px rgba(37, 99, 235, 0.22);
        }
        .wjx-card-head {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 10px;
            margin-bottom: 6px;
        }
        .wjx-card-title {
            font-size: 13.5px;
            font-weight: 700;
            line-height: 1.45;
            color: var(--wjx-text);
            overflow-wrap: anywhere;
        }
        .wjx-card-type {
            flex-shrink: 0;
            padding: 3px 8px;
            border-radius: 7px;
            background: var(--wjx-primary-soft);
            color: var(--wjx-primary-deep);
            font-size: 10.5px;
            font-weight: 600;
            border: 1px solid rgba(191, 219, 254, 0.9);
            white-space: nowrap;
        }
        .wjx-card-meta {
            margin-bottom: 10px;
            color: var(--wjx-subtle);
            font-size: 11px;
            line-height: 1.5;
        }
        .wjx-count-hint {
            margin: 0 0 8px;
            font-size: 11.5px;
            font-weight: 600;
            color: var(--wjx-primary-deep);
            line-height: 1.5;
        }
        .wjx-grid {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 8px;
        }
        .wjx-grid-item {
            padding: 8px;
            border-radius: 11px;
            background: rgba(248, 250, 252, 0.8);
            border: 1px solid rgba(226, 232, 240, 0.9);
        }
        .wjx-grid-item span {
            display: block;
            margin-bottom: 5px;
            font-size: 10.5px;
            font-weight: 600;
            color: #334155;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .wjx-grid-item input {
            width: 100%;
            box-sizing: border-box;
            border: 1px solid var(--wjx-line);
            border-radius: 9px;
            padding: 5px 7px;
            font-size: 12.5px;
            font-family: inherit;
            font-weight: 600;
            text-align: center;
            color: var(--wjx-text);
            background: #ffffff;
            outline: none;
            transition: border-color 0.18s ease, box-shadow 0.18s ease;
        }
        .wjx-grid-item input:focus {
            border-color: var(--wjx-primary);
            box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.14);
        }
        .wjx-tools {
            display: flex;
            gap: 6px;
            flex-wrap: wrap;
            margin-top: 10px;
        }
        .wjx-toolbar {
            display: grid;
            grid-template-columns: minmax(0, 1fr) 124px;
            gap: 7px;
            margin-bottom: 10px;
        }
        .wjx-toolbar .wjx-input {
            padding-top: 7px;
            padding-bottom: 7px;
            font-size: 12px;
            background: rgba(248, 250, 252, 0.9);
        }
        .wjx-toolbar .wjx-input:focus {
            background: #ffffff;
        }
        .wjx-save-status {
            min-height: 16px;
            margin-top: 6px;
            font-size: 11px;
            font-weight: 500;
            color: var(--wjx-subtle);
        }
        .wjx-save-status.is-saved { color: #15803d; }
        .wjx-save-status.is-error { color: #b91c1c; }
        .wjx-weight-bar-wrap {
            height: 3px;
            margin-top: 5px;
            overflow: hidden;
            background: #e8eefb;
            border-radius: 9999px;
        }
        .wjx-weight-bar {
            width: 0;
            height: 100%;
            border-radius: 9999px;
            background: var(--wjx-primary);
            transition: width 0.18s ease;
        }
        .wjx-weight-summary {
            margin-top: 8px;
            font-size: 11px;
            font-weight: 600;
            color: var(--wjx-subtle);
        }
        .wjx-card.is-disabled { opacity: 0.58; }
        .wjx-card.is-filtered { display: none; }
        .wjx-card-error { border-color: #fca5a5; }
        .wjx-preview-highlight {
            outline: 3px solid #ffb020 !important;
            outline-offset: 3px;
            background-color: rgba(255, 176, 32, 0.08) !important;
        }
        .wjx-progress-actions {
            display: flex;
            justify-content: center;
            gap: 8px;
            margin-top: 12px;
        }
        .wjx-progress-pause,
        .wjx-progress-skip {
            min-height: 34px;
            padding: 0 12px;
            border-radius: 6px;
            border: 1px solid #b9d2ff;
            background: #f5f9ff;
            color: var(--wjx-primary-deep);
            font-size: 12px;
            font-weight: 700;
            cursor: pointer;
        }
        .wjx-chip {
            border: 1px solid rgba(191, 219, 254, 0.9);
            border-radius: 9px;
            padding: 5px 9px;
            font-size: 11px;
            font-weight: 500;
            font-family: inherit;
            color: var(--wjx-primary-deep);
            background: rgba(239, 246, 255, 0.75);
            cursor: pointer;
            transition: background-color 0.18s ease, border-color 0.18s ease, transform 0.1s ease;
        }
        .wjx-chip:hover {
            background: rgba(219, 234, 254, 0.85);
            border-color: #93c5fd;
        }
        .wjx-chip:active {
            transform: scale(0.96);
        }
        .wjx-empty {
            text-align: center;
            padding: 24px 16px;
            color: var(--wjx-subtle);
            font-size: 12px;
            line-height: 1.7;
        }
        /* ===== 题目列表分页 =====
           题目区做成「标题+筛选」固定 / 列表独立滚动 / 分页控件固定 的三段结构。
           此前所有题目卡片平铺在同一个 .wjx-body 里，题目一多整块面板被撑成
           一条长滚动条，翻页控件和搜索框都会滚出视野。 */
        .wjx-questions {
            display: flex;
            flex-direction: column;
            min-height: 0;
        }
        .wjx-questions-head {
            flex: 0 0 auto;
        }
        .wjx-questions-body {
            flex: 1 1 auto;
            min-height: 140px;
            max-height: min(52vh, 520px);
            overflow-y: auto;
            overscroll-behavior: contain;
            padding-right: 2px;
        }
        .wjx-pager {
            flex: 0 0 auto;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-top: 9px;
            padding-top: 9px;
            border-top: 1px solid var(--wjx-line-soft);
        }
        .wjx-pager[hidden] {
            display: none;
        }
        .wjx-pager-info {
            min-width: 0;
            font-size: 10.5px;
            font-weight: 500;
            color: var(--wjx-subtle);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .wjx-pager-controls {
            display: flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
        }
        .wjx-pager-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-width: 26px;
            height: 26px;
            padding: 0 7px;
            box-sizing: border-box;
            border: 1px solid var(--wjx-line);
            border-radius: 8px;
            background: #ffffff;
            color: #334155;
            font-size: 11px;
            font-weight: 600;
            font-family: inherit;
            cursor: pointer;
            transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
        }
        .wjx-pager-btn:hover:not(:disabled) {
            background: var(--wjx-primary-soft);
            border-color: #bfdbfe;
            color: var(--wjx-primary-deep);
        }
        .wjx-pager-btn:disabled {
            opacity: 0.42;
            cursor: not-allowed;
        }
        .wjx-pager-page {
            display: inline-flex;
            align-items: center;
            gap: 2px;
            font-size: 11px;
            font-weight: 700;
            color: var(--wjx-text);
            font-variant-numeric: tabular-nums;
        }
        .wjx-pager-page-input {
            width: 34px;
            height: 26px;
            padding: 0 2px;
            box-sizing: border-box;
            border: 1px solid var(--wjx-line);
            border-radius: 8px;
            background: #ffffff;
            color: var(--wjx-text);
            font-size: 11px;
            font-weight: 700;
            font-family: inherit;
            text-align: center;
            outline: none;
            -moz-appearance: textfield;
            appearance: textfield;
        }
        .wjx-pager-page-input::-webkit-outer-spin-button,
        .wjx-pager-page-input::-webkit-inner-spin-button {
            margin: 0;
            -webkit-appearance: none;
        }
        .wjx-pager-page-input:focus {
            border-color: var(--wjx-primary);
            box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.12);
        }
        .wjx-pager-size {
            height: 26px;
            padding: 0 4px;
            box-sizing: border-box;
            border: 1px solid var(--wjx-line);
            border-radius: 8px;
            background: #ffffff;
            color: #334155;
            font-size: 10.5px;
            font-weight: 600;
            font-family: inherit;
            cursor: pointer;
            outline: none;
        }
        .wjx-pager-size:focus {
            border-color: var(--wjx-primary);
            box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.12);
        }
        .wjx-toast {
            position: fixed;
            right: 24px;
            bottom: 24px;
            z-index: 2147483647;
            max-width: 320px;
            padding: 12px 14px;
            border-radius: 8px;
            color: #ffffff;
            background: rgba(0, 82, 217, 0.94);
            box-shadow: 0 12px 28px rgba(0, 82, 217, 0.20);
            font-size: 13px;
            line-height: 1.5;
            opacity: 0;
            transform: translateY(8px);
            transition: opacity 0.18s ease, transform 0.18s ease;
            pointer-events: none;
        }
        .wjx-toast.is-actionable {
            max-width: 300px;
            padding: 10px 12px;
            font-size: 12px;
            line-height: 1.6;
            background: rgba(19, 50, 104, 0.96);
            box-shadow: 0 10px 24px rgba(19, 50, 104, 0.18);
            pointer-events: auto;
            cursor: pointer;
        }
        .wjx-toast .wjx-toast-link {
            color: #ffd36b;
            font-weight: 700;
        }
        .wjx-toast.is-visible {
            opacity: 1;
            transform: translateY(0);
        }
        .wjx-progress-modal {
            position: fixed;
            top: 16px;
            left: 50%;
            z-index: 2147483647;
            min-width: 240px;
            padding: 14px 18px;
            border-radius: 10px;
            border: 1px solid #b9d2ff;
            background: rgba(255, 255, 255, 0.98);
            color: var(--wjx-text);
            box-shadow: 0 12px 32px rgba(0, 82, 217, 0.18);
            font-family: "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif;
            text-align: center;
            opacity: 0;
            transform: translate(-50%, -8px);
            transition: opacity 0.2s ease, transform 0.2s ease;
            pointer-events: none;
        }
        .wjx-progress-modal.is-visible {
            opacity: 1;
            transform: translate(-50%, 0);
            pointer-events: auto;
        }
        .wjx-progress-title {
            margin: 0 0 8px;
            font-size: 13px;
            font-weight: 700;
            color: var(--wjx-primary-deep);
        }
        .wjx-progress-count {
            margin: 0 0 10px;
            font-size: 16px;
            font-weight: 800;
            color: var(--wjx-text);
        }
        .wjx-progress-bar-wrap {
            height: 8px;
            margin-bottom: 8px;
            border-radius: 999px;
            background: #e8f1ff;
            overflow: hidden;
        }
        .wjx-progress-bar {
            height: 100%;
            width: 0;
            border-radius: 999px;
            background: linear-gradient(90deg, var(--wjx-primary), #3d8bff);
            transition: width 0.25s ease;
        }
        .wjx-progress-percent {
            margin: 0;
            font-size: 12px;
            font-weight: 700;
            color: var(--wjx-subtle);
        }
        .wjx-progress-stop {
            margin-top: 12px;
            min-height: 34px;
            padding: 0 16px;
            border-radius: 6px;
            border: 1px solid #ffb4b4;
            background: #fff5f5;
            color: #d4380d;
            font-size: 13px;
            font-weight: 700;
            cursor: pointer;
        }
        .wjx-progress-stop:hover {
            background: #ffece8;
        }
        .wjx-hidden {
            display: none;
        }
        .wjx-file-input {
            display: none;
        }
        /* 底部固定操作栏：主 CTA 常驻可见，不随面板内容滚动 */
        .wjx-footer {
            flex: 0 0 auto;
            padding: 10px 14px 12px;
            background: rgba(255, 255, 255, 0.94);
            border-top: 1px solid var(--wjx-line-soft);
            box-shadow: 0 -6px 16px -12px rgba(15, 23, 42, 0.35);
        }
        .wjx-footer-btn {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            width: 100%;
            min-height: 42px;
            border: 1px solid transparent;
            border-radius: 14px;
            color: #ffffff;
            background: linear-gradient(100deg, #2563eb, #4f46e5);
            font-size: 13px;
            font-weight: 700;
            font-family: inherit;
            letter-spacing: 0.01em;
            cursor: pointer;
            box-shadow: 0 6px 16px -6px rgba(37, 99, 235, 0.55);
            transition: filter 0.18s ease, transform 0.1s ease;
        }
        .wjx-footer-btn:hover {
            filter: brightness(1.06);
        }
        .wjx-footer-btn:active {
            transform: scale(0.99);
        }
        .wjx-footer-btn svg {
            width: 15px;
            height: 15px;
            flex-shrink: 0;
        }
        @media (max-width: 640px) {
            #${PANEL_ID} {
                top: auto;
                right: 10px;
                left: 10px;
                bottom: 10px;
                width: auto;
                min-width: 0;
                max-width: none;
                max-height: 82vh;
            }
            .wjx-metrics,
            .wjx-actions,
            .wjx-toolbar {
                grid-template-columns: repeat(2, minmax(0, 1fr));
            }
            /* 移动端小屏：每题只放两列权重框，三列会把输入框挤到无法点按 */
            .wjx-grid {
                grid-template-columns: repeat(2, minmax(0, 1fr));
            }
            .wjx-questions-body {
                max-height: none;
            }
        }
    `;

    function init() {
        // 破解右键、选择和复制限制
        try {
            document.oncontextmenu = () => true;
            document.onselectstart = () => true;
            document.oncopy = () => true;
            document.onpaste = () => true;
            if (window.$ && window.$.fn) {
                $('body').css('user-select', 'text');
            }
        } catch (e) {
            logWarning('解除复制限制失败', e);
        }

        State.surveyKey = createSurveyKey();
        // 完成页的 pathname 通常与作答页不同。仅允许本标签页中、刚刚由本任务
        // 产生的待确认 token 把会话带到完成页，避免同域其它问卷串份。
        const completionPage = isCompletionPage();
        selectTaskStorage(completionPage);

        // 样式必须先注入，且要在「完成页分支」之前：
        // 完成页（handleCompletion）也会用进度弹窗和 toast，而它们的外观全部定义在 STYLE_TEXT 里。
        // 旧顺序是先判断完成页、直接 return，导致完成页上的进度弹窗只有 injectProgressStyles
        // 补充的那条 .wjx-progress-status，容器本身没有 position/背景，变成一个贴在文档流里的透明块。
        injectStyles();

        if (completionPage) {
            handleCompletion();
            return;
        }

        if (document.getElementById(PANEL_ID)) {
            return;
        }

        renderPanel();
        refreshQuestions({ silent: true, preserveInputs: false });
        updateAllRelationVisibility();
        scheduleRescan();

        checkAndContinueAutomation();
    }

    function isCompletionPage() {
        if (findQuestionNodes().some((node) => isNodeVisible(node))) {
            return false;
        }
        const markers = Array.from(document.querySelectorAll('#QEnd, .QEnd, .endtext, .div_end, .success-tip'))
            .filter(isNodeVisible).map(node => node.textContent);
        const status = [document.title, ...markers].join(' ');
        if (/问卷已结束|已关闭|停止收集|提交失败|已过期/.test(status)) {
            return false;
        }
        if (/感谢您的参与|提交成功|谢谢您的填写|答卷已提交/.test(status)) {
            return true;
        }
        return /\/(?:complete\w*\.aspx|join\/complete\w*|done|finish|thank\w*|result\.aspx)(?:\/|$)/i.test(location.pathname);
    }

    const PENDING_SUBMIT_KEY = 'WJX_PENDING_SUBMIT';
    let automationEpoch = 0;
    let relationVisibilityTimer = null;
    let relationListenersBound = false;
    const STOP_OWNER_KEY = AUTOMATION_STOPPED_KEY + '_OWNER';
    const RUN_KEY = 'WJX_ACTIVE_RUN:';

    // 以问卷为单位存储。旧键只在空闲或属于当前问卷时同步，兼容升级前的页面。
    const taskStore = {
        key(key, owner = State.surveyKey) { return key + ':' + owner; },
        legacyOwner(key) {
            try {
                return JSON.parse(localStorage.getItem(key) || 'null')?.surveyKey;
            } catch (error) {
                return null;
            }
        },
        read(key) {
            const scoped = localStorage.getItem(this.key(key));
            if (scoped !== null) return scoped;
            return this.legacyOwner(key) === State.surveyKey ? localStorage.getItem(key) : null;
        },
        write(key, raw, owner = State.surveyKey) {
            localStorage.setItem(this.key(key, owner), raw);
            const previous = this.legacyOwner(key);
            if (!previous || previous === owner) {
                try { localStorage.setItem(key, raw); } catch (error) {
                    logWarning('同步旧版存档失败', error);
                }
            }
        },
        remove(key) {
            localStorage.removeItem(this.key(key));
            if (this.legacyOwner(key) === State.surveyKey) localStorage.removeItem(key);
        }
    };

    function readPendingSubmission() {
        try {
            const pending = JSON.parse(sessionStorage.getItem(PENDING_SUBMIT_KEY) || 'null');
            return pending && pending.token && pending.surveyKey && Date.now() - pending.time < 120000
                ? pending : null;
        } catch (error) {
            return null;
        }
    }
    function selectTaskStorage(completed) {
        const pending = readPendingSubmission();
        if (completed && pending) State.surveyKey = pending.surveyKey;
    }

    function loadAutomationSession() {
        try {
            const parsed = JSON.parse(taskStore.read(REMAINING_COUNT_KEY) || 'null');
            if (!parsed || parsed.surveyKey !== State.surveyKey ||
                !Number.isSafeInteger(parsed.remaining) || parsed.remaining < 0) return null;
            if (parsed.runId && sessionStorage.getItem(RUN_KEY + State.surveyKey) !== parsed.runId) return null;
            if (parsed.url && new URL(parsed.url, location.href).origin !== location.origin) return null;
            return parsed;
        } catch (error) {
            return null;
        }
    }

    function saveAutomationSession(session) {
        try {
            taskStore.write(REMAINING_COUNT_KEY, JSON.stringify(session), session.surveyKey);
            return true;
        } catch (error) {
            logWarning('保存自动化会话失败', error);
            return false;
        }
    }

    // 导航可能在 click 回调中同步发生，必须先记录本标签页的待确认提交。
    function recordPendingSubmission() {
        const session = loadAutomationSession();
        if (!session || session.paused || session.skipping || !session.remaining) return false;
        const token = String(Date.now()) + '_' + Math.random();
        session.pendingToken = token;
        const pending = { token, surveyKey: State.surveyKey, time: Date.now() };
        sessionStorage.setItem(PENDING_SUBMIT_KEY, JSON.stringify(pending));
        if (saveAutomationSession(session)) return true;
        sessionStorage.removeItem(PENDING_SUBMIT_KEY);
        return false;
    }

    function clearPendingSubmission(session) {
        if (session) delete session.pendingToken;
        if (readPendingSubmission()?.surveyKey === State.surveyKey) sessionStorage.removeItem(PENDING_SUBMIT_KEY);
    }

    function scheduleNextSubmissionRedirect(session) {
        const epoch = automationEpoch;
        const url = session?.url;
        if (!url) {
            endAutomationSession('缺失问卷地址，无法续跑下一份');
            return false;
        }
        clearTimeout(automationRedirectTimer);
        automationRedirectTimer = setTimeout(() => {
            automationRedirectTimer = null;
            if (!isAutomationStillActive()) {
                return;
            }
            if (automationEpoch !== epoch) return;
            location.href = url;
        }, 2000);
        return true;
    }

    function handleCompletion() {
        const pending = readPendingSubmission();
        if (!pending || pending.surveyKey !== State.surveyKey || isAutomationInterrupted() || !isCompletionPage()) return;
        const session = loadAutomationSession();
        if (!session || pending.token !== session.pendingToken) return;
        let remaining = session.remaining;
        if (session.completionHandled) {
            if (remaining > 0) {
                hidePanelForAutomation();
                showAutomationProgress();
                scheduleNextSubmissionRedirect(session);
            }
            return;
        }
        if (remaining > 0) {
            remaining -= 1;
            session.remaining = remaining;
            session.retryCount = 0;
            session.verifyFailures = 0;
            session.lastError = '';
            session.attemptQuotaSnapshot = null;
            session.completionHandled = true;
            // 刷新同一完成页可以恢复跳转，completionHandled 保证只计一次。
            if (!saveAutomationSession(session)) return;

            if (remaining > 0) {
                ensureTotalCountForAutomation();
                hidePanelForAutomation();
                showAutomationProgress();
                scheduleNextSubmissionRedirect(session);
            } else {
                endAutomationSession('所有自动化提交任务已完成！');
            }
            updateAutomationProgress();
        }
    }

    function checkAndContinueAutomation() {
        // 跨页面持久化的停止标志：用户上次点过“停止提交”，
        // 即便完成页→首页的 location.href 跳转把内存标志清零，这里仍能拦住续跑。
        if (isAutomationAborted()) {
            return;
        }
        const session = loadAutomationSession();
        if (session && session.skipping) {
            session.skipping = false;
            saveAutomationSession(session);
        }
        if (session && session.paused) {
            hidePanelForAutomation();
            showAutomationProgress();
            return;
        }
        const remaining = session ? Math.max(0, Number(session.remaining) || 0) : 0;
        if (remaining > 0) {
            if (session.pendingToken || session.completionHandled) {
                // 未看到完成信号就回到作答页时，不自动重复提交。
                if (!session.completionHandled) {
                    restoreAttemptQuotaSnapshot(session);
                    session.attemptQuotaSnapshot = null;
                    session.paused = true;
                    session.lastError = '上次提交结果未确认，请核实后决定是否继续。';
                }
                clearPendingSubmission(session);
                session.completionHandled = false;
                saveAutomationSession(session);
                if (session.paused) {
                    hidePanelForAutomation();
                    showAutomationProgress();
                    return;
                }
            }
            ensureTotalCountForAutomation();
            ensureQuotaState();
            // 双重保险：定时器触发前再确认一次未被停止
            beginAutomationSession();
            const epoch = automationEpoch;
            setTimeout(() => {
                if (epoch !== automationEpoch || isAutomationInterrupted()) {
                    return;
                }
                executeAutoFillAndSubmit();
            }, 2000);
        }
    }

    function createSurveyKey() {
        return STORAGE_PREFIX + `${location.host}${location.pathname}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    }

    function injectStyles() {
        if (document.querySelector('style[data-wjx-panel]')) {
            return;
        }
        const style = document.createElement('style');
        style.setAttribute('data-wjx-panel', '1');
        style.textContent = STYLE_TEXT;
        document.head.appendChild(style);
    }

    function renderPanel() {
        const panel = document.createElement('aside');
        panel.id = PANEL_ID;
        panel.innerHTML = `
            <div class="wjx-head">
                <div class="wjx-head-top">
                    <div class="wjx-brand">
                        <span class="wjx-brand-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                            </svg>
                        </span>
                        <div class="wjx-brand-text">
                            <h2 class="wjx-title">问卷星自动填写</h2>
                            <span class="wjx-subtitle" id="wjx-panel-subtitle">配置面板 · 增强版</span>
                        </div>
                    </div>
                    <div class="wjx-head-actions">
                        <a class="wjx-feedback-link"
                           href="https://qm.qq.com/cgi-bin/qm/qr?k=576pg6G95bKB3A1nGXaUo3pY_xYdeBEW&amp;jump_from=webapi&amp;authKey=VEDKaRZobYLzHSWu87P/RqGVH6E7FiPrCfcNpkBURCDt3TbVCWJ8mUZ3yh3obWIa"
                           target="_blank" rel="noopener noreferrer" title="加入 QQ 群反馈问题">QQ群反馈</a>
                        <button type="button" class="wjx-toggle" id="wjx-toggle-panel" aria-label="收起面板">收起</button>
                    </div>
                </div>
            </div>
            <div class="wjx-body" id="wjx-panel-body">
                <section class="wjx-section">
                    <div class="wjx-metrics">
                        <div class="wjx-metric">
                            <span class="wjx-metric-label">识别题目</span>
                            <span class="wjx-metric-value" id="wjx-stat-total">0</span>
                        </div>
                        <div class="wjx-metric">
                            <span class="wjx-metric-label">题型种类</span>
                            <span class="wjx-metric-value" id="wjx-stat-types">0</span>
                        </div>
                    </div>
                </section>
                <section class="wjx-tiku-promo" aria-label="星夜题库资源入口">
                    <div class="wjx-tiku-promo-top">
                        <span class="wjx-tiku-promo-icon" aria-hidden="true">✦</span>
                        <span class="wjx-tiku-promo-copy">
                            <strong>星夜题库<em>千万免费</em></strong>
                            <small>支持 OCS 网课助手接入与配置</small>
                        </span>
                    </div>
                    <div class="wjx-tiku-promo-actions">
                        <a class="wjx-tiku-promo-link" href="https://tiku888.top/" target="_blank" rel="noopener noreferrer" title="在新标签页打开星夜题库">进入题库 ↗</a>
                        <a class="wjx-tiku-promo-link" href="https://tiku888.top/guide" target="_blank" rel="noopener noreferrer" title="查看 OCS 网课助手接入说明">OCS 接入说明 ↗</a>
                    </div>
                </section>
                <section class="wjx-section">
                    <h3 class="wjx-section-title">全局设置</h3>
                    <div class="wjx-field">
                        <label for="wjx-target-count">设计份数</label>
                        <input id="wjx-target-count" class="wjx-input" type="number" min="1" step="1" value="1" placeholder="请输入提交份数" />
                        <p class="wjx-count-hint" id="wjx-count-hint" aria-live="polite"></p>
                    </div>
                    <div class="wjx-field">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                            <label>分配模式</label>
                            <span style="font-size:11px;color:var(--wjx-muted);" id="wjx-mode-hint-inline">各选项数值为权重比例</span>
                        </div>
                        <div class="wjx-mode-switch">
                            <button type="button" class="wjx-mode-btn is-active" id="wjx-mode-ratio" data-mode="ratio">比例模式</button>
                            <button type="button" class="wjx-mode-btn" id="wjx-mode-count" data-mode="count">数量模式</button>
                        </div>
                        <p class="wjx-mode-hint" id="wjx-mode-hint">比例模式：各选项数值为权重比例。</p>
                    </div>
                    <div class="wjx-field">
                        <label for="wjx-speed-profile">填写速度</label>
                        <select id="wjx-speed-profile" class="wjx-input">
                            <option value="slow">慢速（模拟真人答题节奏）</option>
                            <option value="normal" selected>正常（推荐稳妥模式）</option>
                            <option value="fast">快速（适合批量测试）</option>
                        </select>
                    </div>
                    <div id="wjx-save-status" class="wjx-save-status" aria-live="polite">配置尚未修改</div>
                    <div class="wjx-actions">
                        <button type="button" class="wjx-btn wjx-btn-primary" id="wjx-randomize-all">一键随机全部</button>
                        <button type="button" class="wjx-btn wjx-btn-secondary" id="wjx-rescan">重新识别</button>
                        <button type="button" class="wjx-btn wjx-btn-secondary" id="wjx-export-config">导出当前配置</button>
                        <button type="button" class="wjx-btn wjx-btn-secondary" id="wjx-import-config">导入配置</button>
                        <input type="file" id="wjx-import-file" class="wjx-file-input" accept=".json,application/json" />
                        <button type="button" class="wjx-btn wjx-btn-secondary" id="wjx-preview-fill">预览填写（不提交）</button>
                        <button type="button" class="wjx-btn wjx-btn-secondary" id="wjx-preview-plan">预览选择（只高亮）</button>
                        <button type="button" class="wjx-btn wjx-btn-secondary" id="wjx-fill-to-submit" style="grid-column: span 2;">填写到提交前暂停</button>
                        <button type="button" class="wjx-btn wjx-btn-secondary" id="wjx-reset-config">恢复默认配置</button>
                        <button type="button" class="wjx-btn wjx-btn-secondary" id="wjx-clear-storage">清除本地数据</button>
                    </div>
                </section>
                <section class="wjx-section wjx-questions">
                    <div class="wjx-questions-head">
                        <h3 class="wjx-section-title">题目配置<span id="wjx-match-summary" style="margin-left:auto;font-size:10.5px;font-weight:500;color:var(--wjx-muted);"></span></h3>
                        <div class="wjx-toolbar">
                            <input id="wjx-question-search" class="wjx-input" type="search" placeholder="搜索题目编号或标题" />
                            <select id="wjx-question-type-filter" class="wjx-input">
                                <option value="all">全部题型</option>
                                <option value="radio">单选题</option>
                                <option value="checkbox">多选题</option>
                                <option value="dropdown">下拉题</option>
                                <option value="rating">评分题</option>
                                <option value="matrix">矩阵题</option>
                                <option value="slide">滑块题</option>
                                <option value="text">填空题</option>
                                <option value="text-number">└ 数字题</option>
                                <option value="text-phone">└ 号码题</option>
                                <option value="text-idcard">└ 身份证题</option>
                                <option value="text-email">└ 邮箱题</option>
                                <option value="location">地区题</option>
                                <option value="sorting">排序题</option>
                                <option value="proportion">占比题</option>
                                <option value="gapfill">填空组</option>
                            </select>
                        </div>
                    </div>
                    <div id="wjx-question-list" class="wjx-list wjx-questions-body"></div>
                    <div class="wjx-pager" id="wjx-question-pager" hidden>
                        <span class="wjx-pager-info" id="wjx-pager-info">共 0 题</span>
                        <div class="wjx-pager-controls">
                            <select class="wjx-pager-size" id="wjx-pager-size" title="每页显示题数">
                                <option value="10">10/页</option>
                                <option value="20">20/页</option>
                                <option value="50">50/页</option>
                                <option value="200">200/页</option>
                            </select>
                            <button type="button" class="wjx-pager-btn" id="wjx-pager-prev" title="上一页" aria-label="上一页">‹</button>
                            <span class="wjx-pager-page">
                                <input class="wjx-pager-page-input" id="wjx-pager-page" type="number" min="1" step="1" value="1" aria-label="当前页码" title="输入页码后回车可跳转" />
                                <span aria-hidden="true">/</span>
                                <span id="wjx-pager-total-pages">1</span>
                            </span>
                            <button type="button" class="wjx-pager-btn" id="wjx-pager-next" title="下一页" aria-label="下一页">›</button>
                        </div>
                    </div>
                </section>
            </div>
            <div class="wjx-footer">
                <button type="button" class="wjx-footer-btn" id="wjx-start-automation">
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"></path></svg>
                    <span>开始自动化提交</span>
                </button>
            </div>
        `;
        document.body.appendChild(panel);
        bindEvents(panel);
    }

    // 折叠/展开面板。折叠后只留下标题栏（footer 的 CTA 一并隐藏，
    // 否则折叠状态下底部会孤零零挂着一个大按钮）。
    function setPanelCollapsed(panel, collapsed) {
        if (!panel) {
            return;
        }
        panel.classList.toggle('is-collapsed', collapsed);
        const body = panel.querySelector('#wjx-panel-body');
        if (body) {
            body.classList.toggle('wjx-hidden', collapsed);
        }
        const button = panel.querySelector('#wjx-toggle-panel');
        if (button) {
            button.textContent = collapsed ? '展开' : '收起';
            button.setAttribute('aria-label', collapsed ? '展开面板' : '收起面板');
        }
    }

    function bindEvents(panel) {
        panel.querySelector('#wjx-toggle-panel').addEventListener('click', () => {
            setPanelCollapsed(panel, !panel.classList.contains('is-collapsed'));
        });

        panel.querySelector('#wjx-target-count').addEventListener('input', (event) => {
            State.config.targetCount = Math.max(1, Number(event.target.value) || 1);
            updateTargetCountHint();
            updateCountModeHints();
            scheduleConfigSave();
        });

        panel.querySelector('#wjx-speed-profile').addEventListener('change', (event) => {
            State.config.speedProfile = ['slow', 'normal', 'fast'].includes(event.target.value)
                ? event.target.value
                : 'normal';
            scheduleConfigSave();
        });

        panel.addEventListener('input', (event) => {
            if (event.target.matches('[data-role="weight-input"]')) {
                updateWeightVisuals(event.target.closest('.wjx-card'));
                if (isCountMode()) {
                    updateCountModeHints();
                }
            }
            if (event.target.matches('[data-role="weight-input"], [data-role="content-editor"], [data-role="slide-min"], [data-role="slide-max"], [data-role="option-fill"], [data-role="gap-value"]')) {
                scheduleConfigSave();
            }
        });

        const searchInput = panel.querySelector('#wjx-question-search');
        const typeFilter = panel.querySelector('#wjx-question-type-filter');
        [searchInput, typeFilter].forEach((element) => {
            if (element) {
                element.addEventListener('input', applyQuestionFilters);
                element.addEventListener('change', applyQuestionFilters);
            }
        });

        // ===== 分页控件 =====
        const pagerSize = panel.querySelector('#wjx-pager-size');
        if (pagerSize) {
            pagerSize.value = String(State.pager.pageSize);
            pagerSize.addEventListener('change', (event) => {
                setQuestionPageSize(event.target.value);
            });
        }
        const pagerPrev = panel.querySelector('#wjx-pager-prev');
        if (pagerPrev) {
            pagerPrev.addEventListener('click', () => {
                setQuestionPage(State.pager.page - 1);
            });
        }
        const pagerNext = panel.querySelector('#wjx-pager-next');
        if (pagerNext) {
            pagerNext.addEventListener('click', () => {
                setQuestionPage(State.pager.page + 1);
            });
        }
        const pagerPageInput = panel.querySelector('#wjx-pager-page');
        if (pagerPageInput) {
            // 光标离开/回车时才跳转：边输入边跳会让「输入 12」在打完 1 时先跳到第 1 页。
            pagerPageInput.addEventListener('change', (event) => {
                setQuestionPage(event.target.value);
            });
            pagerPageInput.addEventListener('keydown', (event) => {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    setQuestionPage(event.target.value);
                    event.target.blur();
                }
            });
        }

        panel.querySelector('#wjx-mode-ratio').addEventListener('click', () => {
            setDistributionMode('ratio');
        });
        panel.querySelector('#wjx-mode-count').addEventListener('click', () => {
            setDistributionMode('count');
        });

        panel.querySelector('#wjx-randomize-all').addEventListener('click', () => {
            randomizeAllQuestions();
        });

        panel.querySelector('#wjx-rescan').addEventListener('click', () => {
            refreshQuestions({ silent: false, preserveInputs: true });
        });

        panel.querySelector('#wjx-export-config').addEventListener('click', () => {
            exportCurrentConfig();
        });

        panel.querySelector('#wjx-import-config').addEventListener('click', () => {
            const fileInput = panel.querySelector('#wjx-import-file');
            if (fileInput) {
                fileInput.click();
            }
        });

        panel.querySelector('#wjx-import-file').addEventListener('change', (event) => {
            const file = event.target.files && event.target.files[0];
            importConfigFromFile(file);
            event.target.value = '';
        });

        panel.querySelector('#wjx-start-automation').addEventListener('click', () => {
            if (!panel.querySelector('#wjx-target-count').checkValidity() ||
                !Number.isSafeInteger(panel.querySelector('#wjx-target-count').valueAsNumber)) {
                showToast('设计份数必须是正整数。');
                return;
            }
            if (panel.querySelector('#wjx-start-automation').dataset.running === '1') {
                return;
            }
            panel.querySelector('#wjx-start-automation').dataset.running = '1';
            try {
                syncStateFromDom();
                if (!saveConfig()) {
                    showToast('配置无法保存，已停止启动以避免数据丢失。');
                    return;
                }
                startAutomation();
            } finally {
                panel.querySelector('#wjx-start-automation').dataset.running = '';
            }
        });

        const previewBtn = panel.querySelector('#wjx-preview-fill');
        if (previewBtn) {
            previewBtn.addEventListener('click', async () => {
                if (previewBtn.dataset.running === '1') {
                    return;
                }
                previewBtn.dataset.running = '1';
                previewBtn.textContent = '正在预览填写…';
                try {
                    await previewFillOnce();
                } finally {
                    previewBtn.dataset.running = '';
                    previewBtn.textContent = '预览填写（不提交）';
                }
            });
        }

        const previewPlanBtn = panel.querySelector('#wjx-preview-plan');
        if (previewPlanBtn) {
            previewPlanBtn.addEventListener('click', async () => {
                if (previewPlanBtn.dataset.running === '1') {
                    return;
                }
                previewPlanBtn.dataset.running = '1';
                previewPlanBtn.textContent = '正在生成预览…';
                try {
                    await previewSelectionPlan();
                } finally {
                    previewPlanBtn.dataset.running = '';
                    previewPlanBtn.textContent = '预览选择（只高亮）';
                }
            });
        }

        const fillToSubmitBtn = panel.querySelector('#wjx-fill-to-submit');
        if (fillToSubmitBtn) {
            fillToSubmitBtn.addEventListener('click', async () => {
                if (fillToSubmitBtn.dataset.running === '1') {
                    return;
                }
                fillToSubmitBtn.dataset.running = '1';
                const originalText = fillToSubmitBtn.textContent;
                fillToSubmitBtn.textContent = '正在填写…';
                try {
                    await fillToSubmitAndPause();
                } finally {
                    fillToSubmitBtn.dataset.running = '';
                    fillToSubmitBtn.textContent = originalText;
                }
            });
        }
        panel.querySelector('#wjx-reset-config').addEventListener('click', () => {
            resetCurrentSurveyConfig();
        });
        panel.querySelector('#wjx-clear-storage').addEventListener('click', () => {
            clearCurrentSurveyStorage();
        });

        panel.addEventListener('click', (event) => {
            const trigger = event.target.closest('[data-preset]');
            if (trigger) {
                applyPreset(trigger.closest('.wjx-card'), trigger.dataset.preset);
                scheduleConfigSave();
                return;
            }
            const action = event.target.closest('[data-action]');
            if (action) {
                handleQuestionAction(action.closest('.wjx-card'), action.dataset.action);
            }
        });
    }

    function refreshQuestions(options) {
        const settings = Object.assign({ silent: false, preserveInputs: true }, options);
        const previousQuestions = settings.preserveInputs ? collectCurrentQuestionsFromDom() : [];
        // 设计份数只在「采信面板现值」时才从 DOM 读。
        // 初始化与清除本地数据时面板还是模板默认的 value="1"，
        // 若照样读 DOM，就会把 localStorage 里存着的份数覆盖回 1。
        const previousTargetCount = settings.preserveInputs ? getCurrentTargetCount() : null;
        const savedConfig = loadConfig();
        const scannedQuestions = scanQuestions();

        State.config = mergeConfig(savedConfig, previousQuestions, previousTargetCount, scannedQuestions);
        // 先把手里的权威份数写回输入框，再算「数量模式提示」。
        // updateCountModeHints 里的提示文字要走 getCurrentTargetCount() 读 DOM，
        // 若此时输入框还是模板默认的 value="1"，提示会按 1 份算出来（与存档不一致）。
        const targetInput = document.getElementById('wjx-target-count');
        if (targetInput) {
            targetInput.value = String(State.config.targetCount);
        }
        renderStats();
        renderQuestionList();
        updateCountModeHints();
        updateTargetCountHint();
        const speedInput = document.getElementById('wjx-speed-profile');
        if (speedInput) {
            speedInput.value = ['slow', 'normal', 'fast'].includes(State.config.speedProfile)
                ? State.config.speedProfile
                : 'normal';
        }
        updateDistributionModeUI();

        if (shouldAutoRandomize(settings, previousQuestions, savedConfig, scannedQuestions)) {
            randomizeAllQuestions({ silent: true });
        }

        // 重新识别题目时，清空文本答案去重缓存，避免旧题目的文本残留
        clearUsedTextAnswers();
        updateAllRelationVisibility();

        if (!settings.silent) {
            const relationCount = scannedQuestions.filter((item) => Array.isArray(item.relations) && item.relations.length).length;
            if (scannedQuestions.length) {
                const relationTip = relationCount ? `，其中 ${relationCount} 道含题目关联` : '';
                showToast(`已重新识别 ${scannedQuestions.length} 道题${relationTip}。`);
            } else {
                showToast('当前页面没有识别到可配置题目。');
            }
        }
    }

    function shouldAutoRandomize(settings, previousQuestions, savedConfig, scannedQuestions) {
        if (!scannedQuestions.length) {
            return false;
        }
        if (settings.preserveInputs && previousQuestions.length) {
            return false;
        }
        // 已保存的均等权重、零权重和留空配置都是显式选择。
        return !savedConfig?.questions?.some?.(q => q && findMatchingQuestion(scannedQuestions, q));
    }

    function mergeConfig(savedConfig, previousQuestions, previousTargetCount, scannedQuestions) {
        const mergedQuestions = scannedQuestions.map((question) => {
            const previous = findMatchingQuestion(previousQuestions, question) || findMatchingQuestion(savedConfig && savedConfig.questions, question);
            if (!previous) {
                return question;
            }

            const next = Object.assign({}, question);
            next.enabled = previous.enabled !== false;
            // 校验类型来自页面 DOM，不能写死沿用旧配置：问卷改题后 verify 可能变了。
            next.textRequirement = question.textRequirement || previous.textRequirement || 'text';
            // 弹层选择题（多级下拉）无法自动填写，标记出来供面板提示与自动化跳过。
            next.pickerBased = question.pickerBased === true;
            next.optionFills = mergeOptionFills(previous.optionFills, question.optionFills);
            // 填空组：结构（格子数量/标签）以本次扫描为准，用户填的值仅在数量一致时沿用。
            if (question.type === 'gapfill') {
                const previousValues = Array.isArray(previous.gapValues) ? previous.gapValues : [];
                const scannedCount = Array.isArray(question.gapValues) ? question.gapValues.length : 0;
                next.gapValues = Array.from({ length: scannedCount }, (value, index) => {
                    const kept = String(previousValues[index] == null ? '' : previousValues[index]).trim();
                    return kept || question.gapValues[index];
                });
            }
            if (question.type === 'text') {
                // 扫描结果与导入结果都不保证带 content（normalizeImportedConfig 会给每道题补
                // weights: []，但不会补 content；text 题扫描出的原值走 textRequirement 分支）。
                // 两侧都做兜底，否则缺字段时 .slice() 抛 TypeError，被 importConfigFromFile
                // 的 catch 吞成「配置文件解析失败」，用户以为 JSON 坏了。
                next.content = Array.isArray(previous.content) && previous.content.length
                    ? previous.content.slice()
                    : (Array.isArray(question.content) ? question.content.slice() : []);
            } else if (question.type === 'slide') {
                next.minScore = clampScore(previous.minScore, question.minScore);
                next.maxScore = clampScore(previous.maxScore, question.maxScore);
                if (next.maxScore < next.minScore) {
                    next.maxScore = next.minScore;
                }
            } else if (Array.isArray(previous.weights)
                && Array.isArray(question.weights)
                && previous.weights.length === question.weights.length) {
                // question.weights 必须显式判数组：填空组（gapfill）、身份证/号码等题型扫描结果
                // 根本没有 weights 字段，旧写法 question.weights.length 直接抛
                // TypeError: Cannot read properties of undefined (reading 'length')。
                // 这是「导入自己导出的配置必失败」的根因——normalizeImportedConfig 会给导入题补
                // weights: []，于是 previous.weights 有值、question.weights 为 undefined。
                next.weights = previous.weights.slice();
            }
            return next;
        });

        const mode = normalizeDistributionMode(
            (savedConfig && savedConfig.distributionMode) ||
            State.config.distributionMode
        );

        return {
            targetCount: Math.max(1, Number(previousTargetCount || (savedConfig && savedConfig.targetCount) || 1) || 1),
            distributionMode: mode,
            speedProfile: ['slow', 'normal', 'fast'].includes(savedConfig && savedConfig.speedProfile)
                ? savedConfig.speedProfile
                : 'normal',
            questions: mergedQuestions
        };
    }

    // 合并「选项内嵌填空」配置：以本次页面扫描出的结构为准（哪些选项带输入框是 DOM 事实），
    // 只在结构一致时沿用用户上次填的值，避免问卷换题后把旧值写到错误选项上。
    function mergeOptionFills(previousFills, scannedFills) {
        const base = Array.isArray(scannedFills) ? scannedFills.map((item) => Object.assign({}, item)) : [];
        if (!Array.isArray(previousFills) || !previousFills.length) {
            return base;
        }
        return base.map((scanned, index) => {
            const previous = previousFills[index];
            if (!previous || typeof previous !== 'object') {
                return scanned;
            }
            // 上一次该位置没有内嵌框、这次有（或反之），结构已变，用扫描结果。
            if (!scanned || !scanned.enabled !== !previous.enabled) {
                return scanned;
            }
            const value = String(previous.value == null ? '' : previous.value).trim();
            if (previous.value == null) return scanned;
            return { enabled: scanned.enabled, value };
        });
    }

    function findMatchingQuestion(list, question) {
        if (!Array.isArray(list)) {
            return null;
        }
        return list.find((item) => item && String(item.id) === String(question.id) && item.type === question.type) || null;
    }

    function loadConfig() {
        try {
            return JSON.parse(localStorage.getItem(State.surveyKey) || 'null');
        } catch (error) {
            return null;
        }
    }

    function saveConfig() {
        try {
            localStorage.setItem(State.surveyKey, JSON.stringify(buildConfigPayload()));
            setSaveStatus('配置已保存', 'saved');
            return true;
        } catch (error) {
            setSaveStatus('配置保存失败，请导出备份', 'error');
            logWarning('保存配置失败', error);
            return false;
        }
    }

    let saveConfigTimer = null;
    function setSaveStatus(message, state) {
        const element = document.getElementById('wjx-save-status');
        if (!element) {
            return;
        }
        element.textContent = message;
        element.classList.toggle('is-saved', state === 'saved');
        element.classList.toggle('is-error', state === 'error');
    }

    function scheduleConfigSave() {
        setSaveStatus('正在保存…', '');
        clearTimeout(saveConfigTimer);
        saveConfigTimer = setTimeout(() => {
            syncStateFromDom();
            saveConfig();
        }, 350);
    }

    function buildConfigPayload() {
        return {
            targetCount: State.config.targetCount,
            distributionMode: normalizeDistributionMode(State.config.distributionMode),
            speedProfile: ['slow', 'normal', 'fast'].includes(State.config.speedProfile) ? State.config.speedProfile : 'normal',
            questions: State.config.questions
        };
    }

    function cloneQuestionForExport(question) {
        const next = Object.assign({}, question);
        if (Array.isArray(next.optionLabels)) {
            next.optionLabels = next.optionLabels.slice();
        }
        if (Array.isArray(next.weights)) {
            next.weights = next.weights.slice();
        }
        if (Array.isArray(next.content)) {
            next.content = next.content.slice();
        }
        if (Array.isArray(next.relations)) {
            next.relations = next.relations.map((relation) => Object.assign({}, relation));
        }
        if (Array.isArray(next.optionFills)) {
            next.optionFills = next.optionFills.map((fill) => Object.assign({}, fill));
        }
        if (Array.isArray(next.gapLabels)) {
            next.gapLabels = next.gapLabels.slice();
        }
        if (Array.isArray(next.gapValues)) {
            next.gapValues = next.gapValues.slice();
        }
        return next;
    }

    function buildConfigExportSnapshot() {
        syncStateFromDom();
        return {
            version: CONFIG_EXPORT_VERSION,
            exportedAt: new Date().toISOString(),
            surveyKey: State.surveyKey,
            targetCount: State.config.targetCount,
            distributionMode: normalizeDistributionMode(State.config.distributionMode),
            speedProfile: State.config.speedProfile,
            questions: State.config.questions.map((question) => cloneQuestionForExport(question))
        };
    }

    function downloadJsonFile(filename, payload) {
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function exportCurrentConfig() {
        syncStateFromDom();
        if (!State.config.questions.length) {
            showToast('当前没有可导出的题目配置。');
            return;
        }
        const payload = buildConfigExportSnapshot();
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
        downloadJsonFile(`wjx-config-${stamp}.json`, payload);
        showToast('配置已导出为 JSON 文件。');
    }

    function normalizeImportedConfig(raw) {
        if (!raw || typeof raw !== 'object') {
            return null;
        }
        const questions = Array.isArray(raw.questions) ? raw.questions : null;
        if (!questions || !questions.length) {
            return null;
        }
        const allowedTypes = new Set(Object.keys(TYPE_LABELS));
        const normalizedQuestions = questions.filter((question) => {
            return question && question.id != null && allowedTypes.has(question.type);
        }).map((question) => ({
            id: String(question.id),
            type: question.type,
            enabled: question.enabled !== false,
            weights: Array.isArray(question.weights)
                ? question.weights.map((value) => Math.max(0, Number.isFinite(Number(value)) ? Number(value) : 0))
                : [],
            content: Array.isArray(question.content)
                ? question.content.slice(0, 500).map((value) => String(value).trim()).filter(Boolean)
                : [],
            minScore: clampScore(question.minScore, 1),
            maxScore: clampScore(question.maxScore, 100),
            proportionTotal: Math.max(1, Number(question.proportionTotal) || 100),
            textRequirement: ['text', 'number', 'phone', 'idcard', 'email'].includes(question.textRequirement)
                ? question.textRequirement
                : 'text',
            optionFills: Array.isArray(question.optionFills)
                ? question.optionFills.map((fill) => ({
                    enabled: !!(fill && fill.enabled),
                    value: String(fill && fill.value != null ? fill.value : '').trim().slice(0, 200)
                }))
                : [],
            gapLabels: Array.isArray(question.gapLabels)
                ? question.gapLabels.slice(0, 50).map((label) => String(label == null ? '' : label).trim().slice(0, 20))
                : [],
            gapValues: Array.isArray(question.gapValues)
                ? question.gapValues.slice(0, 50).map((value) => String(value == null ? '' : value).trim().slice(0, 200))
                : [],
            relations: Array.isArray(question.relations)
                ? question.relations.slice(0, 100).map((relation) => ({
                    topicId: String(relation && relation.topicId || ''),
                    optionIndex: Math.max(1, Math.floor(Number(relation && relation.optionIndex) || 1))
                })).filter((relation) => relation.topicId)
                : []
        }));
        if (!normalizedQuestions.length) {
            return null;
        }
        return {
            targetCount: Math.min(10000, Math.max(1, Number(raw.targetCount) || 1)),
            distributionMode: normalizeDistributionMode(raw.distributionMode),
            speedProfile: ['slow', 'normal', 'fast'].includes(raw.speedProfile) ? raw.speedProfile : 'normal',
            questions: normalizedQuestions
        };
    }

    function importConfigFromFile(file) {
        if (!file) {
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            // 解析与应用必须分开 try：两者放在同一个 catch 里时，applyImportedConfig 内部
            // 的任何异常（字段缺失、本地存储写满…）都会被报成「请检查 JSON 格式」，
            // 用户拿着完全合法的文件也查不出问题。
            let raw = null;
            try {
                raw = JSON.parse(String(reader.result || ''));
            } catch (error) {
                showToast('配置文件解析失败，请检查 JSON 格式。');
                logWarning('配置文件 JSON 解析失败', error);
                return;
            }
            try {
                applyImportedConfig(raw);
            } catch (error) {
                showToast('配置文件读取成功，但应用时出错，请反馈该文件。');
                logWarning('应用导入配置失败', error);
            }
        };
        reader.onerror = () => {
            showToast('读取配置文件失败。');
        };
        reader.readAsText(file, 'utf-8');
    }

    function applyImportedConfig(raw) {
        if (raw?.targetCount != null && (!Number.isSafeInteger(Number(raw.targetCount)) || Number(raw.targetCount) < 1)) {
            showToast('导入失败，设计份数必须是正整数。');
            return;
        }
        const imported = normalizeImportedConfig(raw);
        if (!imported) {
            showToast('配置文件格式无效，需包含 questions 数组。');
            return;
        }

        const scannedQuestions = scanQuestions();
        if (!scannedQuestions.length) {
            showToast('当前页面未识别到题目，请先打开问卷题目页再导入。');
            return;
        }

        const matched = imported.questions.filter((question) => findMatchingQuestion(scannedQuestions, question)).length;
        if (!matched) {
            showToast('导入配置与当前问卷没有匹配题目，未修改现有配置。');
            return;
        }

        const current = collectCurrentQuestionsFromDom();
        const preserved = current.filter(q => !findMatchingQuestion(imported.questions, q));
        State.config = mergeConfig(imported, preserved, imported.targetCount, scannedQuestions);
        State.config.distributionMode = imported.distributionMode;
        State.config.speedProfile = imported.speedProfile;
        const saved = saveConfig();
        renderStats();
        renderQuestionList();

        const targetInput = document.getElementById('wjx-target-count');
        if (targetInput) {
            targetInput.value = String(State.config.targetCount);
        }
        updateTargetCountHint();
        const speedInput = document.getElementById('wjx-speed-profile');
        if (speedInput) {
            speedInput.value = State.config.speedProfile;
        }
        updateDistributionModeUI();
        updateCountModeHints();
        updateAllRelationVisibility();
        if (!saved) {
            showToast('已应用导入配置，但本地保存失败。请导出备份。');
            return;
        }

        const unmatched = imported.questions.length - matched;
        showToast(`已导入配置：匹配 ${matched} 道，未匹配 ${unmatched} 道。`, { duration: 4200 });
        if (unmatched > 0) {
            logWarning('导入配置存在未匹配题目', imported.questions.filter((question) => !findMatchingQuestion(scannedQuestions, question)));
        }
    }

    function normalizeDistributionMode(mode) {
        return mode === 'count' ? 'count' : 'ratio';
    }

    function isCountMode() {
        return normalizeDistributionMode(State.config.distributionMode) === 'count';
    }

    function supportsCountDistribution(type) {
        return ['radio', 'dropdown', 'rating', 'checkbox', 'matrix'].includes(type);
    }

    function setDistributionMode(mode) {
        syncStateFromDom();
        State.config.distributionMode = normalizeDistributionMode(mode);
        saveConfig();
        updateDistributionModeUI();
        renderQuestionList();
        updateCountModeHints();
        showToast(mode === 'count' ? '已切换为数量模式' : '已切换为比例模式');
    }

    function updateDistributionModeUI() {
        const mode = normalizeDistributionMode(State.config.distributionMode);
        State.config.distributionMode = mode;
        const ratioBtn = document.getElementById('wjx-mode-ratio');
        const countBtn = document.getElementById('wjx-mode-count');
        const hint = document.getElementById('wjx-mode-hint');
        if (ratioBtn) {
            ratioBtn.classList.toggle('is-active', mode === 'ratio');
        }
        if (countBtn) {
            countBtn.classList.toggle('is-active', mode === 'count');
        }
        if (hint) {
            hint.textContent = mode === 'count'
                ? '数量模式：各选项数值为该选项被选中的次数。无关联题目次数合计应等于设计份数；有关联题目次数合计应等于其父题对应选项的次数。'
                : '比例模式：各选项数值为权重比例。';
        }
        // 标题行右侧的一行摘要（设计稿里「比例模式：各选项数值为权重比例」那个位置）
        const inlineHint = document.getElementById('wjx-mode-hint-inline');
        if (inlineHint) {
            inlineHint.textContent = mode === 'count' ? '各选项数值为选中次数' : '各选项数值为权重比例';
        }
    }

    function getWeightInputSuffix(type) {
        if (type === 'proportion') {
            return '占比';
        }
        return isCountMode() ? '次数' : '比例';
    }

    function getRandomPresetLabel() {
        return isCountMode() ? '均衡次数' : '随机比例';
    }

    function distributeCountsEvenly(optionCount, total) {
        // 0 项时不能返回 [total]：那会给「不存在的第 1 个选项」分配全部次数，
        // 后续按 index 取用时自然全部落空但权重看起来合法，掩盖了题目解析失败。
        const count = Math.max(0, Math.floor(Number(optionCount) || 0));
        if (count === 0) {
            return [];
        }
        const target = Math.max(0, Math.round(Number(total) || 0));
        const base = Math.floor(target / count);
        const remainder = target % count;
        return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
    }

    function buildRandomWeightValues(optionCount, question) {
        if (isCountMode() && question?.type !== 'proportion') {
            const targetQuestion = question || { relations: [] };
            let total = getExpectedCountTotalForQuestion(targetQuestion);
            // 多选题每份可选多项，总次数需要乘以最少选择数，否则校验必不通过
            if (targetQuestion.type === 'checkbox') {
                const minSel = Math.max(1, Number(targetQuestion.minSelections) || 1);
                total *= minSel;
                if (minSel > 1 && targetQuestion.optionLabels) {
                    const regular = targetQuestion.optionLabels.map(label => !isExclusiveOptionLabel(label));
                    const values = distributeCountsEvenly(regular.filter(Boolean).length, total);
                    let index = 0;
                    return regular.map(allowed => allowed ? values[index++] : 0);
                }
            }
            return distributeCountsEvenly(optionCount, total);
        }
        // 占比题的合计由题目上的 total 决定，不是固定 100。
        if (question && question.type === 'proportion') {
            const total = Math.max(1, Number(question.proportionTotal) || 100);
            return distributeRatiosToTotal(optionCount, total);
        }
        return distributeRatiosToTotal(optionCount, 100);
    }

    // 最大余数法只依赖行数，避免差额过大时逐单位修正阻塞主线程。
    function allocateShares(weights, total) {
        if (!Number.isSafeInteger(total) || total < 0 || !weights.length) return [];
        const numeric = weights.map(Number);
        if (numeric.some(value => !Number.isFinite(value) || value < 0)) return [];
        const largest = numeric.reduce((max, value) => Math.max(max, value), 0);
        const scaled = numeric.map(value => largest ? value / largest : 1);
        const sum = scaled.reduce((acc, value) => acc + value, 0);
        const shares = scaled.map(value => value / sum * total);
        const values = shares.map(Math.floor);
        const remainder = total - values.reduce((acc, value) => acc + value, 0);
        if (remainder < 0 || remainder > values.length) return [];
        const order = shares.map((share, index) => ({ index, fraction: share - values[index] }))
            .sort((a, b) => b.fraction - a.fraction);
        for (let i = 0; i < remainder; i++) values[order[i].index] += 1;
        return values;
    }

    function distributeRatiosToTotal(optionCount, total) {
        const count = Math.max(1, optionCount || 1);
        const target = Math.max(0, Math.round(Number(total) || 0));
        const raw = Array.from({ length: count }, () => Math.random() + 0.05);
        return allocateShares(raw, target);
    }

    function findConfigQuestionByTopicId(topicId) {
        return State.config.questions.find((item) => String(item.id) === String(topicId)) || null;
    }

    // 按题号 + 页面实际题型取配置。
    // 旧配置里可能残留同题号的过时题型（脚本升级后题型识别变化），
    // 只按题号 find 会取到那一条，导致填错分支。
    function findConfigQuestionForNode(questionId, node) {
        const expectedType = node ? detectType(node) : '';
        return State.config.questions.find((item) => {
            if (String(item.id) !== String(questionId)) {
                return false;
            }
            return !expectedType || item.type === expectedType;
        }) || null;
    }

    function getRelationOptionCount(relation) {
        const optionIndex = Number(relation.optionIndex) - 1;
        if (!Number.isFinite(optionIndex) || optionIndex < 0) {
            return null;
        }
        const parentCard = document.querySelector(
            `#${PANEL_ID} .wjx-card[data-qid="${String(relation.topicId).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`
        );
        if (parentCard) {
            const inputs = parentCard.querySelectorAll('[data-role="weight-input"]');
            if (optionIndex < inputs.length) {
                return Math.max(0, Math.round(Number(inputs[optionIndex].value) || 0));
            }
        }
        const parent = findConfigQuestionByTopicId(relation.topicId);
        if (!parent || !Array.isArray(parent.weights)) {
            return null;
        }
        if (optionIndex >= parent.weights.length) {
            return null;
        }
        return Math.max(0, Math.round(Number(parent.weights[optionIndex]) || 0));
    }

    function getExpectedCountTotalForQuestion(question) {
        const total = getCurrentTargetCount();
        if (!Array.isArray(question.relations) || !question.relations.length) {
            return total;
        }
        // 多个父题的边际次数无法决定实际重叠量，按独立事件估算交集或并集。
        const groups = new Map();
        question.relations.forEach((relation) => {
            const count = getRelationOptionCount(relation);
            if (count !== null) {
                const key = relation.andGroup ?? String(relation.topicId);
                groups.set(key, (groups.get(key) || 0) + Math.max(0, count));
            }
        });
        if (!groups.size) {
            return total;
        }
        const groupCounts = Array.from(groups.values()).map((count) => Math.min(total, count));
        if (groupCounts.length === 1) {
            return Math.min(total, groupCounts[0]);
        }
        if (question.relations.some(relation => relation.andGroup != null)) {
            return Math.round(groupCounts.reduce((product, count) => product * (count / total), total));
        }
        const notVisible = groupCounts.reduce((product, count) => {
            return product * (1 - Math.min(1, count / Math.max(1, total)));
        }, 1);
        return Math.min(total, Math.round(total * (1 - notVisible)));
    }

    function formatCountSumOnlyHint(question) {
        if (question.type === 'checkbox') {
            return '';
        }
        const expected = getExpectedCountTotalForQuestion(question);
        if (question.type === 'matrix') {
            return `每行次数合计应为 ${expected}`;
        }
        return `次数合计应为 ${expected}`;
    }

    function findQuestionByCard(card) {
        if (!card) {
            return null;
        }
        return State.config.questions.find((item) => {
            return String(item.id) === String(card.dataset.qid) && item.type === card.dataset.type;
        }) || null;
    }

    function getQuestionWeightInputCount(card, question) {
        const inputCount = card ? card.querySelectorAll('[data-role="weight-input"]').length : 0;
        const labelCount = question && Array.isArray(question.optionLabels) ? question.optionLabels.length : 0;
        const weightCount = question && Array.isArray(question.weights) ? question.weights.length : 0;
        return Math.max(inputCount, labelCount, weightCount, 1);
    }

    function syncQuestionWeightsFromCard(card) {
        const question = findQuestionByCard(card);
        if (!question) {
            return;
        }
        question.weights = Array.from(card.querySelectorAll('[data-role="weight-input"]')).map((input) => {
            const value = Number(input.value);
            return Number.isFinite(value) && value >= 0 ? Math.round(value) : 0;
        });
    }

    // 建议单次不超过 100 份：问卷星与阿里云验证码会按设备/IP 做提交频率风控，
    // 一次跑太多份很容易在中途被拦（表现为「连续多次未通过人机验证」）。
    // 这里只做提示，不限制输入上限，用户仍可自行承担风险填更大数字。
    const TARGET_COUNT_ADVICE = 100;

    function updateTargetCountHint() {
        const hint = document.getElementById('wjx-count-hint');
        if (!hint) {
            return;
        }
        const input = document.getElementById('wjx-target-count');
        const count = Math.max(1, Number(input && input.value) || 1);
        if (count > TARGET_COUNT_ADVICE) {
            hint.classList.add('is-warning');
            hint.textContent = `建议单次不超过 ${TARGET_COUNT_ADVICE} 份：本问卷一次跑 ${count} 份，容易被问卷星按设备/IP 判定风控而卡在人机验证。建议分批执行（例如每次 50～100 份），中间换网络或间隔一段时间。`;
            return;
        }
        hint.classList.remove('is-warning');
        hint.textContent = `建议单次不超过 ${TARGET_COUNT_ADVICE} 份；需要更多份数时建议分批执行。`;
    }

    function updateCountModeHints() {
        if (!isCountMode()) {
            return;
        }
        // 不要在这里从 DOM 读份数：本函数在 refreshQuestions 里先于「把存档份数写回输入框」执行，
        // 面板刚渲染时输入框还是模板默认的 value="1"，一旦回写就会把存档里的份数打回 1。
        // 份数以 State.config.targetCount 为权威值，DOM 变更只由输入框自身的 input 事件写入。
        document.querySelectorAll(`#${PANEL_ID} [data-role="count-expected-hint"]`).forEach((element) => {
            const question = findQuestionByCard(element.closest('.wjx-card'));
            if (!question) {
                return;
            }
            const text = formatCountSumOnlyHint(question);
            element.textContent = text;
            element.classList.toggle('wjx-hidden', !text);
        });
        document.querySelectorAll(`#${PANEL_ID} .wjx-card`).forEach((card) => {
            const meta = card.querySelector('.wjx-card-meta');
            const question = findQuestionByCard(card);
            if (!meta || !question) {
                return;
            }
            meta.textContent = buildQuestionMeta(question);
        });
    }

    function formatCountModeExpectedHint(question) {
        const expected = getExpectedCountTotalForQuestion(question);
        const total = getCurrentTargetCount();
        if (question.type === 'matrix') {
            return `${question.rowCount || 0} 行 ${question.optionLabels.length} 列，每行次数合计应为 ${expected}`;
        }
        if (question.type === 'checkbox') {
            if (Array.isArray(question.relations) && question.relations.length) {
                return `${question.optionLabels.length} 个选项，数量为各选项在关联可见的 ${expected} 份答卷中的选中次数`;
            }
            return `${question.optionLabels.length} 个选项，数量为各选项在 ${total} 份答卷中的选中次数`;
        }
        if (Array.isArray(question.relations) && question.relations.length && expected !== total) {
            return `${question.optionLabels.length} 个选项，次数合计应为 ${expected}（关联 ${formatRelationText(question.relations)}）`;
        }
        return `${question.optionLabels.length} 个选项，次数合计应为 ${expected}`;
    }

    function validateCountModeBeforeStart() {
        if (!isCountMode()) {
            return true;
        }
        const total = getCurrentTargetCount();
        const issues = [];
        State.config.questions.forEach((question) => {
            if (question.enabled === false || !supportsCountDistribution(question.type)) {
                return;
            }
            const weights = Array.isArray(question.weights) ? question.weights : [];
            const sum = weights.reduce((acc, value) => acc + Math.max(0, Math.round(Number(value) || 0)), 0);
            const hasRelations = Array.isArray(question.relations) && question.relations.length;
            if (question.type === 'checkbox') {
                const expected = getExpectedCountTotalForQuestion(question);
                const normalizedWeights = weights.map((value) => Math.max(0, Math.round(Number(value) || 0)));
                const maxSelections = Math.max(
                    Number(question.minSelections) || 0,
                    Math.min(normalizedWeights.length, Number(question.maxSelections) || normalizedWeights.length)
                );
                const minSelections = Math.min(normalizedWeights.length, Number(question.minSelections) || 0);
                const exclusiveCount = normalizedWeights.reduce((count, weight, index) =>
                    count + (isExclusiveOptionLabel(question.optionLabels[index]) ? weight : 0), 0);
                const regularAnswers = expected - exclusiveCount;
                if (exclusiveCount > 0 && (minSelections > 1 || regularAnswers < 0 ||
                    sum - exclusiveCount > regularAnswers * maxSelections ||
                    normalizedWeights.some((value, index) => !isExclusiveOptionLabel(question.optionLabels[index]) && value > regularAnswers))) {
                    issues.push('Q' + question.order + ' 排他选项与最少选择数或其他选项次数冲突');
                    return;
                }
                const minTotal = expected * minSelections;
                const maxTotal = expected * maxSelections;
                const overMax = normalizedWeights.some((value) => value > expected);
                // 全零权重：运行时配额全零会导致 pickCheckboxIndicesForQuestion 返回空数组，
                // fillQuestion 返回 false，触发「存在未填写的关联题目」错误或重试。
                // 在此显式拦截，避免「校验通过却跑不动」。
                const allZero = expected > 0 && sum === 0;
                if (allZero || overMax || sum < minTotal || sum > maxTotal) {
                    issues.push(`Q${question.order} 多选次数应在 ${minTotal}～${maxTotal} 之间，且单项不超过 ${expected}，当前为 ${sum}`);
                }
                return;
            }
            const expected = getExpectedCountTotalForQuestion(question);
            if (sum !== expected) {
                const relationTip = hasRelations
                    ? `（关联父题选项次数为 ${expected}）`
                    : `（设计份数为 ${total}）`;
                issues.push(`Q${question.order} 选项次数合计为 ${sum}，应为 ${expected}${relationTip}`);
            }
        });
        if (!issues.length) {
            return true;
        }
        showToast(issues[0] + (issues.length > 1 ? ' 等' : ''));
        return false;
    }

    function loadQuotaState() {
        try {
            const raw = taskStore.read(QUOTA_STATE_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (error) {
            return null;
        }
    }

    function saveQuotaState(state) {
        try {
            taskStore.write(QUOTA_STATE_KEY, JSON.stringify(state), state.surveyKey);
        } catch (error) {
            logWarning('保存配额状态失败', error);
        }
    }

    function clearQuotaState() {
        taskStore.remove(QUOTA_STATE_KEY);
    }

    function buildQuotaEntry(question) {
        const weights = (question.weights || []).map((value) => Math.max(0, Math.round(Number(value) || 0)));
        if (question.type === 'matrix') {
            const rowCount = Math.max(1, Number(question.rowCount) || 1);
            return {
                type: 'matrix',
                rows: Array.from({ length: rowCount }, () => weights.slice())
            };
        }
        return {
            type: 'flat',
            values: weights.slice()
        };
    }

    function initQuotaState() {
        const quotas = {};
        State.config.questions.forEach((question) => {
            if (!supportsCountDistribution(question.type)) {
                return;
            }
            quotas[String(question.id)] = buildQuotaEntry(question);
        });
        saveQuotaState({
            surveyKey: State.surveyKey,
            quotas
        });
    }

    function ensureQuotaState() {
        if (!isCountMode()) {
            clearQuotaState();
            return;
        }
        const existing = loadQuotaState();
        if (!existing || existing.surveyKey !== State.surveyKey || !existing.quotas) {
            initQuotaState();
            return;
        }
        let changed = false;
        State.config.questions.forEach((question) => {
            const key = String(question.id);
            if (!supportsCountDistribution(question.type)) return;
            const entry = existing.quotas[key];
            const size = question.weights?.length || 0;
            const matches = question.type === 'matrix'
                ? entry?.type === 'matrix' && entry.rows?.length === Math.max(1, question.rowCount) &&
                    entry.rows.every(row => row.length === size)
                : entry?.type === 'flat' && entry.values?.length === size;
            if (matches) return;
            if (entry && isAutomationActive()) {
                throw new Error('题目结构已变更，原配额无法继续使用，请停止任务并核对配置。');
            }
            existing.quotas[key] = buildQuotaEntry(question);
            changed = true;
        });
        if (changed) {
            saveQuotaState(existing);
        }
    }

    function getQuotaEntry(questionId) {
        const state = loadQuotaState();
        if (!state || state.surveyKey !== State.surveyKey || !state.quotas) {
            return null;
        }
        return state.quotas[String(questionId)] || null;
    }

    function getFlatQuotas(questionId) {
        const entry = getQuotaEntry(questionId);
        if (!entry || entry.type !== 'flat' || !Array.isArray(entry.values)) {
            return null;
        }
        return entry.values;
    }

    function getMatrixRowQuotas(questionId, rowIndex) {
        const entry = getQuotaEntry(questionId);
        if (!entry || entry.type !== 'matrix' || !Array.isArray(entry.rows)) {
            return null;
        }
        return entry.rows[rowIndex] || null;
    }

    function pickQuotaIndexFromValues(quotas) {
        const available = quotas
            .map((quota, index) => ({ index, quota: Math.max(0, Number(quota) || 0) }))
            .filter((item) => item.quota > 0);
        if (!available.length) {
            // 配额耗尽不应静默均匀随机，否则次数模式彻底失效。
            // 返回 -1 让调用方判定为填写失败 -> 触发重试或跳过，而不是偷偷生成超配额数据。
            return -1;
        }
        const total = available.reduce((sum, item) => sum + item.quota, 0);
        let random = Math.random() * total;
        for (const item of available) {
            random -= item.quota;
            if (random <= 0) {
                return item.index;
            }
        }
        return available[available.length - 1].index;
    }

    function consumeFlatQuota(questionId, optionIndex) {
        const state = loadQuotaState();
        const entry = state && state.surveyKey === State.surveyKey && state.quotas
            ? state.quotas[String(questionId)]
            : null;
        if (!entry || entry.type !== 'flat' || !Array.isArray(entry.values)) {
            return;
        }
        if (entry.values[optionIndex] > 0) {
            entry.values[optionIndex] -= 1;
            saveQuotaState(state);
        }
    }

    function consumeMatrixQuota(questionId, rowIndex, optionIndex) {
        const state = loadQuotaState();
        const entry = state && state.surveyKey === State.surveyKey && state.quotas
            ? state.quotas[String(questionId)]
            : null;
        if (!entry || entry.type !== 'matrix' || !entry.rows[rowIndex]) {
            return;
        }
        if (entry.rows[rowIndex][optionIndex] > 0) {
            entry.rows[rowIndex][optionIndex] -= 1;
            saveQuotaState(state);
        }
    }

    function pickOptionIndexForQuestion(question) {
        if (!isCountMode() || !supportsCountDistribution(question.type)) {
            return pickWeightedIndex(Array.isArray(question.weights) ? question.weights : []);
        }
        const quotas = getFlatQuotas(question.id);
        if (!quotas) {
            return pickWeightedIndex(Array.isArray(question.weights) ? question.weights : []);
        }
        return pickQuotaIndexFromValues(quotas);
    }

    function pickCheckboxIndicesForQuestion(question) {
        const weights = Array.isArray(question.weights) ? question.weights : [];
        const labels = Array.isArray(question.optionLabels) ? question.optionLabels : [];
        if (!isCountMode()) {
            return pickMultipleIndices(weights, question.minSelections, question.maxSelections, labels);
        }
        const quotas = getFlatQuotas(question.id);
        if (!quotas) {
            return pickMultipleIndices(weights, question.minSelections, question.maxSelections, labels);
        }

        const totalOptions = quotas.length;
        let available = quotas
            .map((quota, index) => ({ index, quota: Math.max(0, Number(quota) || 0) }))
            .filter((item) => item.quota > 0);
        if (!available.length) {
            // 配额耗尽：返回空数组让上层 clickOption 全部落空 -> selectedIndices.length === 0
            // -> fillQuestion 返回 false -> 触发重试或跳过。不应退回均匀随机破坏次数约束。
            return [];
        }

        const minCount = Math.max(0, Math.min(Number(question.minSelections) || 0, totalOptions));
        const defaultMax = Math.min(totalOptions, Math.max(minCount || 1, totalOptions));
        const maxCount = Math.max(minCount, Math.min(Number(question.maxSelections) || defaultMax, totalOptions));
        let remainingAnswers = Math.max(1, Number(loadAutomationSession()?.remaining) || getCurrentTargetCount());
        const exclusive = available.filter(item => isExclusiveOptionLabel(labels[item.index]));
        if (exclusive.length) {
            if (minCount > 1) return [];
            const reserved = exclusive.reduce((sum, item) => sum + item.quota, 0);
            if (reserved >= remainingAnswers || available.length === exclusive.length ||
                Math.random() < reserved / remainingAnswers) {
                return [exclusive[pickQuotaIndexFromValues(exclusive.map(item => item.quota))].index];
            }
            remainingAnswers -= reserved;
            available = available.filter(item => !isExclusiveOptionLabel(labels[item.index]));
        }
        const remainingQuotaTotal = available.reduce((sum, item) => sum + item.quota, 0);
        const lowerBound = Math.max(minCount, remainingQuotaTotal - (remainingAnswers - 1) * maxCount);
        const upperBound = Math.min(maxCount, remainingQuotaTotal - (remainingAnswers - 1) * minCount);
        const mandatory = available.filter((item) => item.quota >= remainingAnswers).map((item) => item.index);
        const lower = Math.max(mandatory.length, Math.min(available.length, lowerBound));
        const upper = Math.max(lower, Math.min(available.length, upperBound));
        const count = Math.min(available.length, randomInt(lower, upper));

        const pool = available.filter((item) => !mandatory.includes(item.index));
        const results = [];
        mandatory.slice(0, count).forEach((index) => results.push(index));
        while (results.length < count && pool.length > 0) {
            const total = pool.reduce((sum, item) => sum + item.quota, 0);
            let random = Math.random() * total;
            let pickIndex = 0;
            for (let i = 0; i < pool.length; i++) {
                random -= pool[i].quota;
                if (random <= 0) {
                    pickIndex = i;
                    break;
                }
            }
            const pick = pool[pickIndex];
            results.push(pick.index);
            pool.splice(pool.indexOf(pick), 1);
        }
        return resolveExclusiveIndices(results, labels);
    }

    function pickMatrixRowIndex(question, rowIndex) {
        if (!isCountMode()) {
            return pickWeightedIndex(question.weights);
        }
        const quotas = getMatrixRowQuotas(question.id, rowIndex);
        if (!quotas) {
            return pickWeightedIndex(question.weights);
        }
        return pickQuotaIndexFromValues(quotas);
    }

    function renderStats() {
        document.getElementById('wjx-stat-total').textContent = String(State.config.questions.length);
        document.getElementById('wjx-stat-types').textContent = String(new Set(State.config.questions.map((item) => item.type)).size);
    }

    // 取当前筛选条件下命中的题目下标（按 State.config.questions 的顺序）。
    // 分页必须建立在「筛选后的集合」之上，否则翻到第 2 页再搜索会出现
    // 「显示第 2 页但只剩 1 条」这类页码与内容对不上的情况。
    function getQuestionMatchState() {
        const search = cleanText(document.getElementById('wjx-question-search') && document.getElementById('wjx-question-search').value).toLowerCase();
        const type = String(document.getElementById('wjx-question-type-filter') && document.getElementById('wjx-question-type-filter').value || 'all');
        return State.config.questions.map((question, index) => ({
            index,
            matches: matchesQuestionFilter(question, type, search)
        }));
    }

    function matchesQuestionFilter(question, type, search) {
        let matchesType;
        if (type === 'all') {
            matchesType = true;
        } else if (type.startsWith('text-')) {
            // 填空题细分筛选项：text-phone / text-number / text-idcard / text-email
            matchesType = question.type === 'text' && (question.textRequirement || 'text') === type.slice('text-'.length);
        } else {
            matchesType = question.type === type;
        }
        if (!matchesType) {
            return false;
        }
        if (!search) {
            return true;
        }
        // 搜索范围与旧行为保持一致：标题、编号、题型标签、卡片元信息都可命中。
        const haystack = cleanText([
            question.title || '',
            `Q${question.order}.`,
            String(question.order),
            getQuestionTypeLabel(question),
            buildQuestionMeta(question)
        ].join(' ')).toLowerCase();
        return haystack.includes(search);
    }

    // 分页窗口计算：把「命中集合」按 pageSize 切片，并夹紧当前页，
    // 保证删除/重扫导致总数变化后页码不会停在越界位置。
    function getPagerView() {
        const matches = getQuestionMatchState();
        const matched = matches.filter((item) => item.matches);
        const pageSize = PAGER_PAGE_SIZES.includes(State.pager.pageSize)
            ? State.pager.pageSize
            : PAGER_DEFAULT_PAGE_SIZE;
        const totalPages = Math.max(1, Math.ceil(matched.length / pageSize));
        const page = Math.min(Math.max(1, Number(State.pager.page) || 1), totalPages);
        State.pager.page = page;
        State.pager.pageSize = pageSize;
        const start = (page - 1) * pageSize;
        return {
            matchedCount: matched.length,
            totalCount: State.config.questions.length,
            page,
            pageSize,
            totalPages,
            // 本页要渲染的题目下标
            visibleIndexes: matched.slice(start, start + pageSize).map((item) => item.index),
            start: matched.length ? start + 1 : 0,
            end: Math.min(start + pageSize, matched.length)
        };
    }

    function renderQuestionList() {
        const container = document.getElementById('wjx-question-list');
        if (!container) {
            return;
        }

        if (!State.config.questions.length) {
            container.innerHTML = `
                <div class="wjx-empty">未识别到题目</div>
            `;
            updatePagerUI({ matchedCount: 0, totalCount: 0, page: 1, pageSize: State.pager.pageSize, totalPages: 1, start: 0, end: 0 });
            return;
        }

        const view = getPagerView();

        if (!view.matchedCount) {
            container.innerHTML = `
                <div class="wjx-empty">没有符合当前筛选条件的题目<br />请调整搜索关键词或题型筛选</div>
            `;
            updatePagerUI(view);
            return;
        }

        // 只渲染当前页：题目多时不再一次性生成上百张卡片。
        // 未渲染页的配置不会丢——collectCurrentQuestionsFromDom 以模型为准（见该函数）。
        container.innerHTML = view.visibleIndexes
            .map((index) => renderQuestionCard(State.config.questions[index]))
            .join('');
        // 渲染后把滚动位置复位到顶部，否则从第 5 页翻到第 6 页会停在中间。
        container.scrollTop = 0;
        updatePagerUI(view);
    }

    function updatePagerUI(view) {
        const pager = document.getElementById('wjx-question-pager');
        const info = document.getElementById('wjx-pager-info');
        const pageInput = document.getElementById('wjx-pager-page');
        const totalPagesEl = document.getElementById('wjx-pager-total-pages');
        const sizeSelect = document.getElementById('wjx-pager-size');
        const prevBtn = document.getElementById('wjx-pager-prev');
        const nextBtn = document.getElementById('wjx-pager-next');
        const summary = document.getElementById('wjx-match-summary');
        const filtersActive = isQuestionFilterActive();

        if (summary) {
            summary.textContent = view.matchedCount === view.totalCount
                ? `${view.totalCount} 道`
                : `已匹配 ${view.matchedCount} / ${view.totalCount} 道`;
        }

        if (!pager) {
            return;
        }
        // 只有真正需要分页（或筛选生效）时才显示控件，避免无谓占用面板高度。
        pager.hidden = view.totalCount <= view.pageSize && !filtersActive;

        if (info) {
            info.textContent = view.matchedCount
                ? `第 ${view.start}-${view.end} 题 / 共 ${view.matchedCount} 题`
                : '无匹配题目';
        }
        if (pageInput) {
            pageInput.value = String(view.page);
            pageInput.max = String(view.totalPages);
            // 只有一页时页码输入没有意义，置为只读外观但仍保留焦点能力
            pageInput.disabled = view.totalPages <= 1;
        }
        if (totalPagesEl) {
            totalPagesEl.textContent = String(view.totalPages);
        }
        if (sizeSelect && String(sizeSelect.value) !== String(view.pageSize)) {
            sizeSelect.value = String(view.pageSize);
        }
        if (prevBtn) {
            prevBtn.disabled = view.page <= 1;
        }
        if (nextBtn) {
            nextBtn.disabled = view.page >= view.totalPages;
        }
    }

    function isQuestionFilterActive() {
        const search = cleanText(document.getElementById('wjx-question-search') && document.getElementById('wjx-question-search').value);
        const type = String(document.getElementById('wjx-question-type-filter') && document.getElementById('wjx-question-type-filter').value || 'all');
        return !!search || type !== 'all';
    }

    function setQuestionPage(page) {
        const view = getPagerView();
        const next = Math.min(Math.max(1, Math.round(Number(page) || 1)), view.totalPages);
        if (next === view.page) {
            // 页码没变也要把输入框纠正回合法值（用户可能输入了 999 或空值）
            const pageInput = document.getElementById('wjx-pager-page');
            if (pageInput) {
                pageInput.value = String(view.page);
            }
            return;
        }
        State.pager.page = next;
        renderQuestionList();
    }

    function setQuestionPageSize(size) {
        const next = Number(size);
        if (!PAGER_PAGE_SIZES.includes(next) || next === State.pager.pageSize) {
            return;
        }
        // 换每页条数时尽量保持当前浏览位置：按「当前页第一条题目」换算成新页码，
        // 否则用户从 10/页 切到 50/页 会被直接弹回第 1 页。
        const view = getPagerView();
        const anchorIndex = view.visibleIndexes.length ? view.visibleIndexes[0] : 0;
        State.pager.pageSize = next;
        State.pager.page = Math.floor(anchorIndex / next) + 1;
        renderQuestionList();
    }

    function applyQuestionFilters() {
        // 筛选条件一变，命中集合就变了，页码必须回到第 1 页，
        // 否则会出现「第 3 页 / 共 1 页」这种越界状态。
        State.pager.page = 1;
        renderQuestionList();
    }

    function renderQuestionCard(question) {
        const title = escapeHtml(question.title || `题目 ${question.order}`);
        const typeLabel = getQuestionTypeLabel(question);
        const meta = escapeHtml(buildQuestionMeta(question));
        const enabled = question.enabled !== false;
        const weights = Array.isArray(question.weights) ? question.weights : [];
        const weightTotal = weights.reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0);
        const editor = question.type === 'text'
            ? `
                <div class="wjx-field">
                    <label>候选内容</label>
                    <textarea class="wjx-textarea" data-role="content-editor" placeholder="每行一个候选内容">${escapeHtml(Array.isArray(question.content) ? question.content.join('\n') : '')}</textarea>
                    ${question.pickerBased
                        ? '<div class="wjx-field-hint is-warn">本题是弹层选择类（如多级下拉），脚本无法自动选择，需要手动点开弹层选择。自动提交前请确认已选择。</div>'
                        : ''}
                    ${formatRequirementHint(question.textRequirement) ? `<div class="wjx-field-hint${question.textRequirement === 'text' ? '' : ' is-warn'}">${escapeHtml(formatRequirementHint(question.textRequirement))}</div>` : ''}
                </div>
            `
            : question.type === 'slide'
                ? `
                    <div class="wjx-grid">
                        <div class="wjx-grid-item">
                            <span>最小分值</span>
                            <input type="number" min="0" max="100" step="1" value="${escapeHtml(String(clampScore(question.minScore, 1)))}" data-role="slide-min" />
                        </div>
                        <div class="wjx-grid-item">
                            <span>最大分值</span>
                            <input type="number" min="0" max="100" step="1" value="${escapeHtml(String(clampScore(question.maxScore, 100)))}" data-role="slide-max" />
                        </div>
                    </div>
                `
            : question.type === 'unknown'
                ? ''
            : question.type === 'gapfill'
                ? `
                    <div class="wjx-field">
                        <label>各组填空内容</label>
                        ${Array.isArray(question.gapLabels) && question.gapLabels.length
                            ? question.gapLabels.map((label, index) => `
                                <div class="wjx-option-fill-row">
                                    <span title="${escapeHtml(label)}">${escapeHtml(label || `第${index + 1}项`)}</span>
                                    <input type="text" class="wjx-input" value="${escapeHtml(String((question.gapValues || [])[index] || ''))}" data-role="gap-value" data-index="${index}" placeholder="填入该格内容" />
                                </div>
                            `).join('')
                            : '<div class="wjx-field-hint is-warn">未识别到填空格，请点「重新扫描」。</div>'}
                    </div>
                `
            : question.type === 'location' || question.type === 'sorting'
                ? `
                    <div class="wjx-empty" style="padding:16px 8px;">已适配自动随机选取并排序，不使用比例/次数配置。</div>
                `
                : `
                    <div class="wjx-grid">
                        ${question.optionLabels.map((label, index) => `
                            <div class="wjx-grid-item">
                                <span title="${escapeHtml(label)}">${escapeHtml(label)}（${getWeightInputSuffix(question.type)}）</span>
                                <input type="number" min="0" step="1" value="${escapeHtml(String(weights[index] || 0))}" data-role="weight-input" data-index="${index}" />
                                <div class="wjx-weight-bar-wrap" aria-hidden="true"><div class="wjx-weight-bar" style="width:${weightTotal > 0 ? Math.round((Math.max(0, Number(weights[index]) || 0) / weightTotal) * 100) : 0}%"></div></div>
                            </div>
                        `).join('')}
                    </div>
                `;
        // 复合题：列出所有带内嵌填空的选项，让用户指定选中该项后填什么内容。
        const optionFillRows = Array.isArray(question.optionFills)
            ? question.optionFills.map((fill, index) => ({ fill, index })).filter((item) => item.fill && item.fill.enabled !== false)
            : [];
        const optionFillEditor = optionFillRows.length
            ? `
                <div class="wjx-field">
                    <label>选项内嵌填空内容</label>
                    <div class="wjx-field-hint">以下选项选中后需要填写内容，留空则不填（可能被判为未作答）。</div>
                    ${optionFillRows.map(({ fill, index }) => `
                        <div class="wjx-option-fill-row">
                            <span title="${escapeHtml(question.optionLabels[index] || `选项${index + 1}`)}">${escapeHtml(question.optionLabels[index] || `选项${index + 1}`)}</span>
                            <input type="text" class="wjx-input" value="${escapeHtml(fill.value || '')}" data-role="option-fill" data-index="${index}" placeholder="填入该选项的补充内容" />
                        </div>
                    `).join('')}
                </div>
            `
            : '';
        const presetTool = question.type === 'text'
            ? '<button type="button" class="wjx-chip" data-preset="text-default">填入默认词库</button>'
            : question.type === 'slide'
                ? '<button type="button" class="wjx-chip" data-preset="slide-default">随机分值区间</button>'
            : question.type === 'gapfill'
                ? '<button type="button" class="wjx-chip" data-preset="gap-random">随机各组内容</button>'
            : question.type === 'unknown' || question.type === 'location' || question.type === 'sorting'
                    ? ''
                    : `<button type="button" class="wjx-chip" data-preset="random">${question.type === 'proportion' ? '随机比例' : getRandomPresetLabel()}</button>`;
        const tools = `
            <div class="wjx-tools">
                ${presetTool}
                ${question.type === 'rating' ? '<button type="button" class="wjx-chip" data-preset="rating-positive">偏向高分</button>' : ''}
                <button type="button" class="wjx-chip" data-action="reset">恢复本题</button>
                <button type="button" class="wjx-chip" data-action="copy">复制到同类题</button>
                <button type="button" class="wjx-chip" data-action="toggle">${enabled ? '暂不自动填写' : '恢复自动填写'}</button>
            </div>
        `;
        const countHint = isCountMode() && supportsCountDistribution(question.type) && question.type !== 'checkbox'
            ? `<div class="wjx-count-hint${formatCountSumOnlyHint(question) ? '' : ' wjx-hidden'}" data-role="count-expected-hint">${escapeHtml(formatCountSumOnlyHint(question))}</div>`
            : '';
        const summaryTotal = question.type === 'proportion'
            ? Math.max(1, Number(question.proportionTotal) || 100)
            : Math.round(weightTotal);
        const summarySuffix = question.type === 'proportion' ? '' : (isCountMode() ? ' 次' : '');
        const summary = question.type !== 'text' && question.type !== 'slide' && question.type !== 'unknown' && question.type !== 'location' && question.type !== 'sorting' && question.type !== 'gapfill'
            ? `<div class="wjx-weight-summary" data-role="weight-summary">合计 ${summaryTotal}${summarySuffix}</div>`
            : '';

        return `
            <article class="wjx-card${enabled ? '' : ' is-disabled'}" data-qid="${escapeHtml(String(question.id))}" data-type="${escapeHtml(question.type)}" data-requirement="${escapeHtml(question.type === 'text' ? (question.textRequirement || 'text') : '')}">
                <div class="wjx-card-head">
                    <div class="wjx-card-title">Q${question.order}. ${title}</div>
                    <div class="wjx-card-type">${typeLabel}</div>
                </div>
                <div class="wjx-card-meta">${meta}</div>
                ${editor}
                ${optionFillEditor}
                ${summary}
                ${countHint}
                ${tools}
            </article>
        `;
    }

    function updateWeightVisuals(card) {
        if (!card) {
            return;
        }
        const values = Array.from(card.querySelectorAll('[data-role="weight-input"]')).map((input) => Math.max(0, Number(input.value) || 0));
        const total = values.reduce((sum, value) => sum + value, 0);
        card.querySelectorAll('.wjx-weight-bar').forEach((bar, index) => {
            bar.style.width = `${total > 0 ? Math.round((values[index] / total) * 100) : 0}%`;
        });
        const summary = card.querySelector('[data-role="weight-summary"]');
        if (summary) {
            summary.textContent = `合计 ${Math.round(total)}${isCountMode() ? ' 次' : ''}`;
        }
    }

    function handleQuestionAction(card, action) {
        if (!findQuestionByCard(card)) {
            return;
        }
        syncStateFromDom();
        const question = findQuestionByCard(card);
        if (!question) {
            return;
        }
        if (action === 'toggle') {
            question.enabled = question.enabled === false;
            renderQuestionList();
            scheduleConfigSave();
            return;
        }
        if (action === 'reset') {
            const fresh = scanQuestions().find((item) => String(item.id) === String(question.id) && item.type === question.type);
            if (fresh) {
                fresh.enabled = question.enabled !== false;
                const index = State.config.questions.findIndex((item) => String(item.id) === String(question.id) && item.type === question.type);
                State.config.questions[index] = fresh;
                renderQuestionList();
                scheduleConfigSave();
            }
            return;
        }
        if (action === 'copy') {
            State.config.questions.forEach((target) => {
                if (target === question || target.type !== question.type) {
                    return;
                }
                if (Array.isArray(question.weights) && Array.isArray(target.weights) && question.weights.length === target.weights.length) {
                    target.weights = question.weights.slice();
                }
                // 选项内嵌填空只在两边结构一致时复制，避免把「mL」的值搬到「两」的选项上。
                if (Array.isArray(question.optionFills) && Array.isArray(target.optionFills) &&
                    question.optionFills.length === target.optionFills.length &&
                    question.optionLabels.length === target.optionLabels.length) {
                    target.optionFills = question.optionFills.map((fill) => Object.assign({}, fill));
                }
                if (question.type === 'text') {
                    target.content = Array.isArray(question.content) ? question.content.slice() : [];
                }
                if (question.type === 'slide') {
                    target.minScore = question.minScore;
                    target.maxScore = question.maxScore;
                }
            });
            renderQuestionList();
            scheduleConfigSave();
            showToast('已复制到选项结构一致的同类题。');
        }
    }

    function resetCurrentSurveyConfig() {
        if (!window.confirm('恢复当前问卷的默认配置？')) {
            return;
        }
        const targetCount = getCurrentTargetCount();
        const mode = State.config.distributionMode;
        const speedProfile = State.config.speedProfile;
        State.config = {
            targetCount,
            distributionMode: mode,
            speedProfile,
            questions: scanQuestions()
        };
        clearUsedTextAnswers();
        renderStats();
        renderQuestionList();
        updateDistributionModeUI();
        saveConfig();
        showToast('已恢复当前问卷默认配置。');
    }

    // 清理问卷星自身的作答残留与设备标识 Cookie。
    // 说明：真正参与风控的 acw_tc、.ASPXANONYMOUS 由服务端/WAF 以 HttpOnly 下发，
    // 页面脚本改不了；这里能清的是脚本可写的那几个（uuuvid、_c_WBKFRo、jac* 等），
    // 换网络后用得上，避免带着旧环境状态直接重试。
    function clearSurveyDeviceState() {
        const clearedCookies = [];
        for (const key of SURVEY_RESIDUE_STORAGE_KEYS) {
            try {
                localStorage.removeItem(key);
            } catch (error) {}
        }
        const host = location.hostname;
        const domains = [host, '.' + host, host.replace(/^[^.]+\./, '.'), ''];
        let cookieNames = [];
        try {
            cookieNames = String(document.cookie || '')
                .split(';')
                .map((part) => part.split('=')[0].trim())
                .filter(Boolean);
        } catch (error) {}
        for (const name of cookieNames) {
            if (!SURVEY_DEVICE_COOKIE_PATTERNS.some((pattern) => pattern.test(name))) {
                continue;
            }
            for (const domain of domains) {
                const domainPart = domain ? `; domain=${domain}` : '';
                try {
                    document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domainPart}`;
                } catch (error) {}
            }
            clearedCookies.push(name);
        }
        return { cookies: Array.from(new Set(clearedCookies)), storages: SURVEY_RESIDUE_STORAGE_KEYS.slice() };
    }

    function clearCurrentSurveyStorage() {
        if (!window.confirm('清除当前问卷配置、进度和配额数据？（同时清理问卷星的作答残留与设备标识 Cookie）')) {
            return;
        }
        clearTimeout(saveConfigTimer);
        saveConfigTimer = null;
        localStorage.removeItem(State.surveyKey);
        clearAutomationStorage();
        clearAutomationStoppedFlag();
        const deviceState = clearSurveyDeviceState();
        refreshQuestions({ silent: true, preserveInputs: false });
        // refreshQuestions 在「没有已有配置」时会自动随机出一套默认值并 saveConfig()，
        // 于是刚清掉的存档立刻又被写回去，用户看到「本地数据已清除」但 localStorage 里还有配置。
        // 清除的语义是「回到未配置状态」，因此在刷新完界面后把存档再删一次。
        try {
            localStorage.removeItem(State.surveyKey);
        } catch (error) {
            logWarning('清除配置存档失败', error);
        }
        setSaveStatus('本地数据已清除', 'saved');
        const cookieText = deviceState.cookies.length
            ? `已清理 Cookie：${deviceState.cookies.join('、')}。`
            : '未发现可清理的设备标识 Cookie。';
        showToast(`当前问卷的本地数据已清除。${cookieText}若仍被人机验证拦截，请更换网络（换出口 IP）后重试。`, { duration: 8000 });
    }

    function buildQuestionMeta(question) {
        const relationText = formatRelationText(question.relations);
        if (relationText) {
            return `关联：${relationText}`;
        }
        if (question.type === 'matrix') {
            if (isCountMode() && supportsCountDistribution(question.type)) {
                return formatCountModeExpectedHint(question);
            }
            return `${question.rowCount || 0} 行 ${question.optionLabels.length} 列`;
        }
        if (question.type === 'text') {
            const requirement = question.textRequirement || 'text';
            const tag = TEXT_REQUIREMENT_TAGS[requirement];
            return tag ? `${tag}（按${TEXT_REQUIREMENT_LABELS[requirement]}格式填充）` : '填空题';
        }
        if (question.type === 'slide') {
            return `分值范围 ${clampScore(question.minScore, 1)} - ${clampScore(question.maxScore, 100)}`;
        }
        if (question.type === 'unknown') {
            return '未知题型';
        }
        if (question.type === 'proportion') {
            const total = Math.max(1, Number(question.proportionTotal) || 100);
            return `${question.optionLabels.length} 个占比项，合计 ${total}`;
        }
        if (question.type === 'location' || question.type === 'sorting') {
            return '自动随机选取并排序，不使用比例/次数配置';
        }
        if (question.type === 'checkbox' && question.minSelections) {
            return `${question.optionLabels.length} 个选项，最少选 ${question.minSelections} 项`;
        }
        if (isCountMode() && supportsCountDistribution(question.type)) {
            return formatCountModeExpectedHint(question);
        }
        return `${question.optionLabels.length} 个选项`;
    }

    function syncStateFromDom() {
        State.config.targetCount = getCurrentTargetCount();
        State.config.questions = collectCurrentQuestionsFromDom();
    }

    function getCurrentTargetCount() {
        const input = document.getElementById('wjx-target-count');
        return Math.max(1, Number(input && input.value) || 1);
    }

    // 把面板上的编辑状态同步回 State.config.questions。
    // 关键前提：题目列表现在分页渲染，DOM 里只有当前页的卡片。
    // 旧实现「以 DOM 卡片为准重建整个数组」在分页后会把它页题目全部丢掉，
    // 进而让 syncStateFromDom → saveConfig 把未渲染页的配置从 localStorage 抹掉。
    // 因此这里改成模型驱动：以 State.config.questions 为骨架，
    // 只对「当前 DOM 里存在卡片」的题目覆盖其用户可编辑字段。
    function collectCurrentQuestionsFromDom() {
        const cardsByKey = new Map();
        document.querySelectorAll(`#${PANEL_ID} .wjx-card`).forEach((card) => {
            cardsByKey.set(`${card.dataset.qid}__${card.dataset.type}`, card);
        });

        return State.config.questions.map((question, index) => {
            const original = question || {};
            const next = {
                id: original.id,
                order: original.order || index + 1,
                title: original.title || '',
                type: original.type,
                optionLabels: Array.isArray(original.optionLabels) ? original.optionLabels.slice() : [],
                relations: Array.isArray(original.relations) ? original.relations.map((relation) => Object.assign({}, relation)) : [],
                rowCount: original.rowCount || 0,
                minSelections: original.minSelections || 0,
                maxSelections: original.maxSelections || 0,
                proportionTotal: Math.max(1, Number(original.proportionTotal) || 100),
                enabled: original.enabled !== false,
                minScore: clampScore(original.minScore, 1),
                maxScore: clampScore(original.maxScore, 100),
                textRequirement: original.textRequirement || 'text',
                pickerBased: original.pickerBased === true,
                gapLabels: Array.isArray(original.gapLabels) ? original.gapLabels.slice() : [],
                gapValues: Array.isArray(original.gapValues) ? original.gapValues.slice() : [],
                inlineHint: String(original.inlineHint || ''),
                optionFills: Array.isArray(original.optionFills)
                    ? original.optionFills.map((fill) => Object.assign({ enabled: false, value: '' }, fill))
                    : []
            };
            if (Array.isArray(original.weights)) {
                next.weights = original.weights.slice();
            }
            if (Array.isArray(original.content)) {
                next.content = original.content.slice();
            }

            const card = cardsByKey.get(`${original.id}__${original.type}`);
            if (!card) {
                // 该题不在当前页：模型里的值就是权威值，原样返回。
                // 这样翻页、搜索、切换每页条数都不会影响未渲染题目的配置。
                return next;
            }

            const type = card.dataset.type;

            // 选项内嵌填空：以面板当前输入框的值为准（用户可能刚改过）。
            const fillInputs = Array.from(card.querySelectorAll('[data-role="option-fill"]'));
            if (fillInputs.length && next.optionFills.length) {
                fillInputs.forEach((input) => {
                    const index = Number(input.dataset.index);
                    if (!Number.isInteger(index) || index < 0 || index >= next.optionFills.length) {
                        return;
                    }
                    next.optionFills[index] = Object.assign({}, next.optionFills[index], {
                        enabled: true,
                        value: String(input.value || '').trim()
                    });
                });
            }

            // 填空组（gapfill）：各格内容同样以面板为准。
            const gapInputs = Array.from(card.querySelectorAll('[data-role="gap-value"]'));
            if (gapInputs.length) {
                next.gapValues = gapInputs
                    .sort((left, right) => Number(left.dataset.index) - Number(right.dataset.index))
                    .map((input) => String(input.value || '').trim());
            }

            if (type === 'text') {
                const area = card.querySelector('[data-role="content-editor"]');
                next.content = area
                    ? area.value.split('\n').map((line) => line.trim()).filter(Boolean)
                    : (Array.isArray(original.content) ? original.content.slice() : DEFAULT_TEXT_LIBRARY.slice());
            } else if (type === 'slide') {
                next.minScore = clampScore(card.querySelector('[data-role="slide-min"]') && card.querySelector('[data-role="slide-min"]').value, original.minScore || 1);
                next.maxScore = clampScore(card.querySelector('[data-role="slide-max"]') && card.querySelector('[data-role="slide-max"]').value, original.maxScore || 100);
                if (next.maxScore < next.minScore) {
                    next.maxScore = next.minScore;
                }
            } else if (type !== 'unknown' && type !== 'gapfill') {
                next.weights = Array.from(card.querySelectorAll('[data-role="weight-input"]')).map((input) => {
                    const value = Number(input.value);
                    return Number.isFinite(value) && value >= 0 ? value : 0;
                });
            }
            return next;
        });
    }

    function applyPreset(card, preset) {
        if (!card) {
            return;
        }

        if (preset === 'text-default') {
            const area = card.querySelector('[data-role="content-editor"]');
            if (area) {
                area.value = DEFAULT_TEXT_LIBRARY.join('\n');
                showToast('已填入默认词库。');
            }
            return;
        }
        if (preset === 'slide-default') {
            const minInput = card.querySelector('[data-role="slide-min"]');
            const maxInput = card.querySelector('[data-role="slide-max"]');
            if (minInput && maxInput) {
                const minScore = randomInt(20, 70);
                const maxScore = randomInt(minScore, Math.min(100, minScore + 30));
                minInput.value = String(minScore);
                maxInput.value = String(maxScore);
                showToast('已生成随机分值区间。');
            }
            return;
        }
        // 填空组：按各格含义重新随机（年/月/日各自合法范围）。
        if (preset === 'gap-random') {
            const gapInputs = Array.from(card.querySelectorAll('[data-role="gap-value"]'));
            const question = findQuestionByCard(card) || {};
            gapInputs.forEach((input) => {
                const index = Number(input.dataset.index);
                const label = Array.isArray(question.gapLabels) ? question.gapLabels[index] : '';
                input.value = suggestGapfillValue(label);
            });
            syncStateFromDom();
            scheduleConfigSave();
            showToast('已随机各组填空内容。');
            return;
        }

        const inputs = Array.from(card.querySelectorAll('[data-role="weight-input"]'));
        if (!inputs.length) {
            return;
        }

        syncStateFromDom();
        const original = findQuestionByCard(card) || { relations: [] };
        if (preset === 'rating-positive' && original.type === 'rating') {
            const activeStart = Math.max(0, inputs.length - 3);
            const values = isCountMode()
                ? distributeCountsEvenly(inputs.length - activeStart, getExpectedCountTotalForQuestion(original))
                : distributeRatiosToTotal(inputs.length - activeStart, 100);
            inputs.forEach((input, index) => {
                input.value = String(index >= activeStart ? values[index - activeStart] || 0 : 0);
            });
            syncQuestionWeightsFromCard(card);
            updateWeightVisuals(card);
            showToast('已设置为偏向高分，仅保留高星级权重。');
            return;
        }
        // 占比题在需要时用生成器的随机比例，但合计必须等于题目上的 total。
        if (original.type === 'proportion') {
            const total = Math.max(1, Number(original.proportionTotal) || 100);
            const values = distributeRatiosToTotal(inputs.length, total);
            inputs.forEach((input, index) => {
                input.value = String(values[index] || 0);
            });
            syncQuestionWeightsFromCard(card);
            updateWeightVisuals(card);
            showToast(`已生成随机占比，合计 ${total}。`);
            return;
        }

        const values = buildRandomWeightValues(getQuestionWeightInputCount(card, original), original);
        inputs.forEach((input, index) => {
            input.value = String(values[index] || 0);
        });
        syncQuestionWeightsFromCard(card);
        updateCountModeHints();
        showToast(isCountMode() ? '已按关联次数均衡分配。' : '已生成随机比例。');
    }

    // 按关联深度排序（父题在前）。
    // 数量模式下子题的「应填次数」由父题各选项次数推导，父题必须先随机出结果，
    // 否则子题会按父题的旧值计算，出现「子题合计≠父题可见份数」的校验失败。
    function sortQuestionsParentsFirst(questions) {
        const byId = new Map(questions.map((question) => [String(question.id), question]));
        const depthOf = (question, stack) => {
            const visited = stack || new Set();
            const key = String(question.id);
            if (visited.has(key)) {
                return 0;
            }
            visited.add(key);
            if (!Array.isArray(question.relations) || !question.relations.length) {
                return 0;
            }
            let depth = 0;
            question.relations.forEach((relation) => {
                const parent = byId.get(String(relation.topicId));
                if (parent) {
                    depth = Math.max(depth, depthOf(parent, visited) + 1);
                }
            });
            return depth;
        };
        return questions
            .map((question, index) => ({ question, index, depth: depthOf(question) }))
            .sort((left, right) => (left.depth - right.depth) || (left.index - right.index))
            .map((item) => item.question);
    }

    // 一键随机全部：必须作用于整个配置，而不是「当前页已渲染的卡片」。
    // 分页后 DOM 里只有一页卡片，旧实现只遍历卡片，翻到第 1 页点「一键随机全部」
    // 会把第 2 页之后的题目全部跳过（而且用户看不出没随机，只会在提交时发现
    // 那些题还是旧值）。现在以模型为准，同时把结果回写到已渲染的卡片上。
    function randomizeAllQuestions(options) {
        const settings = Object.assign({ silent: false }, options);
        // 先把用户在当前页的编辑收进模型，避免随机过程中被覆盖。
        syncStateFromDom();

        const ordered = sortQuestionsParentsFirst(State.config.questions);
        ordered.forEach((question) => {
            if (!question) {
                return;
            }
            const card = findCardForQuestion(question);
            const type = question.type;

            if (type === 'text') {
                question.content = DEFAULT_TEXT_LIBRARY.slice();
                const area = card && card.querySelector('[data-role="content-editor"]');
                if (area) {
                    area.value = question.content.join('\n');
                }
                return;
            }
            if (type === 'slide') {
                const minScore = randomInt(20, 70);
                const maxScore = randomInt(minScore, Math.min(100, minScore + 30));
                question.minScore = minScore;
                question.maxScore = maxScore;
                if (card) {
                    const minInput = card.querySelector('[data-role="slide-min"]');
                    const maxInput = card.querySelector('[data-role="slide-max"]');
                    if (minInput) {
                        minInput.value = String(minScore);
                    }
                    if (maxInput) {
                        maxInput.value = String(maxScore);
                    }
                }
                return;
            }
            if (type === 'gapfill') {
                // 填空组按各格含义重新随机（年/月/日各自合法范围），避免多份提交值完全相同。
                const labels = Array.isArray(question.gapLabels) ? question.gapLabels : [];
                const count = Math.max(labels.length, Array.isArray(question.gapValues) ? question.gapValues.length : 0);
                question.gapValues = Array.from({ length: count }, (value, index) => suggestGapfillValue(labels[index]));
                if (card) {
                    card.querySelectorAll('[data-role="gap-value"]').forEach((input) => {
                        const index = Number(input.dataset.index);
                        if (Number.isInteger(index) && index >= 0 && index < question.gapValues.length) {
                            input.value = question.gapValues[index];
                        }
                    });
                }
                return;
            }
            if (type === 'unknown' || type === 'location' || type === 'sorting') {
                return;
            }

            // 复合题的内嵌填空值一并随机，避免多份提交里永远是同一个数字。
            const labels = Array.isArray(question.optionLabels) ? question.optionLabels : [];
            if (Array.isArray(question.optionFills) && question.optionFills.length) {
                question.optionFills = question.optionFills.map((fill, index) => {
                    if (!fill || fill.enabled === false) {
                        return fill;
                    }
                    return Object.assign({}, fill, {
                        value: suggestInlineValueByLabel(String(labels[index] || ''), question.inlineHint)
                    });
                });
            }
            if (card) {
                card.querySelectorAll('[data-role="option-fill"]').forEach((input) => {
                    const index = Number(input.dataset.index);
                    const fill = Array.isArray(question.optionFills) && Number.isInteger(index)
                        ? question.optionFills[index]
                        : null;
                    if (fill && typeof fill.value === 'string') {
                        input.value = fill.value;
                    }
                });
            }

            const optionCount = Math.max(
                labels.length,
                Array.isArray(question.weights) ? question.weights.length : 0,
                1
            );
            const values = buildRandomWeightValues(optionCount, question);
            question.weights = values.slice();
            if (card) {
                card.querySelectorAll('[data-role="weight-input"]').forEach((input, index) => {
                    input.value = String(values[index] || 0);
                });
            }
        });

        // 模型已是权威值；这里再同步一次，让「已渲染卡片」与模型严格一致。
        // 不调 renderQuestionList：整表重绘会把用户当前页码的滚动位置顶回顶部，
        // 而当前页各输入框的值在上面的循环里已经就地写好了。
        syncStateFromDom();
        saveConfig();
        document.querySelectorAll(`#${PANEL_ID} .wjx-card`).forEach((card) => {
            updateWeightVisuals(card);
        });
        updateCountModeHints();
        if (!settings.silent) {
            showToast(isCountMode() ? '已按各题关联次数均衡分配。' : '已随机全部题目。');
        }
    }

    // 按题号 + 题型找当前页面上的卡片（分页后可能不存在）。
    function findCardForQuestion(question) {
        if (!question) {
            return null;
        }
        const qid = String(question.id).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        const cards = document.querySelectorAll(`#${PANEL_ID} .wjx-card[data-qid="${qid}"]`);
        for (const card of cards) {
            if (card.dataset.type === question.type) {
                return card;
            }
        }
        return null;
    }

    function scanQuestions() {
        return findQuestionNodes().map((node, index) => buildQuestionConfig(node, index + 1)).filter(Boolean);
    }

    // 同一同步帧内缓存 findQuestionNodes 结果，避免 updateAllRelationVisibility 等
    // 高频调用路径在关联题多时退化为 O(N²) 全页扫描。
    // 缓存在下一个 macrotask 自动失效，保证 DOM 变更后能刷新。
    let questionNodesCache = null;
    let questionNodesCacheTick = -1;
    function findQuestionNodes() {
        const tick = Math.floor(performance.now());
        if (questionNodesCache && tick - questionNodesCacheTick < 16) {
            return questionNodesCache;
        }
        const nodes = Array.from(document.querySelectorAll(QUESTION_NODE_SELECTORS.join(',')));
        const filtered = nodes.filter((node, index, list) => {
            if (!(node instanceof HTMLElement)) {
                return false;
            }
            if (!extractTitle(node)) {
                return false;
            }
            return !list.some((other, otherIndex) => otherIndex !== index && other.contains(node));
        });
        questionNodesCache = filtered;
        questionNodesCacheTick = tick;
        return filtered;
    }

    function invalidateQuestionNodesCache() {
        questionNodesCache = null;
        questionNodesCacheTick = -1;
    }

    // 题内分号表示任选，跨组 | 表示全部满足，$ 表示任一满足。
    // 保留 AND 条件的组号，从而区分同一多选父题的不同条件组。
    function parseRelations(node) {
        const raw = String(node.getAttribute('relation') || '').trim();
        if (!raw || raw === '0') return [];
        const and = raw.includes('|');
        const relations = [];
        raw.split(and ? '|' : '$').forEach((group, index) => {
            const [topic, choices] = group.split(',');
            if (!topic || !choices) return;
            const topicId = topic.replace(/\D/g, '') || topic.trim();
            for (const value of choices.split(';')) {
                const optionIndex = Number(value);
                if (!topicId || !Number.isInteger(optionIndex) || optionIndex < 1) continue;
                const relation = { topicId, optionIndex };
                if (and) relation.andGroup = index;
                relations.push(relation);
            }
        });
        return relations;
    }

    function isRelationSatisfied(relations) {
        if (!relations?.length) return true;
        const groups = new Map();
        for (const relation of relations) {
            const key = relation.andGroup ?? 0;
            if (!groups.get(key)) {
                groups.set(key, isOptionSelectedByIndex(relation.topicId, relation.optionIndex));
            }
        }
        return Array.from(groups.values()).every(Boolean);
    }

    function findQuestionNodeById(topicId) {
        return findQuestionNodes().find((node) => String(extractQuestionId(node, 0)) === String(topicId)) || null;
    }

    function getRelationOptionLabel(topicId, optionIndex) {
        const parentNode = findQuestionNodeById(topicId);
        if (!parentNode) {
            return `选项${optionIndex}`;
        }
        const parentType = detectType(parentNode);
        const detail = extractDetail(parentNode, parentType);
        return detail.optionLabels[optionIndex - 1] || `选项${optionIndex}`;
    }

    function formatRelationText(relations) {
        if (!Array.isArray(relations) || !relations.length) {
            return '';
        }
        return relations.map((relation) => {
            const label = getRelationOptionLabel(relation.topicId, relation.optionIndex);
            return `第${relation.topicId}题·${label}`;
        }).join('；');
    }

    function isOptionSelectedByIndex(topicId, optionIndex) {
        const parentNode = findQuestionNodeById(topicId);
        if (!parentNode) {
            return false;
        }
        return isOptionSelected(parentNode, optionIndex);
    }

    function isOptionSelected(node, optionIndex) {
        const type = detectType(node);
        if (type === 'dropdown') {
            const select = node.querySelector('select');
            if (!select || select.selectedIndex < 0) {
                return false;
            }
            const selected = select.options[select.selectedIndex];
            if (!selected) {
                return false;
            }
            if (Number(selected.value) === optionIndex) {
                return true;
            }
            // 若存在「请选择」占位项， selectedIndex 需要减去占位项偏移
            let realIndex = select.selectedIndex;
            if (select.options[0] && PLACEHOLDER_OPTION_PATTERN.test(cleanText(select.options[0].textContent))) {
                realIndex = select.selectedIndex - 1;
            }
            return realIndex === optionIndex - 1;
        }

        const valueInput = node.querySelector(`input[type="radio"][value="${optionIndex}"], input[type="checkbox"][value="${optionIndex}"]`);
        if (valueInput) {
            return !!valueInput.checked;
        }

        const choiceType = type === 'checkbox' ? 'checkbox' : 'radio';
        const options = getChoiceElements(node, type === 'checkbox' ? 'checkbox' : (type === 'rating' ? 'rating' : 'radio'));
        const option = options[optionIndex - 1];
        return !!(option && isChoiceSelected(option, choiceType));
    }

    function updateAllRelationVisibility() {
        findQuestionNodes().forEach((node) => {
            const relations = parseRelations(node);
            if (!relations.length && !node.dataset.wjxHiddenByRelation) return;
            const satisfied = isRelationSatisfied(relations);
            // 用 data 属性标记脚本隐藏，避免直接覆盖 style.display 与问卷星自身联动冲突
            if (satisfied) {
                if (node.dataset.wjxHiddenByRelation === '1') {
                    delete node.dataset.wjxHiddenByRelation;
                    node.removeAttribute('hidden');
                }
            } else {
                if (node.hidden) return;
                if (node.dataset.wjxHiddenByRelation !== '1') {
                    node.dataset.wjxHiddenByRelation = '1';
                }
                if (!node.hidden) node.setAttribute('hidden', '');
            }
        });
    }

    function buildQuestionConfig(node, order) {
        const title = extractTitle(node);
        if (!title) {
            return null;
        }

        const type = detectType(node);
        const base = {
            id: extractQuestionId(node, order),
            order,
            title,
            type,
            rawType: String(node.getAttribute('type') || ''),
            relations: parseRelations(node),
            optionLabels: [],
            rowCount: 0,
            minSelections: 0,
            maxSelections: 0,
            enabled: true,
            minScore: 1,
            maxScore: 100,
            // 选项内嵌填空（复合题）与填空题的校验类型，非对应题型时保持空值。
            optionFills: [],
            textRequirement: 'text'
        };

        if (type === 'text') {
            const textInput = node.querySelector('textarea, input[type="text"], input[type="tel"], input[type="email"], input[type="number"]');
            return Object.assign(base, {
                content: DEFAULT_TEXT_LIBRARY.slice(),
                // 问卷星用 verify 属性表达校验规则（数字/手机/身份证号…）。
                // 填内容时必须以它为准，否则「数字」题会被写成手机号。
                textRequirement: detectTextRequirement(node),
                // 弹层选择题（多级下拉）无法写值，标记后由面板提示、自动化跳过。
                pickerBased: isPickerBasedInput(textInput)
            });
        }

        if (type === 'slide') {
            return Object.assign(base, {
                minScore: 1,
                maxScore: 100
            });
        }

        if (type === 'unknown') {
            return base;
        }

        // 填空组（type=9 / gapfill）：多个 contenteditable 空格，每个空格对应一个隐藏 input。
        // 面板按空格数量渲染可编辑单元，用户可为「年/月/日」分别指定内容。
        if (type === 'gapfill') {
            const slots = extractGapfillSlots(node);
            return Object.assign(base, {
                gapLabels: slots.map((slot) => slot.label),
                gapValues: slots.map((slot) => slot.suggested),
                rowCount: slots.length
            });
        }

        // 地区题、排序题：填写逻辑为随机选择，不读 weights。
        // 让它们走不可配置分支，避免渲染假的权重输入框误导用户。
        if (type === 'location' || type === 'sorting') {
            return Object.assign(base, { optionLabels: [], weights: [] });
        }

        // 占比题：各行数值由 total（默认 100）决定，权重即各行占比，
        // 必须合计恰好等于 total，因此按份额生成而不是自由填数。
        if (type === 'proportion') {
            const labels = extractProportionLabels(node);
            const total = readProportionTotal(node);
            return Object.assign(base, {
                optionLabels: labels.length ? labels : ['项目1', '项目2'],
                rowCount: labels.length,
                proportionTotal: total,
                weights: distributeRatiosToTotal(labels.length || 2, total)
            });
        }

        const detail = extractDetail(node, type);
            const limits = extractSelectionLimits(node, type, detail.optionLabels.length);
            const config = Object.assign(base, {
                optionLabels: detail.optionLabels,
                rowCount: detail.rowCount || 0,
                minSelections: limits.minSelections,
                maxSelections: limits.maxSelections,
                // 题干预提示存一份到模型：「一键随机」按模型遍历（分页后 DOM 里没有卡片），
                // 拿不到节点就拿不到取值范围，只能退化成数字。
                inlineHint: readInlineOptionHint(node),
                weights: Array.from({ length: detail.optionLabels.length }, () => 1)
            });
        // 复合题：选项里带「（请填写）…」内嵌输入框时，为每个这样的选项生成一条可配置项，
        // 这样用户能指定选中该项后往框里填什么，而不是由脚本写死「其他」。
        if (type === 'radio' || type === 'checkbox' || type === 'dropdown') {
            config.optionFills = extractOptionFills(node, type, detail.optionLabels.length);
        }
        return config;
    }

    // 提取「选项内嵌填空」的默认配置。没有内嵌框的选项给 enabled:false + 空值，
    // 面板据此渲染可编辑输入框；value 留给用户填写，脚本只负责把值写进对应输入框。
    function extractOptionFills(node, type, optionCount) {
        const options = getChoiceElements(node, type);
        const hint = readInlineOptionHint(node);
        const fills = [];
        for (let index = 0; index < optionCount; index++) {
            const option = options[index];
            if (!option || !optionHasInlineInput(option)) {
                fills.push({ enabled: false, value: '' });
                continue;
            }
            fills.push({
                enabled: true,
                value: readInlineOptionInput(option) || suggestInlineOptionValue(option, buildInlineHint(hint, option))
            });
        }
        return fills;
    }

    // 题干预提示 + 该选项输入框自己的 placeholder：后者更贴近这一格要填什么
    // （例：「频率如何（请填写字母）…」）。两者拼起来交给格式推断，标签只当补充。
    function buildInlineHint(questionHint, option) {
        const placeholders = [];
        Array.from(option.querySelectorAll('input')).forEach((input) => {
            const text = cleanText(input.getAttribute('placeholder') || '');
            if (text && !/^(请输入|请填写|请录入)/.test(text)) {
                placeholders.push(text);
            }
        });
        return [String(questionHint || ''), placeholders.join(' ')].filter(Boolean).join(' ');
    }

    // 内嵌填空的默认值建议：按选项标签里的单位判断量级。
    // 标签形如「（请填写）两」「（请填写）mL」，末尾还带必填星号，先剥掉再判断。
    // hint 是题干提示（题目的 qinsert 文本）与输入框 placeholder，两者都可能写出取值范围。
    // 第 30 题「您的饮食偏好」就是只有题干才写了「填写频率【下列字母】…a. 每天 b. 5-6天/周」，
    // 选项标签只有「油炸食品」「甜点」，不带任何单位，不看 hint 就只能填数字。
    function suggestInlineOptionValue(option, hint) {
        const label = cleanText(option.querySelector('.label') ? option.querySelector('.label').textContent : '');
        return suggestInlineValueByLabel(label, hint);
    }

    function readInlineOptionHint(node) {
        const insert = node && node.querySelector ? node.querySelector('.qinsert') : null;
        const source = insert ? cleanText(insert.textContent) : '';
        return source;
    }

    // 按单位推断合理的数值量级。抽出独立函数，供扫描默认值与「随机」按钮共用，
    // 避免两处规则漂移（曾出现扫描给 1~5 两、随机按钮给 100~500 两的不一致）。
    // hint 优先于标签：标签只说了「什么食物」，取值范围只有题干知道。
    function suggestInlineValueByLabel(rawLabel, hint) {
        const unit = String(rawLabel || '').replace(/[*＊\s]/g, '');
        const hintText = String(hint == null ? '' : hint).replace(/[*＊]/g, '');
        // 字母枚举（a. 每天 / b. 5-6天/周 …）：题干或 placeholder 里写了就按字母填。
        // 需先于数字分支，否则「5-6天/周」里的 5、6 会把答案误引到数字上。
        const letters = extractLetterChoices(hintText) || extractLetterChoices(unit);
        if (letters && letters.length) {
            return letters[randomInt(0, letters.length - 1)];
        }
        if (/岁|年龄/.test(unit)) {
            return String(randomInt(20, 60));
        }
        // 「两」是中国市制，一两约 50mL，按 1~5 两给值才不会出现「500 两」这种离谱答案。
        if (/两$|两[)）]$/.test(unit)) {
            return String(randomInt(1, 5));
        }
        if (/mL|毫升/i.test(unit)) {
            return String(randomInt(100, 500));
        }
        if (/克|kg|公斤|斤/i.test(unit)) {
            return String(randomInt(100, 500));
        }
        if (/度/.test(unit)) {
            return String(randomInt(30, 60));
        }
        return String(randomInt(1, 10));
    }

    function extractQuestionId(node, fallbackOrder) {
        const raw = node.id || node.getAttribute('topic') || '';
        const match = raw.match(/(\d+)/);
        if (match) {
            return match[1];
        }
        // fallback 用命名空间前缀避免序号与真实 topic 数字串冲突。
        if (fallbackOrder) {
            return `fallback:${fallbackOrder}`;
        }
        // fallbackOrder===0 是临时查询（填写循环、翻页签名）。
        // 旧实现直接返回 'fallback:temp'，而扫描时用的是 fallbackOrder=index+1，
        // 于是这类题扫描存成 fallback:1、填写时算成 fallback:temp，
        // 永远匹配不到配置 → 被静默跳过；翻页签名也会把多道题压成同一个值。
        // 这里改用「题目在页面中的稳定序号」，与 scanQuestions 的 index+1 对齐。
        const index = findQuestionNodes().indexOf(node);
        return `fallback:${index >= 0 ? index + 1 : 'temp'}`;
    }

    function extractTitle(node) {
        const titleNode = node.querySelector('.div_title_question, .ui-controlgroup-label, .field-label, .legend, .title');
        return cleanText(titleNode ? titleNode.textContent : '').replace(/^\d+\s*[\.、)]\s*/, '');
    }

    function detectType(node) {
        const wjxType = String(node.getAttribute('type') || '');
        if (wjxType === '6') {
            return 'matrix';
        }
        if (wjxType === '5') {
            return 'rating';
        }
        if (wjxType === '4') {
            return 'checkbox';
        }
        if (wjxType === '3') {
            return 'radio';
        }
        if (wjxType === '7') {
            return 'dropdown';
        }
        if (wjxType === '11') {
            return 'sorting';
        }
        if (wjxType === '1' || wjxType === '2') {
            return 'text';
        }
        if (wjxType === '8') {
            return 'slide';
        }
        // 占比题（比重题）：题目属性带 total（各行必须合计等于它），
        // 行内是 issum=1 的滑动输入框，不是普通填空题。
        if (wjxType === '12') {
            return 'proportion';
        }
        // 填空型（填空组）：type=9 且带 gapfill 属性，输入是 contenteditable 的
        // span.textCont，旁边的 input 只是隐藏的取值载体（如「出生日期：__年__月__日」）。
        // 必须排在其他分支前面：它内部既没有 radio 也没有可见 input，
        // 否则会被兜底成 unknown。
        if (wjxType === '9' || node.getAttribute('gapfill') === '1') {
            if (node.querySelector('.textEdit .textCont[contenteditable], .textCont[contenteditable]')) {
                return 'gapfill';
            }
        }
        if (node.getAttribute('total') && node.querySelector('input[issum="1"], table.matrix-rating')) {
            return 'proportion';
        }
        if (node.querySelector('.div_table_radio_question, .div_table_clear_top')) {
            return 'matrix';
        }
        const table = node.querySelector('table');
        if (table && table.querySelector('input[type="radio"], input[type="checkbox"], .ui-radio, .ui-checkbox, a[dval], .rate-off, .rate-on')) {
            return 'matrix';
        }
        if (node.querySelector('.city-container, .divProvince, .divCity')) {
            return 'location';
        }
        if (node.querySelector('.reorder-list, .ui-sortable')) {
            return 'sorting';
        }
        if (node.querySelector('.scale-div, .rating-star, .onscore, .starlevel')) {
            return 'rating';
        }
        if (node.querySelector('.ui-checkbox, .jqCheckbox, input[type="checkbox"]')) {
            return 'checkbox';
        }
        if (node.querySelector('.ui-radio, .jqRadio, input[type="radio"]')) {
            return 'radio';
        }
        if (node.querySelector('select')) {
            return 'dropdown';
        }
        if (node.querySelector('textarea, input[type="text"]:not([style*="display:none"]), input[type="tel"], input[type="email"], input[type="number"]')) {
            return 'text';
        }
        return 'unknown';
    }

    // ===== 校验类型（verify）识别 =====
    // 问卷星把输入校验写在 input 的 verify 属性上（数字/手机/身份证号/多级下拉…），
    // 单看 <input type> 无法区分「度数」和「手机号」——两者的 type 都是 tel。
    // 因此一切「该填什么内容」的判定都必须先看 verify。
    // 标签定义在文件上方（与 TYPE_LABELS 同处），此处仅保留识别逻辑。

    function detectTextRequirement(scope) {
        if (!scope) {
            return 'text';
        }
        const input = scope.matches && scope.matches('input, textarea')
            ? scope
            : scope.querySelector('input[type="tel"], input[type="text"], input[type="number"], input[type="email"], textarea');
        const holder = (scope.closest && scope.closest('.field, .div_question, .ui-field-contain')) || scope;

        const verify = String(
            (input && input.getAttribute('verify')) ||
            (holder && holder.getAttribute && holder.getAttribute('verify')) ||
            ''
        ).trim();
        if (verify) {
            if (/身份证/.test(verify)) {
                return 'idcard';
            }
            if (/手机|电话/.test(verify)) {
                return 'phone';
            }
            if (/邮件|邮箱|email/i.test(verify)) {
                return 'email';
            }
            if (/数字|整数|数值/.test(verify)) {
                return 'number';
            }
            // 多级下拉等脚本暂不支持的校验：退回文本，至少不产出格式错误的号码
            return 'text';
        }

        const type = input ? (input.getAttribute('type') || '').toLowerCase() : '';
        if (type === 'email') {
            return 'email';
        }
        if (type === 'number') {
            return 'number';
        }
        // tel 没有 verify 时才当手机号；有 verify='数字' 的已在上方判为 number。
        if (type === 'tel') {
            return 'phone';
        }
        return 'text';
    }

    function formatRequirementHint(requirement) {
        const label = TEXT_REQUIREMENT_LABELS[requirement] || TEXT_REQUIREMENT_LABELS.text;
        if (requirement === 'text') {
            return '';
        }
        return `本题校验为「${label}」：候选内容会先按该格式过滤，不含数字的候选会被自动剔除；全部不可用时按格式自动生成。`;
    }

    // 候选内容是否满足校验格式：避免把「11/12/13」这类词库写进手机号题，或把中文写进数字题。
    function isContentAllowedForRequirement(value, requirement) {
        const text = String(value == null ? '' : value).trim();
        if (!text) {
            return false;
        }
        if (requirement === 'number') {
            return /^-?\d+(\.\d+)?$/.test(text);
        }
        if (requirement === 'phone') {
            return /^1[3-9]\d{9}$/.test(text);
        }
        if (requirement === 'idcard') {
            // 只判格式不够：末位校验码错了，问卷星照样判「请输入正确的身份证号」。
            return isValidIdCard(text);
        }
        if (requirement === 'email') {
            return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);
        }
        return true;
    }

    // 身份证号第 18 位是 GB 11643 的加权校验码，由前 17 位算出。
    // 问卷星提交时会走 checkIDCard 做同样的校验，所以「前 17 位随机、末位随便写」
    // 生成的号码 11 次里有 10 次会被判「请输入正确的身份证号」——必须真算。
    const ID_CARD_WEIGHTS = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
    const ID_CARD_CHECK_CODES = ['1', '0', 'X', '9', '8', '7', '6', '5', '4', '3', '2'];

    function computeIdCardChecksum(prefix17) {
        const digits = String(prefix17 || '');
        if (!/^\d{17}$/.test(digits)) {
            return '';
        }
        let sum = 0;
        for (let i = 0; i < 17; i++) {
            sum += Number(digits[i]) * ID_CARD_WEIGHTS[i];
        }
        return ID_CARD_CHECK_CODES[sum % 11];
    }

    function isValidIdCard(value) {
        const text = String(value == null ? '' : value).trim();
        if (!/^\d{17}[\dXx]$/.test(text)) {
            return false;
        }
        return computeIdCardChecksum(text.slice(0, 17)) === text[17].toUpperCase();
    }

    // 数字题的取值范围写在 input 的 minword / maxword 上（真实题：
    // verify='数字' minword='0' maxword='10'，题面还写着「最大值10」），
    // 不是标准的 min / max 属性。旧实现只读 min/max，取不到就退化成 0～99999，
    // 于是「几口人」这类题生成的数字基本都超出范围，提交时被判无效。
    // 这里按 minword/maxword 优先、min/max 兜底的顺序取边界。
    function readNumericBound(input, attrNames, fallback) {
        if (!input) {
            return fallback;
        }
        for (const name of attrNames) {
            const raw = input.getAttribute ? input.getAttribute(name) : null;
            if (raw !== null && raw !== undefined && String(raw).trim() !== '') {
                const parsed = Number(raw);
                if (Number.isFinite(parsed)) {
                    return parsed;
                }
            }
        }
        return fallback;
    }

    function generateValueForRequirement(requirement, input) {
        if (requirement === 'number') {
            const hasMax = readNumericBound(input, ['maxword', 'max'], NaN);
            const hasMin = readNumericBound(input, ['minword', 'min'], NaN);
            const min = Number.isFinite(hasMin) ? Math.max(-99999, Math.floor(hasMin)) : 0;
            const max = Number.isFinite(hasMax)
                ? Math.min(Math.floor(hasMax), 99999)
                : Math.min(Math.max(min, 0) + 99999, 99999);
            // 边界写反或缺失时以 min 为准，保证 randomInt 的区间合法。
            return String(randomInt(min, Math.max(min, max)));
        }
        if (requirement === 'phone') {
            // 11 位手机号，1 开头，第二位取 3-9 避免旧号段
            return '1' + randomInt(3, 9) + String(randomInt(100000000, 999999999));
        }
        if (requirement === 'idcard') {
            // 年份取 1975-2003：问卷星年份正则是 ([1][9][0-9]{2}|[2][0][0|1|2|3][0-9])，
            // 即 19xx 与 2000-2039，2040 起会被判非法。
            // 日限制 1-28，避开 2 月 30 日这类页面正则不校验的非法日期。
            const prefix = '110101' + String(randomInt(1975, 2003)) +
                String(randomInt(1, 12)).padStart(2, '0') + String(randomInt(1, 28)).padStart(2, '0') +
                String(randomInt(100, 999));
            return prefix + computeIdCardChecksum(prefix);
        }
        if (requirement === 'email') {
            const user = 'u' + randomInt(1000, 9999);
            const domains = ['qq.com', '163.com', '126.com', 'sina.com', 'outlook.com', 'gmail.com'];
            return `${user}@${domains[randomInt(0, domains.length - 1)]}`;
        }
        return '';
    }

    // 提取填空组（gapfill）的每个空格：返回 [{ label, suggested }]。
    // 结构是 <label class="textEdit"><span class="textCont" contenteditable></span></label>年
    // 空格本身没有名字，名字是它紧后面的文本节点（「年」「月」「日」）。
    function extractGapfillSlots(node) {
        const spans = Array.from(node.querySelectorAll('.textEdit .textCont[contenteditable], .textCont[contenteditable]'));
        return spans.map((span, index) => {
            const label = readGapfillSlotLabel(span, index);
            return { label, suggested: suggestGapfillValue(label, index) };
        });
    }

    // 空格的标签来自 label 之后的兄弟文本（「年」「月」「日」），
    // 取不到时退化为「第N项」。日期题的三个空格按位置兜底为 年/月/日。
    function readGapfillSlotLabel(span, index) {
        const labelEl = span.closest && span.closest('.textEdit');
        if (labelEl && labelEl.nextSibling) {
            let text = '';
            let cursor = labelEl.nextSibling;
            // 单位文本可能被空白/换行拆成多个节点，拼到下一个元素为止
            while (cursor && cursor.nodeType === 3 && text.length < 8) {
                text += cursor.nodeValue || '';
                cursor = cursor.nextSibling;
            }
            const cleaned = cleanText(text).replace(/[:：,，。]/g, '');
            if (cleaned) {
                return cleaned.slice(0, 6);
            }
        }
        return ['年', '月', '日'][index] || `第${index + 1}项`;
    }

    // 按空格含义给出默认值。日期题（年/月/日）用合法范围随机；
    // 「999」在问卷星里是「不清楚」的约定值，不要默认用它。
    function suggestGapfillValue(label) {
        const text = String(label || '');
        if (/年/.test(text)) {
            return String(randomInt(1955, 2005));
        }
        if (/月/.test(text)) {
            return String(randomInt(1, 12));
        }
        if (/日|天/.test(text)) {
            return String(randomInt(1, 28));
        }
        if (/时|点/.test(text)) {
            return String(randomInt(0, 23));
        }
        if (/分/.test(text)) {
            return String(randomInt(0, 59));
        }
        return String(randomInt(1, 10));
    }

    function extractSelectionLimits(node, type, optionCount) {
        const rawMin = Number(node.getAttribute('minvalue') || 0);
        const rawMax = Number(node.getAttribute('maxvalue') || 0);
        let minSelections = Number.isFinite(rawMin) && rawMin > 0 ? rawMin : 0;
        let maxSelections = Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 0;

        if (!minSelections && (type === 'checkbox' || type === 'radio') && node.getAttribute('req') === '1') {
            minSelections = 1;
        }

        minSelections = Math.min(Math.max(minSelections, 0), optionCount || 0);
        maxSelections = Math.min(Math.max(maxSelections, 0), optionCount || 0);
        if (maxSelections && maxSelections < minSelections) {
            maxSelections = minSelections;
        }

        return { minSelections, maxSelections };
    }

    // 占比题只读结果行标题：标题行 tr#drv12_Nt 内的 td.title，数据行只含输入框。
    function extractProportionLabels(node) {
        const titleCells = Array.from(node.querySelectorAll('tr[id$="t"] td.title, tr[id$="t"] td'));
        const labels = titleCells
            .map((cell) => trimOptionPrefix(cleanText(cell.textContent)))
            .filter(Boolean);
        if (labels.length) {
            return dedupeTexts(labels).slice(0, 50);
        }
        const fallback = Array.from(node.querySelectorAll('table tr'))
            .filter((row) => !row.querySelector('input'))
            .map((row) => trimOptionPrefix(cleanText(row.textContent)))
            .filter(Boolean);
        return dedupeTexts(fallback).slice(0, 50);
    }

    // 占比题要求各行之和恰好等于题目上的 total（卷面一般是 100）。
    function readProportionTotal(node) {
        const raw = node && node.getAttribute ? Number(node.getAttribute('total')) : NaN;
        return Number.isSafeInteger(Math.round(raw)) && Math.round(raw) > 0 ? Math.round(raw) : 100;
    }

    function getDropdownOptions(select) {
        return Array.from(select?.options || []).filter(option => {
            const label = trimOptionPrefix(cleanText(option.textContent));
            return !option.disabled && label && !PLACEHOLDER_OPTION_PATTERN.test(label);
        });
    }

    function extractDetail(node, type) {
        if (type === 'proportion') {
            const optionLabels = extractProportionLabels(node);
            return {
                optionLabels: optionLabels.length ? optionLabels : ['项目1', '项目2'],
                rowCount: optionLabels.length
            };
        }

        if (type === 'dropdown') {
            const select = node.querySelector('select');
            const optionLabels = getDropdownOptions(select).map(item => trimOptionPrefix(cleanText(item.textContent)));
            return {
                optionLabels: optionLabels.length ? optionLabels : ['选项1', '选项2'],
                rowCount: 0
            };
        }

        if (type === 'rating') {
            const optionLabels = extractRatingLabels(node);
            return {
                optionLabels: optionLabels.length ? optionLabels : ['1星', '2星', '3星', '4星', '5星'],
                rowCount: 0
            };
        }

        if (type === 'matrix') {
            return extractMatrixDetail(node);
        }

        const optionLabels = extractChoiceLabels(node);
        return {
            optionLabels: optionLabels.length ? optionLabels : ['选项1', '选项2'],
            rowCount: 0
        };
    }

    function extractRatingLabels(node) {
        return getChoiceElements(node, 'rating').map((option, index) => {
            const control = option.matches('[val], [dval], input[value]')
                ? option
                : option.querySelector('a[val], [dval], input[value], a[title], [aria-label]');
            const rawScore = control && (
                control.getAttribute('val') ||
                control.getAttribute('dval') ||
                control.getAttribute('value')
            );
            const score = cleanText(rawScore) || String(index + 1);
            const description = cleanText(
                control && (control.getAttribute('title') || control.getAttribute('aria-label')) || ''
            );
            return description && description !== score
                ? `${score}星（${description}）`
                : `${score}星`;
        });
    }

    function extractChoiceLabels(node) {
        // 与实际点击共用元素顺序。空标签或图片选项也保留自己的槽位。
        const options = getChoiceElements(node, detectType(node));
        if (!options.length) return Array.from(node.querySelectorAll('.label'), item => cleanText(item.textContent));
        return options.map((option, index) => {
            const label = option.querySelector('.label, label') || option.labels?.[0] || option;
            return trimOptionPrefix(cleanText(label.textContent)) || option.getAttribute('aria-label') ||
                option.querySelector('img')?.alt || '选项' + (index + 1);
        });
    }

    function extractMatrixDetail(node) {
        const table = node.querySelector('table');
        if (!table) {
            return { optionLabels: ['选项1', '选项2'], rowCount: 0 };
        }

        // 手机版（v.wjx.cn）矩阵首行是 tbody 里的 tr.trlabel，首列不是空占位列；
        // 桌面版首行首列是空 <th></th>。统一按「首列文本是否为空」决定是否跳过，
        // 否则手机版会把第一列标签（如「非常不满意」）整体丢掉。
        let headerCells = [];
        const theadCells = table.querySelectorAll('thead tr:first-child th, thead tr:first-child td');
        if (theadCells.length > 1) {
            headerCells = Array.from(theadCells);
        } else {
            const firstRow = table.querySelector('tbody tr.trlabel') || table.querySelector('tbody tr, tr');
            const bodyCells = firstRow ? firstRow.querySelectorAll('td, th') : [];
            if (bodyCells.length > 1) {
                headerCells = Array.from(bodyCells);
            }
        }
        if (headerCells.length > 1 && !cleanText(headerCells[0].textContent)) {
            headerCells = headerCells.slice(1);
        }

        const optionLabels = headerCells.map((cell, i) =>
            trimOptionPrefix(cleanText(cell.textContent)) || '选项' + (i + 1));
        const rowCount = getMatrixDataRows(table).length;
        return {
            optionLabels: optionLabels.length ? optionLabels : ['选项1', '选项2'],
            rowCount
        };
    }

    function dedupeTexts(list) {
        const result = [];
        const seen = new Set();
        list.forEach((item) => {
            const normalized = cleanText(item);
            if (!normalized || seen.has(normalized)) {
                return;
            }
            seen.add(normalized);
            result.push(normalized);
        });
        return result;
    }

    function trimOptionPrefix(text) {
        return String(text || '')
            .replace(/^[A-ZＡ-Ｚa-zａ-ｚ0-9０-９]+[\.\、\)]\s*/, '')
            // 选项内嵌填空的必填框会在标签末尾多出一个星号（「（请填写）mL*」），
            // 它不是选项文本的一部分，留着会让面板显示和同类题匹配都变脏。
            .replace(/\s*[*＊]+\s*$/, '')
            .trim();
    }

    function cleanText(text) {
        return String(text || '').replace(/\s+/g, ' ').trim();
    }

    function clampScore(value, fallback) {
        const score = Number(value);
        if (!Number.isFinite(score)) {
            return Number(fallback);
        }
        return Math.max(0, Math.min(100, Math.round(score)));
    }

    function escapeHtml(value) {
        return String(value || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    let progressStyleInjected = false;
    let automationRedirectTimer = null;
    // 停止标志：用户点“停止提交”后置位，用于中断正在飞行的异步提交流程，
    // 避免依赖清空 session 才停（清完 session 后完成页跳转/正在 await 的提交仍会继续走）。
    // 同时持久化到 localStorage，跨页面（完成页→跳首页的 location.href）后仍能阻止续跑。
    let automationAborted = false;

    function isAutomationAborted() {
        if (automationAborted) {
            return true;
        }
        try {
            const owner = localStorage.getItem(STOP_OWNER_KEY);
            return localStorage.getItem(taskStore.key(AUTOMATION_STOPPED_KEY)) === '1' ||
                ((!owner || owner === State.surveyKey) && localStorage.getItem(AUTOMATION_STOPPED_KEY) === '1');
        } catch (error) {
            return false;
        }
    }

    function isAutomationPaused() {
        const session = loadAutomationSession();
        return !!session && (session.paused === true || session.skipping === true);
    }

    function isAutomationInterrupted() {
        return isAutomationAborted() || isAutomationPaused();
    }

    function markAutomationStopped() {
        automationEpoch += 1;
        automationAborted = true;
        try {
            localStorage.setItem(taskStore.key(AUTOMATION_STOPPED_KEY), '1');
            localStorage.setItem(STOP_OWNER_KEY, State.surveyKey);
            localStorage.setItem(AUTOMATION_STOPPED_KEY, '1');
        } catch (error) {
            logWarning('写入停止标志失败', error);
        }
    }

    function clearAutomationStoppedFlag() {
        automationAborted = false;
        try {
            localStorage.removeItem(taskStore.key(AUTOMATION_STOPPED_KEY));
            const owner = localStorage.getItem(STOP_OWNER_KEY);
            if (!owner || owner === State.surveyKey) {
                localStorage.removeItem(AUTOMATION_STOPPED_KEY);
                localStorage.removeItem(STOP_OWNER_KEY);
            }
        } catch (error) {}
    }

    function isAutomationStillActive() {
        // 真正的“还在跑”：未被用户停止 且 session 有剩余份数
        return !isAutomationInterrupted() && isAutomationActive();
    }

    // 记录一次「提交后未通过人机验证」。连续达到阈值即判定为设备/IP 已被风控并自动暂停，
    // 返回 true 表示本次已暂停，调用方必须立刻收手，不要再走重试（否则会把风控等级撞高）。
    function noteVerificationFailure() {
        const session = loadAutomationSession();
        if (!session) {
            return false;
        }
        session.verifyFailures = Math.max(0, Number(session.verifyFailures) || 0) + 1;
        if (session.verifyFailures < RISK_CONTROL_VERIFY_FAILURE_LIMIT) {
            saveAutomationSession(session);
            return false;
        }
        session.verifyFailures = 0;
        clearPendingSubmission(session);
        restoreAttemptQuotaSnapshot(session);
        session.attemptQuotaSnapshot = null;
        session.paused = true;
        // 清零重试计数，避免暂停后状态栏还显示「已重试 N 次」造成误解。
        session.retryCount = 0;
        session.lastError = '疑似当前设备/IP 已被风控';
        saveAutomationSession(session);
        updateAutomationProgress();
        showToast(RISK_CONTROL_PAUSE_MESSAGE, { duration: 9000 });
        return true;
    }

    function injectProgressStyles() {
        if (progressStyleInjected || document.querySelector('style[data-wjx-progress]')) {
            progressStyleInjected = true;
            return;
        }
        const style = document.createElement('style');
        style.setAttribute('data-wjx-progress', '1');
        // 主进度模态框样式已在 STYLE_TEXT 中定义，这里只补充主样式未覆盖的扩展样式
        style.textContent = `
            .wjx-progress-status {
                margin: 0 0 8px;
                font-size: 12px;
                font-weight: 700;
                color: #d4380d;
            }
        `;
        document.head.appendChild(style);
        progressStyleInjected = true;
    }

    function hidePanelForAutomation() {
        const panel = document.getElementById(PANEL_ID);
        if (!panel) {
            return;
        }
        try {
            sessionStorage.setItem(
                PANEL_COLLAPSED_KEY,
                panel.classList.contains('is-collapsed') ? '1' : '0'
            );
        } catch (error) {
            logWarning('记忆面板折叠状态失败', error);
        }
        panel.classList.add('is-automation-hidden');
    }

    function showPanelAfterAutomation() {
        const panel = document.getElementById(PANEL_ID);
        if (!panel) {
            return;
        }
        panel.classList.remove('is-automation-hidden');
        let collapsed = false;
        try {
            const saved = sessionStorage.getItem(PANEL_COLLAPSED_KEY);
            collapsed = saved === '1';
            sessionStorage.removeItem(PANEL_COLLAPSED_KEY);
        } catch (error) {
            logWarning('恢复面板折叠状态失败', error);
        }
        setPanelCollapsed(panel, collapsed);
    }

    function clearAutomationStorage() {
        clearPendingSubmission();
        sessionStorage.removeItem(RUN_KEY + State.surveyKey);
        taskStore.remove(REMAINING_COUNT_KEY);
        clearQuotaState();
    }

    function endAutomationSession(message) {
        // 立即置停止标志，打断正在飞行的异步提交与完成页跳转
        markAutomationStopped();
        clearTimeout(automationRedirectTimer);
        automationRedirectTimer = null;
        clearAutomationStorage();
        hideAutomationProgress();
        showPanelAfterAutomation();
        if (message) {
            showToast(message);
        }
    }

    function beginAutomationSession() {
        automationEpoch += 1;
        // 新一轮自动化开始时复位停止标志
        clearAutomationStoppedFlag();
        hidePanelForAutomation();
        showAutomationProgress();
    }

    function stopAutomation() {
        endAutomationSession('已停止自动化提交');
    }

    function captureAttemptQuotaSnapshot() {
        const session = loadAutomationSession();
        if (!session || session.attemptQuotaSnapshot !== null || !isCountMode()) {
            return;
        }
        try {
            session.attemptQuotaSnapshot = taskStore.read(QUOTA_STATE_KEY) || '';
            saveAutomationSession(session);
        } catch (error) {
            logWarning('保存本次尝试配额快照失败', error);
        }
    }

    function restoreAttemptQuotaSnapshot(session) {
        if (!session || typeof session.attemptQuotaSnapshot !== 'string') {
            return;
        }
        try {
            if (!session.attemptQuotaSnapshot) {
                taskStore.remove(QUOTA_STATE_KEY);
            } else {
                taskStore.write(QUOTA_STATE_KEY, session.attemptQuotaSnapshot);
            }
        } catch (error) {
            logWarning('恢复本次尝试配额快照失败', error);
        }
    }

    function toggleAutomationPause() {
        const session = loadAutomationSession();
        if (!session) {
            return;
        }
        if (session.paused) {
            automationEpoch += 1;
            session.paused = false;
            saveAutomationSession(session);
            showToast('已恢复自动化，将重新打开问卷入口。');
            const url = session.url;
            if (url) {
                location.href = url;
            } else {
                executeAutoFillAndSubmit();
            }
            return;
        }
        automationEpoch += 1;
        clearPendingSubmission(session);
        restoreAttemptQuotaSnapshot(session);
        session.attemptQuotaSnapshot = null;
        session.paused = true;
        saveAutomationSession(session);
        clearTimeout(automationRedirectTimer);
        automationRedirectTimer = null;
        updateAutomationProgress();
        showToast('自动化已暂停，可恢复、跳过当前份或停止。', { duration: 4200 });
    }

    function skipAutomationAttempt() {
        const session = loadAutomationSession();
        if (!session) {
            return;
        }
        if (session.skipping) return;
        const epoch = ++automationEpoch;
        clearTimeout(automationRedirectTimer);
        clearPendingSubmission(session);
        restoreAttemptQuotaSnapshot(session);
        session.failed = Math.max(0, Number(session.failed) || 0) + 1;
        session.remaining = Math.max(0, Number(session.remaining) || 0) - 1;
        session.retryCount = 0;
        session.attemptQuotaSnapshot = null;
        session.paused = false;
        session.skipping = true;
        saveAutomationSession(session);
        if (session.remaining <= 0) {
            endAutomationSession('自动化任务已结束，当前份已跳过。');
            return;
        }
        updateAutomationProgress();
        const url = session.url;
        if (!url) {
            endAutomationSession('缺失问卷地址，无法继续下一份。');
            return;
        }
        automationRedirectTimer = setTimeout(() => {
            if (epoch === automationEpoch && !isAutomationAborted() && loadAutomationSession()?.skipping) {
                location.href = url;
            }
        }, 500);
    }

    function isAutomationActive() {
        const session = loadAutomationSession();
        return !!session && Number(session.remaining) > 0;
    }

    function ensureTotalCountForAutomation() {
        const session = loadAutomationSession();
        if (!session) {
            return;
        }
        const remaining = Math.max(0, Number(session.remaining) || 0);
        const total = Math.max(0, Number(session.total) || 0);
        if (remaining > 0 && total <= 0) {
            session.total = remaining;
            saveAutomationSession(session);
        }
    }

    function getAutomationProgress() {
        const session = loadAutomationSession();
        if (!session) {
            return null;
        }
        const remaining = Math.max(0, Number(session.remaining) || 0);
        let total = Math.max(0, Number(session.total) || 0);
        if (total <= 0) {
            total = remaining;
        }
        if (remaining <= 0 || total <= 0) {
            return null;
        }
        const completed = Math.max(0, total - remaining);
        const current = Math.min(total, completed + 1);
        const percent = Math.min(100, Math.round((completed / total) * 100));
        const failed = Math.max(0, Number(session.failed) || 0);
        const succeeded = Math.max(0, completed - failed);
        return {
            current,
            total,
            percent,
            completed,
            succeeded,
            failed,
            paused: session.paused === true,
            error: String(session.lastError || ''),
            retryCount: Math.max(0, Number(session.retryCount) || 0)
        };
    }

    function ensureProgressModal() {
        injectProgressStyles();
        let modal = document.querySelector('.wjx-progress-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.className = 'wjx-progress-modal';
            modal.innerHTML = `
                <p class="wjx-progress-title">自动化提交中</p>
                <p class="wjx-progress-count" id="wjx-progress-count">第1份/共1份</p>
                <div class="wjx-progress-bar-wrap" aria-hidden="true">
                    <div class="wjx-progress-bar" id="wjx-progress-bar"></div>
                </div>
                <p class="wjx-progress-percent" id="wjx-progress-percent">进度 0%</p>
                <p class="wjx-progress-status" id="wjx-progress-status"></p>
                <div class="wjx-progress-actions">
                    <button type="button" class="wjx-progress-pause" id="wjx-progress-pause">暂停</button>
                    <button type="button" class="wjx-progress-skip" id="wjx-progress-skip">跳过当前份</button>
                    <button type="button" class="wjx-progress-stop" id="wjx-progress-stop">停止提交</button>
                </div>
            `;
            document.body.appendChild(modal);
            modal.querySelector('#wjx-progress-pause').addEventListener('click', (event) => {
                event.stopPropagation();
                toggleAutomationPause();
            });
            modal.querySelector('#wjx-progress-skip').addEventListener('click', (event) => {
                event.stopPropagation();
                skipAutomationAttempt();
            });
            modal.querySelector('#wjx-progress-stop').addEventListener('click', (event) => {
                event.stopPropagation();
                stopAutomation();
            });
        }
        return modal;
    }

    function updateAutomationProgressUI(progress) {
        const countEl = document.getElementById('wjx-progress-count');
        const percentEl = document.getElementById('wjx-progress-percent');
        const barEl = document.getElementById('wjx-progress-bar');
        const statusEl = document.getElementById('wjx-progress-status');
        const pauseEl = document.getElementById('wjx-progress-pause');
        if (countEl) {
            countEl.textContent = `第${progress.current}份/共${progress.total}份`;
        }
        if (percentEl) {
            percentEl.textContent = `进度 ${progress.percent}%`;
        }
        if (barEl) {
            barEl.style.width = `${progress.percent}%`;
        }
        if (statusEl) {
            if (progress.error) {
                statusEl.textContent = `${progress.error}${progress.retryCount ? `（已重试 ${progress.retryCount} 次）` : ''}`;
                statusEl.style.display = '';
            } else if (progress.paused) {
                statusEl.textContent = '任务已暂停';
                statusEl.style.display = '';
            } else if (progress.failed > 0) {
                statusEl.textContent = `已成功 ${progress.succeeded} 份，失败 ${progress.failed} 份`;
                statusEl.style.display = '';
            } else {
                statusEl.style.display = 'none';
            }
        }
        if (pauseEl) {
            pauseEl.textContent = progress.paused ? '继续' : '暂停';
        }
    }

    function showAutomationProgress() {
        const progress = getAutomationProgress();
        if (!progress) {
            return;
        }
        const modal = ensureProgressModal();
        updateAutomationProgressUI(progress);
        modal.classList.add('is-visible');
    }

    function updateAutomationProgress() {
        const progress = getAutomationProgress();
        if (!progress) {
            return;
        }
        const modal = document.querySelector('.wjx-progress-modal') || ensureProgressModal();
        updateAutomationProgressUI(progress);
        modal.classList.add('is-visible');
    }

    function hideAutomationProgress() {
        const modal = document.querySelector('.wjx-progress-modal');
        if (modal) {
            modal.classList.remove('is-visible');
        }
    }

    let toastTimer = null;
    function showToast(message, options) {
        const settings = Object.assign({ html: false, duration: 2200, actionable: false, href: '' }, options);
        let toast = document.querySelector('.wjx-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.className = 'wjx-toast';
            document.body.appendChild(toast);
        }
        toast.classList.toggle('is-actionable', settings.actionable);
        toast.onclick = null;
        if (settings.html) {
            toast.innerHTML = message;
        } else {
            toast.textContent = message;
        }
        if (settings.actionable && settings.href) {
            toast.onclick = () => {
                window.open(settings.href, '_blank', 'noopener,noreferrer');
            };
        }
        toast.classList.add('is-visible');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toast.classList.remove('is-visible');
        }, settings.duration);
    }

    let questionObserver = null;
    let rescanTimer = null;
    function scheduleRescan() {
        if (!relationListenersBound) {
            const schedule = (event) => {
                if (!event.target.closest?.(QUESTION_NODE_SELECTORS.join(','))) return;
                clearTimeout(relationVisibilityTimer);
                relationVisibilityTimer = setTimeout(() => {
                    relationVisibilityTimer = null;
                    updateAllRelationVisibility();
                }, 0);
            };
            document.addEventListener('click', schedule, true);
            document.addEventListener('change', schedule, true);
            relationListenersBound = true;
        }
        setTimeout(() => {
            if (document.getElementById(PANEL_ID) && !isAutomationActive()) {
                refreshQuestions({ silent: true, preserveInputs: true });
            }
        }, 1500);
        if (questionObserver) {
            return;
        }
        const root = document.querySelector('#divQuestion, #divContent, form') || document.body;
        try {
            questionObserver = new MutationObserver((mutations) => {
                const hasQuestionMutation = mutations.some(mutation => {
                    const target = mutation.target;
                    if (target.closest?.('#' + PANEL_ID + ', .wjx-toast, .wjx-progress-modal')) return false;
                    if (mutation.type === 'attributes') {
                        return target.matches(QUESTION_NODE_SELECTORS.join(','));
                    }
                    return [...mutation.addedNodes, ...mutation.removedNodes].some(node =>
                        node instanceof HTMLElement && !node.matches('#' + PANEL_ID + ', .wjx-toast, .wjx-progress-modal'));
                });
                if (!hasQuestionMutation) {
                    return;
                }
                // DOM 变化时主动失效节点缓存，确保下次查询重新扫描
                invalidateQuestionNodesCache();
                clearTimeout(rescanTimer);
                rescanTimer = setTimeout(() => {
                    if (document.getElementById(PANEL_ID) && !isAutomationActive()) {
                        refreshQuestions({ silent: true, preserveInputs: true });
                    }
                }, 450);
            });
            questionObserver.observe(root, { childList: true, attributes: true, attributeFilter: ['relation', 'req', 'minvalue', 'maxvalue'], subtree: true });
        } catch (error) {
            logWarning('创建 DOM 观察器失败', error);
        }
    }

    function startAutomation() {
        const count = Number(State.config.targetCount);
        if (!Number.isSafeInteger(count) || count <= 0) {
            showToast('请输入有效的设计份数。');
            return;
        }
        if (!validateCountModeBeforeStart()) {
            return;
        }
        if (isAutomationActive()) return;
        const runId = String(Date.now()) + '_' + Math.random();
        try {
            sessionStorage.setItem(RUN_KEY + State.surveyKey, runId);
        } catch (error) {
            showToast('无法保存本标签页的任务信息，已取消启动。');
            return;
        }
        if (!saveAutomationSession({
            runId,
            surveyKey: State.surveyKey,
            remaining: count,
            total: count,
            failed: 0,
            paused: false,
            retryCount: 0,
            verifyFailures: 0,
            maxRetries: 2,
            attemptQuotaSnapshot: null,
            completionHandled: false,
            url: location.href
        })) {
            showToast('无法保存任务进度，已取消启动。');
            return;
        }
        if (isCountMode()) {
            initQuotaState();
        } else {
            clearQuotaState();
        }
        beginAutomationSession();
        executeAutoFillAndSubmit();
    }

    function syncQuestionConfigForCurrentPage() {
        const scannedQuestions = scanQuestions();
        if (!scannedQuestions.length) {
            return;
        }
        const existingQuestions = Array.isArray(State.config.questions) ? State.config.questions : [];
        let mergedQuestions = existingQuestions.slice();
        const newQuestionKeys = new Set();
        let changed = false;

        // 清掉「同题号但题型已变」的历史条目。
        // 升级脚本后题型识别会变（例如 Q5 早期被判 unknown，现在识别为 gapfill），
        // 旧条目仍留在配置里；而填写循环按题号 find 第一条，会命中旧的 unknown 条目，
        // 走到 default 分支直接返回 false，页面上就显示「请回答此题」。
        const scannedIdToType = new Map();
        scannedQuestions.forEach((question) => {
            const key = String(question.id);
            // 同题号出现多个题型时保留扫描到的第一个（与 findQuestionNodes 顺序一致）
            if (!scannedIdToType.has(key)) {
                scannedIdToType.set(key, question.type);
            }
        });
        const beforePrune = mergedQuestions.length;
        mergedQuestions = mergedQuestions.filter((item) => {
            const expectedType = scannedIdToType.get(String(item.id));
            return expectedType === undefined || expectedType === item.type;
        });
        if (mergedQuestions.length !== beforePrune) {
            changed = true;
        }

        scannedQuestions.forEach((question) => {
            const index = mergedQuestions.findIndex((item) => String(item.id) === String(question.id) && item.type === question.type);
            if (index >= 0) {
                const previous = mergedQuestions[index];
                const next = mergeQuestionConfig(previous, question);
                if (JSON.stringify(previous.optionLabels) !== JSON.stringify(next.optionLabels) ||
                    JSON.stringify(previous.relations) !== JSON.stringify(next.relations) ||
                    previous.rowCount !== next.rowCount || previous.minSelections !== next.minSelections ||
                    previous.maxSelections !== next.maxSelections || previous.textRequirement !== next.textRequirement ||
                    previous.pickerBased !== next.pickerBased || previous.title !== next.title) {
                    changed = true;
                    if (previous.weights?.length !== next.weights?.length || previous.rowCount !== next.rowCount) {
                        newQuestionKeys.add(String(question.id) + ':' + question.type);
                    }
                }
                mergedQuestions[index] = next;
            } else {
                const nextQuestion = Object.assign({}, question);
                mergedQuestions.push(nextQuestion);
                newQuestionKeys.add(`${String(nextQuestion.id)}:${nextQuestion.type}`);
                changed = true;
            }
        });

        if (changed) {
            State.config.questions = mergedQuestions.sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
            // 新题目加入时清空文本缓存，保证新题能随机到不同词
            clearUsedTextAnswers();
            if (isCountMode()) {
                State.config.questions.forEach((question) => {
                    if (!newQuestionKeys.has(`${String(question.id)}:${question.type}`) || !supportsCountDistribution(question.type)) {
                        return;
                    }
                    const optionCount = Array.isArray(question.optionLabels) ? question.optionLabels.length : 0;
                    question.weights = buildRandomWeightValues(optionCount, question);
                });
            }
            saveConfig();
            renderStats();
            renderQuestionList();
            updateCountModeHints();
        }
        if (isCountMode()) {
            ensureQuotaState();
        }
    }

    function mergeQuestionConfig(previous, question) {
        const next = Object.assign({}, question);
        if (!previous) {
            return next;
        }
        next.enabled = previous.enabled !== false;
        // 结构类字段（哪些选项带内嵌框）以本次扫描为准，用户填的值在不改变结构时保留。
        next.optionFills = mergeOptionFills(previous.optionFills, question.optionFills);
        // 填空组：格子数量/标签以扫描为准，用户填的值按格沿用。
        if (question.type === 'gapfill') {
            const previousValues = Array.isArray(previous.gapValues) ? previous.gapValues : [];
            const scannedCount = Array.isArray(question.gapValues) ? question.gapValues.length : 0;
            next.gapValues = Array.from({ length: scannedCount }, (value, index) => {
                const kept = String(previousValues[index] == null ? '' : previousValues[index]).trim();
                return kept || question.gapValues[index];
            });
        }
        if (question.type === 'text') {
            next.content = Array.isArray(previous.content) && previous.content.length ? previous.content.slice() : question.content.slice();
        } else if (question.type === 'slide') {
            next.minScore = clampScore(previous.minScore, question.minScore);
            next.maxScore = clampScore(previous.maxScore, question.maxScore);
            if (next.maxScore < next.minScore) {
                next.maxScore = next.minScore;
            }
        } else if (Array.isArray(previous.weights)
            && Array.isArray(question.weights)
            && previous.weights.length === question.weights.length) {
            next.weights = previous.weights.slice();
        }
        return next;
    }

    function checkPageAnswers(filledIds) {
        const missing = [];
        const exhausted = [];
        for (const node of getVisibleQuestionNodes()) {
            const id = extractQuestionId(node, 0);
            if (filledIds.has(id) || !isRelationSatisfied(parseRelations(node))) continue;
            const q = findConfigQuestionForNode(id, node);
            const required = node.getAttribute('req') === '1' || !!node.querySelector('[required]');
            if (q && (q.enabled === false || q.pickerBased)) {
                if (required && !hasManualAnswer(node, q)) missing.push(id);
                continue;
            }
            if (q && isCountMode() && supportsCountDistribution(q.type)) {
                const entry = getQuotaEntry(id);
                const rows = entry?.type === 'matrix' ? entry.rows : [entry?.values];
                if (!rows?.length || rows.some(row => !row?.some(value => value > 0))) {
                    exhausted.push(id);
                    continue;
                }
            }
            if (required || (q && q.type !== 'unknown')) missing.push(id);
        }
        if (exhausted.length) throw new Error('以下题目配额已耗尽或缺失：' + exhausted.join('、'));
        if (missing.length) throw new Error('以下题目未填写或未通过校验，请手动检查：' + missing.join('、'));
    }

    function hasManualAnswer(node, question) {
        if (question.type === 'dropdown') {
            const selected = node.querySelector('select')?.selectedOptions[0];
            return !!selected && !PLACEHOLDER_OPTION_PATTERN.test(cleanText(selected.textContent)) && !!selected.value;
        }
        if (['radio', 'checkbox', 'rating'].includes(question.type)) {
            const items = getChoiceElements(node, question.type).filter(item => isChoiceSelected(item, question.type));
            return items.length >= (question.minSelections || 1) &&
                (!question.maxSelections || items.length <= question.maxSelections);
        }
        if (question.type === 'matrix') {
            const rows = getMatrixDataRows(node).filter(isNodeVisible);
            return rows.length > 0 && rows.every(row => getMatrixRowOptions(row).some(isMatrixOptionSelected));
        }
        const fields = Array.from(node.querySelectorAll('input:not([type="hidden"]), textarea, [contenteditable]'))
            .filter(isNodeVisible);
        return fields.length > 0 && fields.every(field =>
            !!String(field.value ?? field.textContent).trim() && (!field.validity || field.validity.valid));
    }

    async function fillAllQuestions(options) {
        const { stopBeforeSubmit = false } = options || {};
        const epoch = automationEpoch;
        const interrupted = () => epoch !== automationEpoch || isAutomationInterrupted();
        const filledIds = new Set();
        for (let pageIndex = 0; pageIndex < MAX_AUTO_PAGES; pageIndex++) {
            if (interrupted()) return { aborted: true };
            syncQuestionConfigForCurrentPage();
            updateAllRelationVisibility();
            if (!getVisibleQuestionNodes().length) throw new Error('当前页面未识别到可填写题目');

            for (let pass = 0; pass < 8; pass++) {
                let changed = false;
                for (const node of getVisibleQuestionNodes()) {
                    if (interrupted()) return { aborted: true };
                    const id = extractQuestionId(node, 0);
                    if (filledIds.has(id) || !isRelationSatisfied(parseRelations(node))) continue;
                    const q = findConfigQuestionForNode(id, node);
                    if (!q || q.enabled === false) continue;
                    if (await fillQuestion(q, node)) {
                        if (interrupted()) return { aborted: true };
                        filledIds.add(id);
                        updateAllRelationVisibility();
                        await scaledDelay(200, 500);
                        changed = true;
                    }
                }
                if (!changed) break;
            }
            if (interrupted()) return { aborted: true };
            updateAllRelationVisibility();
            checkPageAnswers(filledIds);
            const action = await advanceSurvey(getPageStateSignature(), epoch);
            if (interrupted()) return { aborted: true };
            if (action === 'next') continue;
            if (action === 'stalled') throw new Error('检测到下一页按钮，但页面未成功翻页');
            if (action !== 'submit') throw new Error('未找到下一页或提交按钮');
            if (stopBeforeSubmit) return { submitted: false, readyToSubmit: true };

            await scaledDelay(800, 1500);
            if (interrupted() || !isAutomationStillActive()) return { aborted: true };
            checkPageAnswers(filledIds);
            const result = await submitSurvey(epoch);
            if (interrupted() || result.reason === 'interrupted') return { aborted: true };
            if (result.ok) return { submitted: true };
            if (result.verificationFailed && noteVerificationFailure()) return { riskControlled: true };
            throw new Error(result.verificationFailed ? '提交未确认成功，请检查页面提示' : '未找到提交按钮');
        }
        throw new Error('已达到自动翻页上限，请检查是否卡在分页或验证环节');
    }

    async function fillQuestion(question, node) {
        switch (question.type) {
            case 'radio':
            case 'dropdown':
            case 'rating': {
                const index = pickOptionIndexForQuestion(question);
                const selected = clickOption(node, index, question.type, question);
                if (isCountMode() && selected) {
                    consumeFlatQuota(question.id, index);
                }
                updateAllRelationVisibility();
                return selected;
            }
            case 'checkbox': {
                const indices = pickCheckboxIndicesForQuestion(question);
                const target = new Set(indices);
                if (target.size < Math.max(1, question.minSelections || 0) ||
                    (question.maxSelections && target.size > question.maxSelections)) return false;
                const options = getChoiceElements(node, 'checkbox');
                for (const [index, option] of options.entries()) {
                    if (target.has(index) || !isChoiceSelected(option, 'checkbox')) continue;
                    const trigger = option.querySelector('.label, .jqcheck, input[type="checkbox"]') || option;
                    trigger.click();
                    if (isChoiceSelected(option, 'checkbox') && trigger !== option) option.click();
                    if (isChoiceSelected(option, 'checkbox')) {
                        const input = option.querySelector('input[type="checkbox"]');
                        if (input && input !== trigger) input.click();
                    }
                    if (isChoiceSelected(option, 'checkbox')) return false;
                }
                if (!indices.every(index => clickOption(node, index, question.type, question))) return false;
                const actual = getChoiceElements(node, 'checkbox');
                if (actual.length !== options.length ||
                    actual.some((option, index) => isChoiceSelected(option, 'checkbox') !== target.has(index))) return false;
                if (isCountMode()) indices.forEach(index => consumeFlatQuota(question.id, index));
                updateAllRelationVisibility();
                return true;
            }
            case 'text': {
                // fillText 内部会查询可见输入框并按索引错开取值。
                // 没有可见输入框时视为填写失败。
                return fillText(node, question.content, question);
            }
            case 'slide':
                return fillSlide(node, question.minScore, question.maxScore);
            case 'matrix':
                return fillMatrix(node, question);
            case 'location':
                return await fillLocation(node);
            case 'sorting':
                return await fillSorting(node);
            case 'proportion':
                return fillProportion(node, question);
            case 'gapfill':
                return fillGapfill(node, question);
            default:
                return false;
        }
    }

    // 找到当前激活（可见且 z-index 最高）的 layui-layer 作为地区选择弹层根。
    // 不能 fallback 到 document，否则多地区题或页面残留弹层时会点错对象。
    function getActiveCityLayerRoot(node) {
        const layers = Array.from(document.querySelectorAll('.layui-layer, .ui-dialog'));
        let best = null;
        let bestZ = -Infinity;
        for (const layer of layers) {
            if (!isElementVisible(layer)) {
                continue;
            }
            // 优先选含省份/城市容器的弹层，避免拿到无关 dialog
            const hasCity = layer.querySelector('.city-container, .divProvince, [id^=select2-province]');
            if (!hasCity) {
                continue;
            }
            const z = Number(window.getComputedStyle(layer).zIndex) || 0;
            if (z > bestZ) {
                bestZ = z;
                best = layer;
            }
        }
        return best || node;
    }

    async function fillLocation(node) {
        const trigger = node.querySelector('.city-container, .divProvince, .ui-select, textarea, input[type="text"]');
        if (!trigger) {
            return false;
        }
        trigger.click();
        await scaledDelay(700, 1200);

        const layerRoot = getActiveCityLayerRoot(node);

        const clickAndPick = async (selector) => {
            const btn = layerRoot.querySelector(selector);
            if (!btn) {
                return false;
            }
            btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
            await scaledDelay(350, 700);
            // select2 可能将下拉选项 append 到 document.body，先从弹层内查，兜底全局查
            let optionContainer = layerRoot.querySelector('[id$=-results]');
            if (!optionContainer || !optionContainer.querySelectorAll('li:not(:first-child)').length) {
                optionContainer = document.querySelector('[id$=-results]');
            }
            const options = optionContainer ? Array.from(optionContainer.querySelectorAll('li:not(:first-child)')).filter((li) => cleanText(li.textContent)) : [];
            if (!options.length) {
                return false;
            }
            const randomOpt = options[Math.floor(Math.random() * options.length)];
            randomOpt.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
            await scaledDelay(350, 700);
            return true;
        };

        const hasProvince = await clickAndPick('.divProvince, [id^=select2-province]');
        if (hasProvince) {
            await clickAndPick('.divCity, [id^=select2-city]');
            await clickAndPick('.divArea, [id^=select2-area]');
            const saveBtn = layerRoot.querySelector('.layer_save_btn a, .save_btn');
            if (saveBtn) {
                saveBtn.click();
            }
        }
        return hasProvince;
    }

    function fisherYatesShuffle(list) {
        const result = list.slice();
        for (let i = result.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = result[i];
            result[i] = result[j];
            result[j] = tmp;
        }
        return result;
    }

    function getSortingList(node) {
        return node.querySelector('.ui-controlgroup, .reorder-list, .ui-sortable') || node;
    }

    function getSortingItems(node) {
        const list = getSortingList(node);
        const items = list.querySelectorAll('li.ui-li-static, li.reorder-item, li.ui-sortable-handle, .reorder-item');
        return Array.from(items)
            .filter((item) => isElementVisible(item) && cleanText(item.textContent));
    }

    function isSortingItemChecked(item) {
        return String(item.getAttribute('check') || '') === '1' || item.classList.contains('check');
    }

    function readSortingRank(item) {
        const span = item.querySelector('.sortnum');
        const rank = span ? Number(cleanText(span.textContent)) || 0 : 0;
        if (rank) {
            return rank;
        }
        const attrRank = Number(item.getAttribute('data-sort-index') || item.getAttribute('data-rank'));
        return Number.isFinite(attrRank) && attrRank > 0 ? attrRank : 0;
    }

    function readSortingValue(item) {
        const input = item.querySelector('input[type="hidden"]') || item.querySelector('input');
        return input ? String(input.value) : '';
    }

    // 排序题的选中标记、排序位都在 li 上，撤选必须走页面运行时的 sortClear
    function clearSortingItems(node, items) {
        items.forEach((item) => {
            if (!isSortingItemChecked(item) && !readSortingRank(item)) {
                return;
            }
            if (typeof window.sortClear === 'function') {
                try {
                    window.sortClear(item);
                    return;
                } catch (error) {
                    // 页面运行时函数异常时回落到手工清理
                }
            }
            const span = item.querySelector('.sortnum');
            if (span) {
                span.textContent = '';
                span.classList.remove('sortnum-sel');
            }
            item.removeAttribute('check');
            item.classList.remove('check');
            item.removeAttribute('data-sort-index');
            item.removeAttribute('data-rank');
            const marker = item.querySelector('.aftercheck');
            if (marker) {
                marker.remove();
            }
        });
        if (typeof window.sortRestore === 'function' && typeof window.jQuery === 'function') {
            try {
                window.sortRestore(window.jQuery(node));
            } catch (error) {
                // 恢复原始顺序失败不影响后续点击
            }
        }
    }

    // 页面用全局 window.moveanimate 标记排序动画，动画期间对选项的点击会被直接忽略。
    // 这里必须自带轮询：waitForCondition 在自动化被中断时会立刻返回，动画没结束就继续点下一项，
    // 后面的点击会被页面直接丢弃。
    async function waitSortingSettle() {
        const deadline = Date.now() + 1600;
        while (window.moveanimate && Date.now() < deadline) {
            await sleep(40);
        }
        await sleep(60);
    }

    // 排序题靠真实点击选中：首次点击写入排序位，再次点击取消选中，因此重试次数必须保守
    function applySortingItemState(item, rank) {
        const span = item.querySelector('.sortnum');
        if (span && !readSortingRank(item)) {
            span.textContent = String(rank);
            span.classList.add('sortnum-sel');
        }
        item.setAttribute('check', '1');
        item.classList.add('check');
        if (span) {
            span.classList.add('sortnum-sel');
        }
        if (!item.querySelector('.aftercheck')) {
            const marker = document.createElement('div');
            marker.className = 'aftercheck';
            item.appendChild(marker);
        }
        const list = item.parentElement;
        if (list && list.classList.contains('ui-controlgroup')) {
            const selectedItems = Array.from(list.querySelectorAll('li.ui-li-static.check, li.reorder-item.check'));
            selectedItems.sort((left, right) => readSortingRank(left) - readSortingRank(right));
            selectedItems.forEach((selectedItem, index) => {
                const selectedSpan = selectedItem.querySelector('.sortnum');
                if (selectedSpan) {
                    selectedSpan.textContent = String(index + 1);
                    selectedSpan.classList.add('sortnum-sel');
                }
            });
        }
    }

    async function clickSortingItem(item, rank) {
        for (let attempt = 0; attempt < 2; attempt++) {
            if (isSortingItemChecked(item)) {
                if (!readSortingRank(item)) {
                    applySortingItemState(item, rank);
                }
                if (typeof window.sortEvt === 'function' && typeof window.jQuery === 'function') {
                    try {
                        window.sortEvt(window.jQuery(getSortingList(item)), item, { preventDefault() {} });
                    } catch (error) {
                        logWarning('同步排序题内部答案失败', error);
                    }
                }
                return true;
            }
            // 问卷星的 type=11 监听 li 的委托 click；优先点击 li，避免空的 sortnum
            // span 或隐藏 input 成为事件目标后被页面脚本忽略。
            item.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
            item.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
            item.click();
            await waitSortingSettle();
        }
        if (isSortingItemChecked(item)) {
            if (!readSortingRank(item)) {
                applySortingItemState(item, rank);
            }
            return true;
        }

        // 某些新版页面只在 jQuery 委托事件中处理排序点击。
        if (typeof window.jQuery === 'function') {
            try {
                window.jQuery(item).trigger('click');
                await waitSortingSettle();
            } catch (error) {
                logWarning('触发排序题 jQuery 点击失败', error);
            }
        }
        if (!isSortingItemChecked(item)) {
            applySortingItemState(item, rank);
        } else if (!readSortingRank(item)) {
            applySortingItemState(item, rank);
        }
        if (typeof window.sortEvt === 'function' && typeof window.jQuery === 'function') {
            try {
                window.sortEvt(window.jQuery(getSortingList(item)), item, {
                    preventDefault() {}
                });
            } catch (error) {
                logWarning('同步排序题内部答案失败', error);
            }
        }
        return isSortingItemChecked(item) && readSortingRank(item) > 0;
    }

    function readSortingLimits(node, optionCount) {
        const minValue = Number(node.getAttribute('minvalue')) || 0;
        const maxValue = Number(node.getAttribute('maxvalue')) || 0;
        const minCount = Math.min(Math.max(minValue > 0 ? minValue : node.getAttribute('req') === '1' ? 1 : 0, 0), optionCount);
        const maxCount = maxValue > 0 ? Math.min(maxValue, optionCount) : optionCount;
        return {
            minCount,
            maxCount: Math.max(minCount, maxCount),
        };
    }

    function hasSortingRank(item) {
        return isSortingItemChecked(item) && readSortingRank(item) > 0;
    }

    async function fillSorting(node) {
        const items = getSortingItems(node);
        if (!items.length) {
            return false;
        }

        clearSortingItems(node, items);
        await waitSortingSettle();

        const { minCount, maxCount } = readSortingLimits(node, items.length);
        const upperBound = Math.max(1, Math.min(maxCount, items.length));
        const targetCount = upperBound >= items.length
            ? items.length
            : Math.min(Math.max(randomInt(Math.max(minCount, 1), upperBound), 1), items.length);

        let selected = 0;
        // 进入本题时若已处于中断态，说明调用来自预览/填到提交前这类非自动化入口，
        // 不能据此放弃排序；只有本题进行中新出现的中断才需要立刻收手。
        const interruptedAtEntry = isAutomationInterrupted();
        for (const item of fisherYatesShuffle(items).slice(0, targetCount)) {
            if (!interruptedAtEntry && isAutomationInterrupted()) {
                return selected > 0;
            }
            if (await clickSortingItem(item, selected + 1)) {
                selected += 1;
            }
            await scaledDelay(120, 260);
        }

        if (selected < minCount || !selected) {
            return false;
        }

        // 问卷星校验依赖每个已选 li 的排序位；仅检查隐藏值会误把未真正选中的题当成成功。
        const rankedItems = items
            .slice()
            .filter(hasSortingRank)
            .sort((a, b) => readSortingRank(a) - readSortingRank(b));
        if (rankedItems.length < minCount || rankedItems.length !== selected) {
            return false;
        }
        return rankedItems.map(readSortingValue).every((value) => value !== '');
    }

    function pickWeightedIndex(weights) {
        const list = Array.isArray(weights) ? weights : [];
        if (!list.length) {
            return 0;
        }
        const total = list.reduce((a, b) => a + Math.max(0, Number(b) || 0), 0);
        if (total <= 0) return Math.floor(Math.random() * list.length);
        let random = Math.random() * total;
        for (let i = 0; i < list.length; i++) {
            const weight = Math.max(0, Number(list[i]) || 0);
            if (random < weight) {
                return i;
            }
            random -= weight;
        }
        return list.length - 1;
    }

    function pickMultipleIndices(weights, minSelections, maxSelections, optionLabels) {
        const list = Array.isArray(weights) ? weights : [];
        const totalOptions = list.length;
        if (!totalOptions) {
            return [];
        }

        const minCount = Math.max(0, Math.min(Number(minSelections) || 0, totalOptions));
        const defaultMax = Math.min(totalOptions, Math.max(minCount || 1, Math.min(3, totalOptions)));
        const maxCount = Math.max(minCount, Math.min(Number(maxSelections) || defaultMax, totalOptions));
        // 权重为 0 表示「用户明确不想选它」。旧实现把每个权重抬成 Math.max(1, w)，
        // 等于把 0 变成 1，于是 [0,0,0,100] 选 2 项时零权重的选项照样被选中，
        // 用户配置彻底失效。这里只把负值/非数值归零，0 就保持 0：
        // 优先从正权重里抽，正权重不足以凑满 count 时才回落到零权重项。
        const pool = list.map((weight, index) => {
            const numeric = Number(weight);
            return {
                index,
                weight: Number.isFinite(numeric) && numeric > 0 ? numeric : 0
            };
        }).filter(item => minCount < 2 || !isExclusiveOptionLabel(optionLabels?.[item.index]));
        if (pool.length < minCount) return [];
        const positiveCount = pool.filter((item) => item.weight > 0).length;

        // 数量上限不能凭空凑数：卷面没写项数（minvalue/maxvalue 都没配，例如第 30 题）
        // 时 maxCount 会退化成硬编码的 3，只给一个选项配了权重也会在零权重项里凑到 2~3 项，
        // 配置等于失效。所以随机上限用正权重项数封顶。
        // 但 minCount 是卷面硬要求（问卷星会校验「至少选 N 项」），不能封顶：
        // 用户明确要求选 2 项、只给 1 项配了权重时，必须回落到零权重项补齐，否则提交会被拦。
        const positiveCap = positiveCount > 0 ? positiveCount : totalOptions;
        const cappedMax = Math.max(minCount, Math.min(maxCount, positiveCap));
        const randomMin = Math.min(minCount, cappedMax) || Math.min(1, cappedMax);
        const count = randomMin >= cappedMax ? randomMin : randomInt(randomMin, cappedMax);
        const results = [];

        while (results.length < count && pool.length > 0) {
            const positive = pool.filter((item) => item.weight > 0);
            const candidates = positive.length ? positive : pool;
            const total = candidates.reduce((sum, item) => sum + item.weight, 0);
            let selectedIndex = 0;
            if (total > 0) {
                let random = Math.random() * total;
                for (let i = 0; i < candidates.length; i++) {
                    random -= candidates[i].weight;
                    if (random < 0) {
                        selectedIndex = i;
                        break;
                    }
                    selectedIndex = i;
                }
            } else {
                // 候选全是零权重：均等随机，至少能凑够最少选择数。
                selectedIndex = randomInt(0, candidates.length - 1);
            }
            const pick = candidates[selectedIndex];
            results.push(pick.index);
            const removeAt = pool.indexOf(pick);
            if (removeAt >= 0) {
                pool.splice(removeAt, 1);
            }
        }

        // 排他项（无 / 拒绝回答）与具体项不能共存，否则产出自相矛盾的答卷。
        return resolveExclusiveIndices(results, optionLabels || list.map(() => ''));
    }

    const usedTextAnswers = new Map();
    function clearUsedTextAnswers() {
        usedTextAnswers.clear();
    }
    function pickRandomText(texts, question, textIndex) {
        const source = Array.isArray(texts) && texts.length ? texts : DEFAULT_TEXT_LIBRARY;
        const key = String(question && question.id || 'default');
        const used = usedTextAnswers.get(key) || new Set();
        let candidates = source.filter((value) => !used.has(value));
        if (!candidates.length) {
            used.clear();
            candidates = source.slice();
        }
        let selected;
        if (typeof textIndex === 'number' && textIndex > 0 && candidates.length > 1) {
            // 后续文本框按索引错开取值，避免同题多个文本框填入相同内容。
            const offset = textIndex % candidates.length;
            selected = candidates[offset] || candidates[0] || '';
        } else {
            // 首框或单项输入：随机取（已去重）
            selected = candidates[Math.floor(Math.random() * candidates.length)] || '';
        }
        used.add(selected);
        usedTextAnswers.set(key, used);
        return String(selected)
            .replace(/\{序号\}/g, String((getAutomationProgress() || {}).current || 1))
            .replace(/\{随机数\}/g, String(randomInt(100, 999)));
    }

    function randomInt(min, max) {
        return min + Math.floor(Math.random() * (max - min + 1));
    }

    // 元素是否可见。判据：未被 hidden 属性隐藏、计算样式非 none/hidden/透明、且有实际布局盒。
    // 这是全脚本唯一的可见性判定实现（此前 isNodeVisible / isElementVisible 两份完全相同的副本）。
    function isElementVisible(element) {
        if (!(element instanceof HTMLElement)) {
            return false;
        }
        if (element.hasAttribute('hidden')) {
            return false;
        }
        const style = window.getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
            return false;
        }
        return element.getClientRects().length > 0;
    }

    // 别名：历史调用点统一用 isNodeVisible，保留以维持既有可读性。
    const isNodeVisible = isElementVisible;

    function getVisibleQuestionNodes() {
        return findQuestionNodes().filter(isNodeVisible);
    }

    function getButtonText(button) {
        if (!(button instanceof HTMLElement)) {
            return '';
        }
        return cleanText(button.textContent || button.value || button.getAttribute('aria-label') || '');
    }

    function getVisibleActionButtons() {
        return Array.from(document.querySelectorAll(
            '#divNext, #ctlNext, #divStart, #submit_button, .submitbutton, .btn-submit, .nextbutton, .prevbutton, a.button, .button, button, input[type="button"], input[type="submit"], [onclick*="next"], [onclick*="Next"], [onclick*="page"], [onclick*="Page"], [id*="Next"], [id*="next"], #slideChunk, #CoverStartGroup'
        )).filter((button) => {
            return isNodeVisible(button)
                && !button.closest(`#${PANEL_ID}`)
                && !button.closest('.wjx-progress-modal')
                && !button.closest('.wjx-toast');
        });
    }

    // 封面页（有卷首说明/图片的问卷）的「开始作答」入口。
    // 它不是 a/button/input，而是 #CoverStartGroup 里的 #slideChunk，
    // 点击事件由 coverEffect_new.js 通过 jQuery 委托绑定，因此必须原生点它本身。
    function getVisibleCoverEntry() {
        const candidates = ['#slideChunk', '#CoverStartGroup', '.slideChunkWord'];
        for (const selector of candidates) {
            const element = document.querySelector(selector);
            if (element && isNodeVisible(element)) {
                return element;
            }
        }
        return null;
    }

    function isNextButtonText(text) {
        return /\u4e0b\u4e00\u9875|\u4e0b\u4e00\u6b65|\u4e0b\u4e00\u9898|\u7ee7\u7eed|next|continue|>/i.test(text);
    }

    function isStartButtonText(text) {
        return /\u5f00\u59cb|\u8fdb\u5165|\u7ee7\u7eed|\u53c2\u4e0e|\u9a6c\u4e0a|\u7acb\u5373/.test(text);
    }

    function isSubmitButtonText(text) {
        return /\u63d0\u4ea4|\u4ea4\u5377|\u5b8c\u6210|\u53d1\u9001/.test(text);
    }

    function getElementOnclickText(element) {
        return String(element && element.getAttribute && element.getAttribute('onclick') || '');
    }

    function getCoverStartButton() {
        // 封面入口优先：有它时页面上的 #divNext/#ctlNext 往往还在 DOM 里但不可见，
        // 直接返回封面入口，避免误判成「没有开始按钮」。
        const coverEntry = getVisibleCoverEntry();
        if (coverEntry) {
            return coverEntry;
        }
        return getVisibleActionButtons().find((button) => {
            const text = getButtonText(button);
            if (isSubmitControl(button)) return false;
            if (button.matches('#divStart')) {
                return true;
            }
            if (button.matches('#ctlNext, #divNext') && (isStartButtonText(text) || isNextButtonText(text))) {
                return true;
            }
            return isStartButtonText(text);
        }) || null;
    }

    function isSubmitControl(button) {
        return !!button && (!!button.closest('#submit_button, .submitbutton, .btn-submit, [type="submit"], #divSubmit') ||
            isSubmitButtonText(getButtonText(button)) ||
            (button.id === 'ctlNext' && !isNextButtonText(getButtonText(button))));
    }

    function getNextPageButton() {
        const exact = document.querySelector('#divNext');
        if (exact && isNodeVisible(exact) && !isSubmitControl(exact) && !isSubmitControl(resolveActionTarget(exact))) {
            return resolveActionTarget(exact);
        }
        return getVisibleActionButtons().find((button) => {
            if (isSubmitControl(button) || isSubmitControl(resolveActionTarget(button))) return false;
            return isNextButtonText(getButtonText(button)) || /next/i.test(getElementOnclickText(button)) ||
                /next/i.test(button.id || '');
        }) || null;
    }

    function getSubmitButton() {
        const candidates = getVisibleActionButtons();
        const exact = candidates.find(button =>
            button.matches('#ctlNext, #submit_button, .submitbutton, .btn-submit') && isSubmitControl(button));
        if (exact) return resolveActionTarget(exact);
        return candidates.find(button => isSubmitButtonText(getButtonText(button)) || button.matches('[type="submit"]')) || null;
    }

    function getPageStateSignature() {
        const fieldsets = Array.from(document.querySelectorAll('fieldset.fieldset, [pg]'))
            .filter(isNodeVisible)
            .map((node) => `${node.id || ''}:${node.getAttribute('pg') || ''}`)
            .join(',');
        const questionIds = getVisibleQuestionNodes().map((node) => extractQuestionId(node, 0)).join(',');
        const nativePage = typeof window.cur_page === 'number' ? String(window.cur_page) : '';
        return `${nativePage}|${fieldsets}|${questionIds}|${getNextPageButton() ? 'N' : ''}${getSubmitButton() ? 'S' : ''}`;
    }

    async function waitForNextPage(previousSignature) {
        const start = Date.now();
        const previousNodeCount = getVisibleQuestionNodes().length;
        while (Date.now() - start < 8000) {
            if (isAutomationInterrupted()) {
                return false;
            }
            await sleep(250);
            updateAllRelationVisibility();
            const currentNodes = getVisibleQuestionNodes();
            const currentSignature = getPageStateSignature();
            if (currentSignature && currentSignature !== previousSignature) {
                return true;
            }
            if (currentNodes.length && currentNodes.length !== previousNodeCount) {
                return true;
            }
            if (!getNextPageButton() && getSubmitButton()) {
                return true;
            }
        }
        return false;
    }

    async function waitForQuestionPage() {
        const start = Date.now();
        while (Date.now() - start < 8000) {
            await sleep(250);
            if (getVisibleQuestionNodes().length > 0) {
                return true;
            }
        }
        return false;
    }

    async function ensureSurveyStarted() {
        if (getVisibleQuestionNodes().length > 0) {
            return true;
        }
        const startButton = getCoverStartButton();
        if (!startButton) {
            return false;
        }
        clickActionButton(startButton);
        return waitForQuestionPage();
    }

    async function advanceSurvey(previousSignature, epoch) {
        const nextPageButton = getNextPageButton();
        if (nextPageButton) {
            clickActionButton(nextPageButton);
            let pageChanged = await waitForNextPage(previousSignature);
            if (epoch !== automationEpoch || isAutomationInterrupted()) return null;
            if (!pageChanged) {
                triggerNativeNextPage(nextPageButton);
                pageChanged = await waitForNextPage(previousSignature);
            }
            return pageChanged ? 'next' : 'stalled';
        }
        return getSubmitButton() ? 'submit' : null;
    }

    function resolveActionTarget(element) {
        if (!(element instanceof HTMLElement)) {
            return null;
        }
        if (element.matches('a, button, input, [onclick], [role="button"]')) {
            return element;
        }
        return Array.from(element.querySelectorAll('a, button, input, [onclick], [role="button"]'))
            .find((candidate) => isNodeVisible(candidate)) || element;
    }

    function clickActionButton(button, epoch = automationEpoch) {
        if (epoch !== automationEpoch || isAutomationInterrupted()) return false;
        const actionTarget = resolveActionTarget(button);
        if (!actionTarget) {
            return false;
        }
        try {
            actionTarget.scrollIntoView({ block: 'center', inline: 'center' });
        } catch (error) {
            logWarning('滚动到按钮失败', error);
        }
        const rect = actionTarget.getBoundingClientRect();
        const clientX = rect.left + rect.width / 2;
        const clientY = rect.top + rect.height / 2;
        const target = getEventTargetAt(clientX, clientY, actionTarget);
        dispatchMouseLikeEvent(target, 'pointerdown', clientX, clientY, { buttons: 1, pressure: 0.5 });
        dispatchMouseLikeEvent(target, 'mousedown', clientX, clientY, { buttons: 1 });
        dispatchTouchLikeEvent(target, 'touchstart', clientX, clientY);
        dispatchMouseLikeEvent(target, 'pointerup', clientX, clientY, { buttons: 0, pressure: 0 });
        dispatchMouseLikeEvent(target, 'mouseup', clientX, clientY, { buttons: 0 });
        dispatchTouchLikeEvent(target, 'touchend', clientX, clientY);
        if (epoch !== automationEpoch || isAutomationInterrupted()) return false;
        if (typeof actionTarget.click === 'function') {
            actionTarget.click();
        }
        return true;
    }

    function dispatchTouchLikeEvent(target, type, clientX, clientY) {
        if (!(target instanceof HTMLElement) || typeof TouchEvent === 'undefined') {
            return;
        }
        try {
            const touch = new Touch({ identifier: Date.now(), target, clientX, clientY, screenX: window.screenX + clientX, screenY: window.screenY + clientY });
            target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [touch], targetTouches: type === 'touchend' ? [] : [touch], changedTouches: [touch] }));
        } catch (error) {
            logWarning('派发触摸事件失败', error);
        }
    }

    function triggerNativeNextPage(button) {
        const actionTarget = resolveActionTarget(button) || button;
        const names = ['show_next_page', 'to_next_page', 'PDF_nextPage', 'nextPage', 'NextPage', 'showNextPage', 'goNextPage', 'jumpNextPage'];
        for (const name of names) {
            if (typeof window[name] === 'function') {
                try {
                    window[name](actionTarget);
                    return;
                } catch (error) {
                    try {
                        window[name]();
                        return;
                    } catch (innerError) {
                        logWarning(`调用原生翻页函数 ${name} 失败`, innerError);
                    }
                }
            }
        }
        // 优先调用元素本身的 onclick 属性（浏览器解析 onclick 字符串生成的函数），
        // 避免 new Function(...) 走 eval 路径引入注入面。
        if (typeof actionTarget.onclick === 'function') {
            try {
                actionTarget.onclick.call(actionTarget, new MouseEvent('click', { bubbles: true, cancelable: true }));
            } catch (error) {
                logWarning('调用 onclick 属性翻页失败', error);
            }
        }
    }

    function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    // 快速档只压缩「等待」，不能把操作密度一起压掉。
    // 实测：原 fast=0.68 会把提交前的 800~1500ms 压到 540~1020ms，
    // 问卷星人机验证直接判定为机器操作并拦下（同一问卷正常/慢速都能过）。
    // 现在把系数放宽到 0.85，并对快速档做双边约束：
    //   不低于下限（提交前 1300ms / 其它操作 220ms）—— 避免被判定为机器；
    //   不高于正常档的等待时长 —— 保持「快速」语义，绝不比正常档慢。
    const SPEED_FACTORS = { slow: 1.45, normal: 1, fast: 0.85 };
    const FAST_MIN_SUBMIT_DELAY_MS = 1300;
    const FAST_MIN_ACTION_DELAY_MS = 220;

    function getSpeedFactor() {
        const profile = State.config.speedProfile;
        return Object.prototype.hasOwnProperty.call(SPEED_FACTORS, profile)
            ? SPEED_FACTORS[profile]
            : 1;
    }

    function scaledDelay(min, max) {
        const factor = getSpeedFactor();
        const base = min + Math.random() * (max - min);
        if (factor >= 1) {
            return sleep(base * factor);
        }
        const floor = min >= 800 ? FAST_MIN_SUBMIT_DELAY_MS : FAST_MIN_ACTION_DELAY_MS;
        return sleep(Math.min(Math.max(base * factor, floor), base));
    }

    function getChoiceElements(node, type) {
        if (type === 'dropdown') return getDropdownOptions(node.querySelector('select'));
        const controlGroup = node.querySelector('.ui-controlgroup');
        if (type === 'checkbox' && controlGroup) {
            const directOptions = Array.from(controlGroup.children).filter((item) => item.matches('.ui-checkbox, li, .option-item'));
            if (directOptions.length) {
                return directOptions;
            }
        }
        if ((type === 'radio' || type === 'rating') && controlGroup) {
            const directOptions = Array.from(controlGroup.children).filter((item) => item.matches('.ui-radio, li, .option-item'));
            if (directOptions.length) {
                return directOptions;
            }
        }
        if (type === 'checkbox') {
            const options = Array.from(node.querySelectorAll('.ui-controlgroup .ui-checkbox, .ulradiocheck > li, .wjx-options li, .option-item'));
            return options.length ? options : Array.from(node.querySelectorAll('input[type="checkbox"]'));
        }
        if (type === 'radio' || type === 'rating') {
            const options = Array.from(node.querySelectorAll('.ui-controlgroup .ui-radio, .ulradiocheck > li, .wjx-options li, .scale-div li, .rating-star, .onscore, .starlevel, .option-item'));
            return options.length ? options : Array.from(node.querySelectorAll('input[type="radio"]'));
        }
        return [];
    }

    function isChoiceSelected(option, type) {
        if (!option) {
            return false;
        }
        const inputSelector = type === 'checkbox' ? 'input[type="checkbox"]' : 'input[type="radio"]';
        const input = option.matches(inputSelector) ? option : option.querySelector(inputSelector);
        if (input) {
            return !!input.checked;
        }
        return option.classList.contains('checked') ||
            option.classList.contains('active') ||
            option.classList.contains('on') ||
            option.classList.contains('rate-on') ||
            option.querySelector('.jqchecked, .checked, .active, .rate-on, a.checked, a.jqchecked') !== null;
    }

    function clickChoiceElement(option, type, optionFill) {
        if (!option) {
            return false;
        }

        const ratingTarget = type === 'rating'
            ? (option.matches('a[val], [dval], .rate-off, .rate-on, .rating-star, .onscore, .starlevel')
                ? option
                : option.querySelector('a[val], [dval], .rate-off, .rate-on, .rating-star, .onscore, .starlevel'))
            : null;
        const targets = [
            ratingTarget,
            option,
            option.querySelector('.label'),
            option.querySelector('.jqcheck, .jqradio, a.jqcheck, a.jqradio'),
            option.querySelector('label'),
            option.querySelector('input')
        ].filter(Boolean);

        for (const target of targets) {
            ['mousedown', 'mouseup'].forEach((eventName) => {
                target.dispatchEvent(new MouseEvent(eventName, { bubbles: true, cancelable: true }));
            });
            if (typeof target.click === 'function') {
                target.click();
            }
            if (isChoiceSelected(option, type)) {
                break;
            }
        }

        // 选项内嵌填空（问卷星的「（请填写）xx」复合题）：
        // 结构是 .ui-radio > .ui-text(display:none) > input.OtherRadioText，
        // 点击选项后由页面脚本把 .ui-text 显示出来，输入框才是可写状态。
        // 旧逻辑写死 '其他' 且不看题目是否要求，等于把所有复合题都填成「其他」。
        if (optionFill && optionFill.enabled !== false) {
            // 内嵌框写不进去时不能静默：该选项会被问卷星判成「未作答」，
            // 整个批次卡在这一题上，而面板看起来一切正常。
            if (!fillInlineOptionInput(option, optionFill.value)) {
                logWarning('选项内嵌填空写入失败', {
                    option: (option.textContent || '').trim().slice(0, 40),
                    value: optionFill.value
                });
            }
        }
        return isChoiceSelected(option, type);
    }

    // 写入某个选项内嵌的填空框。value 为空时不做任何事（避免给非复合选项塞值）。
    function fillInlineOptionInput(option, value) {
        if (!option) {
            return false;
        }
        const text = String(value == null ? '' : value).trim();
        if (!text) {
            return false;
        }
        const input = option.querySelector('input.OtherText, input.OtherRadioText, .OtherText, .OtherRadioText, .ui-text input[type="text"], .ui-text input[type="tel"]');
        if (!input) {
            return false;
        }

        // 先确保承载它的面板可见：点选项通常已触发显示，但 jQuery 动画/延时兜底一次。
        const wrapper = input.closest('.ui-text') || input.parentElement;
        if (wrapper && window.getComputedStyle(wrapper).display === 'none') {
            wrapper.style.display = 'block';
        }

        // 问卷星给内嵌填空绑的是 "blur keyup"（见 jqmobo2.js：
        // $("input.OtherRadioText",l).bind("blur keyup", e => otherTextEvent(this,l);
        // "blur"==e.type && saveAnswer(...))）；keyup 触发 otherTextEvent 把值同步进
        // 选项对象，blur 才真正走 saveAnswer。只派发 input/change 会得到
        // 「输入框有字、答案表里没有」的假填写，提交时仍被判未作答。
        writeTextInput(input, text);
        return input.value === text;
    }

    // 读取某个选项内嵌填空的当前值。
    function readInlineOptionInput(option) {
        if (!option) {
            return '';
        }
        const input = option.querySelector('input.OtherText, input.OtherRadioText, .OtherText, .OtherRadioText, .ui-text input[type="text"], .ui-text input[type="tel"]');
        return input ? String(input.value || '').trim() : '';
    }

    // 选项是否带内嵌填空（复合题判定）。
    function optionHasInlineInput(option) {
        if (!option) {
            return false;
        }
        return !!option.querySelector('input.OtherText, input.OtherRadioText, .OtherText, .OtherRadioText, .ui-text input[type="text"], .ui-text input[type="tel"]');
    }

    function clickOption(node, index, type, question) {
        if (!Number.isInteger(index) || index < 0) return false;
        if (type === 'dropdown') {
            const select = node.querySelector('select');
            const option = getDropdownOptions(select)[index];
            if (!option || select.disabled) return false;
            select.selectedIndex = option.index;
            select.dispatchEvent(new Event('change', { bubbles: true }));
            return select.selectedOptions[0] === option;
        }

        const options = getChoiceElements(node, type);
        if (options[index]) {
            const option = options[index];
            const optionFill = getOptionFillConfig(question, index, option);
            if (type === 'checkbox' && isChoiceSelected(option, type)) {
                return !optionFill?.enabled || fillInlineOptionInput(option, optionFill.value);
            }
            let selected = clickChoiceElement(option, type, optionFill);
            if (!isChoiceSelected(option, type)) {
                const fallback = option.querySelector(type === 'checkbox' ? 'input[type="checkbox"]' : 'input[type="radio"]');
                if (fallback && typeof fallback.click === 'function') {
                    fallback.click();
                    selected = isChoiceSelected(option, type);
                }
            }
            // 若选项带内嵌填空但首次点击后输入框才显示，这里再补一次写入。
            if (optionFill && optionFill.enabled !== false && !readInlineOptionInput(option)) {
                if (!fillInlineOptionInput(option, optionFill.value)) {
                    logWarning('选项内嵌填空补写失败', {
                        option: (option.textContent || '').trim().slice(0, 40),
                        value: optionFill.value
                    });
                }
            }
            if (optionFill?.enabled && readInlineOptionInput(option) !== optionFill.value) return false;
            return selected && isChoiceSelected(option, type);
        }
        return false;
    }

    // 取某个选项的「内嵌填空」配置。question.optionFills 与选项下标一一对应。
    // 返回 null 表示该选项没有内嵌框（普通选项）；返回 {enabled:false} 表示有框但用户明确留空。
    // 已配置的空值保留留空意图，只有未配置的输入框才生成建议值。
    function getOptionFillConfig(question, optionIndex, optionElement) {
        if (!optionElement || !optionHasInlineInput(optionElement)) {
            return null;
        }
        const entry = question && Array.isArray(question.optionFills) ? question.optionFills[optionIndex] : null;
        const value = String(entry && entry.value != null ? entry.value : '').trim();
        if (value) {
            return { enabled: true, value };
        }
        if (entry && (entry.enabled === false || entry.value != null)) {
            return { enabled: false, value: '' };
        }
        return { enabled: true, value: suggestInlineOptionValue(optionElement) };
    }

    // 多输入填空题：按「校验类型」派生内容，避免电话/邮箱/数字框被写入普通词库文本导致校验失败。
    // 旧实现只看 input type，导致 verify='数字' 的度数题（type 是 tel）被写成 11 位手机号。
    // 现在优先用 verify 判定，type 仅在没有 verify 时兜底。
    // 弹层选择类输入框（如问卷星的「多级下拉」，input[readonly] + onclick=openCityBox）：
    // 直接写 value 不生效——页面校验的是弹层内部的选中状态，硬写只会留下一个假值，
    // 提交时仍报「未作答」。这类题必须走弹层交互，当前未适配，故显式跳过并提示。
    function isPickerBasedInput(input) {
        if (!input) {
            return false;
        }
        const verify = String(input.getAttribute('verify') || '').trim();
        if (/多级下拉|下拉选择/.test(verify)) {
            return true;
        }
        // 只读且有弹层选择器的点击处理器（如 openCityBox），才是弹层选择题。
        const isReadonly = input.hasAttribute('readonly') || input.readOnly === true;
        const onclick = String(input.getAttribute('onclick') || '');
        return isReadonly && /openCityBox|showPicker|openSelect|layer\.open|selectBox/i.test(onclick);
    }

    function isNumberAllowed(input, value) {
        const numeric = Number(value);
        if (!String(value).trim() || !Number.isFinite(numeric)) return false;
        const min = readNumericBound(input, ['minword', 'min'], -Infinity);
        const max = readNumericBound(input, ['maxword', 'max'], Infinity);
        if (numeric < min || numeric > max) return false;
        if (/整数/.test(input.getAttribute('verify') || '') && !Number.isInteger(numeric)) return false;
        if (input.type !== 'number' || input.step === 'any') return true;
        const step = readNumericBound(input, ['step'], 1);
        const units = (numeric - (Number.isFinite(min) ? min : 0)) / step;
        return Math.abs(units - Math.round(units)) < 1e-8;
    }

    function generateInputValue(input, baseText) {
        const requirement = detectTextRequirement(input);
        // 候选项（用户配置的词库）优先：只要格式符合校验就直接使用，
        // 这样「11 / 12 / 13」这类用户明确指定的度数才会真正被填进去。
        if (baseText && isContentAllowedForRequirement(baseText, requirement) &&
            (requirement !== 'number' || isNumberAllowed(input, baseText))) {
            return String(baseText).trim();
        }
        const generated = generateValueForRequirement(requirement, input);
        if (requirement === 'number' && !isNumberAllowed(input, generated)) {
            const min = readNumericBound(input, ['minword', 'min'], 0);
            const max = readNumericBound(input, ['maxword', 'max'], min);
            return [min, max, Math.ceil(min)].filter(value => isNumberAllowed(input, value)).map(String)[0] || '';
        }
        if (generated) {
            return generated;
        }
        return baseText;
    }

    function fillText(node, content, question) {
        const inputs = Array.from(node.querySelectorAll('textarea, input[type="text"], input[type="tel"], input[type="email"], input[type="number"]'))
            .filter((input) => isElementVisible(input) && !input.classList.contains('OtherText') && !input.classList.contains('OtherRadioText'));
        if (!inputs.length) {
            return false;
        }
        // 弹层选择类输入框不写值：问卷星的「多级下拉」是 input[readonly] + onclick=openCityBox，
        // 页面校验读的是弹层内部的选中状态，硬写 value 只会留下一个假值，
        // 提交时照样报未作答，反而掩盖问题。这里跳过并由调用方按「未填写」处理。
        const writable = inputs.filter((input) => !isPickerBasedInput(input));
        if (!writable.length) {
            if (inputs.length) {
                logWarning('跳过弹层选择类填空题（如多级下拉），需手动选择', { count: inputs.length });
            }
            return false;
        }

        // 候选内容按校验类型预先过滤，过滤后为空则交给生成器（例如纯中文词库填到数字题）。
        const requirement = (question && question.textRequirement) || detectTextRequirement(node);
        const rawContent = Array.isArray(content) && content.length ? content : DEFAULT_TEXT_LIBRARY;
        const filteredContent = rawContent.filter((value) => isContentAllowedForRequirement(value, requirement));
        const usableContent = filteredContent.length ? filteredContent : rawContent;

        // 每个输入框都先取一个候选内容，再按该框自己的校验规则决定用候选还是生成值。
        // 这样 verify='数字' 的输入框会直接填用户配置的「11」，而不是凭空生成手机号。
        let textIndex = 0;
        return writable.every((input) => {
            const candidate = pickRandomText(usableContent, question, textIndex);
            textIndex += 1;
            const value = generateInputValue(input, candidate);
            if (!value) return false;
            writeTextInput(input, value);
            return input.value === String(value) && input.validity.valid &&
                (detectTextRequirement(input) !== 'number' || isNumberAllowed(input, input.value));
        }) && writable.length === inputs.length;
    }

    // 往填空题输入框写值。
    // 问卷星在 input 上绑定的是 "keyup blur click"（见 jqmobo2.js：g.on("keyup blur click", ... → verifyTxt + saveAnswer)），
    // 不收 input/change。只派发 input+change 的话：界面看着有值，但页面既没做校验、
    // 也没把答案存进答案表，提交时仍报「请输入正确的身份证号」/「请回答此题」。
    // 因此这里补齐 keyup 与 blur，让页面的校验与保存回调真正跑一遍。
    function writeTextInput(input, value) {
        input.focus({ preventScroll: true });
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        input.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'Unidentified' }));
        input.dispatchEvent(new Event('blur', { bubbles: false }));
        input.blur();
    }

    function fillSlide(node, minScore, maxScore) {
        const lower = clampScore(minScore, 1);
        const upper = Math.max(lower, clampScore(maxScore, 100));
        const input = node.querySelector('input[type="range"], input[type="hidden"], input[type="number"], input[type="text"][id^="q"], input[name^="q"]');
        if (!input) {
            return false;
        }
        const min = readNumericBound(input, ['min'], 0);
        const max = readNumericBound(input, ['max'], 100);
        const step = readNumericBound(input, ['step'], 1);
        if (min > max || step <= 0) return false;
        const low = Math.max(0, Math.ceil((lower - min) / step));
        const high = Math.floor((Math.min(upper, max) - min) / step);
        if (high < low) {
            const display = node.querySelector('.slider-value, .scale-value, .slider_num, .slider-value-text');
            if (display) display.textContent = input.value;
            return false;
        }
        const value = min + randomInt(low, high) * step;
        input.value = String(value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));

        const visibleDisplay = node.querySelector('.slider-value, .scale-value, .slider_num, .slider-value-text');
        if (visibleDisplay) {
            visibleDisplay.textContent = String(input.value);
        }
        return input.validity.valid && Number(input.value) >= lower && Number(input.value) <= upper;
    }

    // 取占比题真正可作答的输入框：带 issum 属性的滑动输入，
    // 没有该属性时退化为行内 input[type=text]（排除隐藏域）。
    function getProportionInputs(node) {
        if (!node) {
            return [];
        }
        const marked = Array.from(node.querySelectorAll('input[issum="1"]'));
        if (marked.length) {
            return marked;
        }
        return Array.from(node.querySelectorAll('input[type="text"], input[type="number"]'))
            .filter((input) => !input.classList.contains('OtherText'));
    }

    // 占比题：所有行的数值必须恰好合计等于题目上的 total，否则问卷星校验不过。
    // 先按配置权重分配，再把取整误差补到最大项，并同步 rangeslider 的视觉位置。
    // 填空组（gapfill，如「出生日期：__年__月__日」）填写。
    // 问卷星的联动链路是：span.textCont 的 blur 回调把 textContent 写回它的前一个
    // input.value，再 trigger 该 input 的 blur 触发 saveAnswer。
    // 所以必须 ① 写 textContent（页面显示）② 触发 textCont 的 blur（同步到 input）。
    // 直接写隐藏 input 的值不生效——用户看到空、提交也报未作答。
    function fillGapfill(node, question) {
        const spans = Array.from(node.querySelectorAll('.textEdit .textCont[contenteditable], .textCont[contenteditable]'));
        if (!spans.length) {
            return false;
        }
        const values = Array.isArray(question && question.gapValues) ? question.gapValues : [];
        let filled = 0;

        spans.forEach((span, index) => {
            const raw = values[index] != null && String(values[index]).trim()
                ? String(values[index]).trim()
                : suggestGapfillValue(readGapfillSlotLabel(span, index));
            if (!raw) {
                return;
            }

            // ① 写入可见内容。先放开 contenteditable，避免某些皮肤置为只读。
            span.setAttribute('contenteditable', 'true');
            span.textContent = raw;
            span.style.display = 'inline';
            span.style.width = 'auto';

            // 问卷星靠 initStyle 表示「空」，填了值要移除，否则样式上仍像未填
            const labelEl = span.closest && span.closest('.textEdit');
            if (labelEl) {
                labelEl.classList.remove('initStyle');
            }

            span.dispatchEvent(new Event('input', { bubbles: true }));
            span.dispatchEvent(new Event('keyup', { bubbles: true }));
            // ② 触发 blur，让页面的回调把 textContent 同步进隐藏 input
            span.dispatchEvent(new Event('blur', { bubbles: false }));
            span.dispatchEvent(new Event('blur', { bubbles: true }));

            // 兜底：若页面未绑定回调（或事件未生效），直接写隐藏 input 并通知校验
            const hiddenInput = findGapfillInput(span);
            if (hiddenInput && String(hiddenInput.value || '') !== raw) {
                hiddenInput.value = raw;
                hiddenInput.dispatchEvent(new Event('input', { bubbles: true }));
                hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
                hiddenInput.dispatchEvent(new Event('blur', { bubbles: true }));
            }

            const synced = hiddenInput ? String(hiddenInput.value || '') === raw : span.textContent.trim() === raw;
            if (synced) {
                filled += 1;
            } else {
                logWarning('填空组单格未同步成功', { index, raw, inputValue: hiddenInput && hiddenInput.value });
            }
        });

        return filled > 0;
    }

    // 找某个 contenteditable 空格对应的取值 input：
    // 结构是 input（可能包在 .ui-input-text 里）紧邻其后的 label.textEdit > span.textCont。
    function findGapfillInput(span) {
        const labelEl = span.closest && span.closest('.textEdit');
        if (!labelEl) {
            return null;
        }
        let node = labelEl.previousElementSibling;
        // 最多往前找两层（.ui-input-text 包裹层 + input 自身）
        for (let i = 0; i < 3 && node; i++) {
            if (node.tagName === 'INPUT') {
                return node;
            }
            const inner = node.querySelector && node.querySelector('input');
            if (inner) {
                return inner;
            }
            node = node.previousElementSibling;
        }
        return null;
    }

    function fillProportion(node, question) {
        const inputs = getProportionInputs(node);
        if (!inputs.length) {
            return false;
        }
        const total = readProportionTotal(node);
        const labels = Array.isArray(question && question.optionLabels) ? question.optionLabels : [];
        const weights = Array.isArray(question && question.weights) && question.weights.length === inputs.length
            ? question.weights
            : distributeRatiosToTotal(inputs.length, total);

        const values = allocateShares(weights, total);
        if (values.length !== inputs.length || total <= 0) return false;
        inputs.forEach((input, index) => {
            const value = String(values[index] || 0);
            input.value = value;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            syncProportionSliderVisual(input, value, total);
            if (labels[index] && !input.getAttribute('aria-label')) {
                input.setAttribute('aria-label', labels[index]);
            }
        });
        return inputs.every((input, index) => input.value !== '' && Number(input.value) === values[index]);
    }

    // rangeslider 由脚本单独渲染，改 input.value 不会自动移动手柄，
    // 这里按比例补一次视觉同步，避免用户看到输入值与滑块不一致。
    function syncProportionSliderVisual(input, value, total) {
        const wrapper = input.parentElement && input.parentElement.querySelector('.rangeslider');
        if (!wrapper) {
            return;
        }
        const numeric = Number(value);
        const percent = total > 0 ? Math.min(100, Math.max(0, (numeric / total) * 100)) : 0;
        const fill = wrapper.querySelector('.rangeslider__fill');
        const handle = wrapper.querySelector('.rangeslider__handle');
        if (fill) {
            fill.style.width = `${percent}%`;
        }
        if (handle) {
            handle.style.left = `${percent}%`;
            handle.setAttribute('data-value', String(numeric));
        }
    }

    // 取矩阵题真正可作答的数据行。
    // 有 rowindex 属性时直接用它；没有时才退化为 tbody tr，并排除表头行 trlabel
    // 与分组标题行 rowtitle —— 它们不是数据行，混进来会让 fillMatrix 误判失败。
    function getMatrixDataRows(scope) {
        if (!scope) {
            return [];
        }
        const indexed = Array.from(scope.querySelectorAll('tr[rowindex]'));
        if (indexed.length) {
            return indexed;
        }
        return Array.from(scope.querySelectorAll('tbody tr, tr')).filter((row) => {
            if (row.classList.contains('trlabel') || row.classList.contains('rowtitle')) {
                return false;
            }
            return row.querySelectorAll('td, th').length > 0;
        });
    }

    // 问卷星的数据行 rowindex 是 0 起的（Qw71Alf / desktop_page / mobile_page 三份真实存档
    // 里都是 0,1,2,...）。旧实现把它当 1 起做 `parsed - 1`，等于把所有行号整体前移一格：
    // 0 和 1 都映射到配额行 0，第 1、2 行共用同一行配额，最后一行永远用不到自己的配额。
    // 现在按整题的基准值换算：整题最小 rowindex 为 0 就是 0 起，为 1 就是 1 起。
    // 这样既修正了 0 起，也不会把历史 1 起页面（若存在）算错。
    function getMatrixRowIndexBase(rows) {
        const values = (rows || [])
            .map((row) => Number(row.getAttribute('rowindex')))
            .filter((value) => Number.isFinite(value));
        if (!values.length) {
            return 0;
        }
        return Math.min.apply(null, values) >= 1 ? 1 : 0;
    }

    function getMatrixQuotaRowIndex(row, fallbackIndex, base) {
        const offset = base === 1 ? 1 : 0;
        const raw = row.getAttribute('rowindex');
        if (raw !== null && raw !== '') {
            const parsed = Number(raw);
            if (Number.isFinite(parsed)) {
                return Math.max(0, Math.floor(parsed) - offset);
            }
        }
        return fallbackIndex;
    }

    function getMatrixRowOptions(row) {
        const directControls = Array.from(row.querySelectorAll('.ui-radio, .ui-checkbox, .jqRadio, .jqCheckbox'));
        if (directControls.length) {
            return directControls;
        }
        const rateAnchors = Array.from(row.querySelectorAll('a[dval], .rate-off, .rate-on, .rate-offlarge, .rate-onlarge'));
        if (rateAnchors.length) {
            return rateAnchors;
        }
        // 只有桌面版数据行才带标题列；手机版数据行第一格就是第一个选项，
        // 无条件 slice(1) 会吃掉首列并把整行选项右移一格。
        let cells = Array.from(row.querySelectorAll('td, th'));
        const firstCell = cells[0];
        const hasTitleCell = !!firstCell && (
            firstCell.matches('.scalerowtitletd') ||
            !!firstCell.querySelector('.scalerowtitletd, .rowtitlediv, .itemTitleSpan')
        );
        if (hasTitleCell) {
            cells = cells.slice(1);
        }
        return cells.filter((cell) =>
            cell.querySelector('input[type="radio"], input[type="checkbox"], .ui-radio, .ui-checkbox, a[dval], .rate-off, .rate-on') ||
            cleanText(cell.textContent)
        );
    }

    function isMatrixOptionSelected(option) {
        return isChoiceSelected(option, 'radio') || isChoiceSelected(option, 'checkbox') ||
            option.matches('.rate-onlarge, .rate-onchk, [aria-checked="true"]') ||
            !!option.querySelector('input:checked, .rate-onlarge, .rate-onchk, [aria-checked="true"]');
    }

    function fillMatrix(node, question) {
        const rows = getMatrixDataRows(node);
        const base = getMatrixRowIndexBase(rows);
        const selections = [];
        for (const [domIndex, row] of rows.entries()) {
            if (!isNodeVisible(row)) continue;
            const options = getMatrixRowOptions(row);
            if (!options.length) continue;
            const rowIndex = getMatrixQuotaRowIndex(row, domIndex, base);
            const index = pickMatrixRowIndex(question, rowIndex);
            const option = options[index];
            if (!option) return false;
            if (!isMatrixOptionSelected(option)) {
                if (option.matches('.ui-radio, .ui-checkbox, .jqRadio, .jqCheckbox')) {
                    clickChoiceElement(option, option.querySelector('input[type="checkbox"]') ? 'checkbox' : 'radio');
                } else {
                    const control = option.querySelector('a[dval], .rate-off, .rate-offlarge, input[type="radio"], input[type="checkbox"]');
                    (control || option).click();
                }
            }
            if (!isMatrixOptionSelected(option)) return false;
            selections.push({ rowIndex, index });
        }
        // 整题核对完再扣配额，某一行失败时重试不会重复消耗前几行。
        if (isCountMode()) {
            selections.forEach(({rowIndex, index}) => consumeMatrixQuota(question.id, rowIndex, index));
        }
        return selections.length > 0;
    }

    async function waitForCondition(checker, timeoutMs, intervalMs) {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
            // 自动化被用户停止后立即跳出轮询，避免“停不下来”
            if (isAutomationInterrupted()) {
                return checker();
            }
            if (checker()) {
                return true;
            }
            await sleep(intervalMs);
        }
        return false;
    }

    const SECURITY_DIALOG_POLL_MS = 40;
    const SECURITY_DIALOG_CONFIRM_DELAY_MIN_MS = 800;
    const SECURITY_DIALOG_CONFIRM_DELAY_MAX_MS = 2000;
    const SECURITY_DIALOG_POST_CLICK_MS = 350;

    function getSecurityCheckDialog() {
        const layers = document.querySelectorAll('.layui-layer-dialog');
        for (let i = 0; i < layers.length; i++) {
            const layer = layers[i];
            if (!isElementVisible(layer)) {
                continue;
            }
            const content = layer.querySelector('.layui-layer-content');
            if (content && /需要安全校验/.test(cleanText(content.textContent))) {
                return layer;
            }
        }
        return null;
    }

    function getSecurityCheckConfirmButton(layer) {
        const root = layer || getSecurityCheckDialog();
        if (!root) {
            return null;
        }
        const directBtn = root.querySelector('.layui-layer-btn0');
        if (directBtn && isElementVisible(directBtn)) {
            return directBtn;
        }
        return Array.from(root.querySelectorAll('.layui-layer-btn a, .layui-layer-btn button')).find((btn) => {
            return isElementVisible(btn) && /确认|确定|知道了/.test(getButtonText(btn));
        }) || null;
    }

    function clickConfirmFast(element) {
        if (!(element instanceof HTMLElement)) {
            return false;
        }
        const rect = element.getBoundingClientRect();
        const clientX = rect.left + rect.width / 2;
        const clientY = rect.top + rect.height / 2;
        dispatchMouseLikeEvent(element, 'pointerdown', clientX, clientY, { buttons: 1, pressure: 0.5 });
        dispatchMouseLikeEvent(element, 'mousedown', clientX, clientY, { buttons: 1 });
        dispatchMouseLikeEvent(element, 'pointerup', clientX, clientY, { buttons: 0, pressure: 0 });
        dispatchMouseLikeEvent(element, 'mouseup', clientX, clientY, { buttons: 0 });
        if (typeof element.click === 'function') {
            element.click();
        }
        return true;
    }

    function getAliyunCaptchaPopup() {
        const popup = document.querySelector('#aliyunCaptcha-window-popup');
        return popup && isElementVisible(popup) ? popup : null;
    }

    function getAliyunCaptchaCheckboxIcon() {
        const icon = document.querySelector('#aliyunCaptcha-checkbox-icon.aliyunCaptcha-checkbox-icon') ||
            document.getElementById('aliyunCaptcha-checkbox-icon');
        return icon && isElementVisible(icon) ? icon : null;
    }

    function randomFloat(min, max) {
        return min + Math.random() * (max - min);
    }

    function getRandomPointInElement(element, paddingRatio) {
        const ratio = Number.isFinite(paddingRatio) ? paddingRatio : 0.22;
        const rect = element.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
            return { clientX: rect.left, clientY: rect.top };
        }
        const padX = Math.min(rect.width * ratio, rect.width * 0.42);
        const padY = Math.min(rect.height * ratio, rect.height * 0.42);
        const minX = rect.left + padX;
        const maxX = Math.max(minX, rect.right - padX);
        const minY = rect.top + padY;
        const maxY = Math.max(minY, rect.bottom - padY);
        return {
            clientX: randomFloat(minX, maxX),
            clientY: randomFloat(minY, maxY)
        };
    }

    function buildPointerInit(clientX, clientY, extra) {
        return Object.assign({
            bubbles: true,
            cancelable: true,
            view: window,
            clientX,
            clientY,
            screenX: window.screenX + clientX,
            screenY: window.screenY + clientY,
            button: 0,
            buttons: 0,
            detail: 1,
            pointerId: 1,
            pointerType: 'mouse',
            isPrimary: true,
            width: 1,
            height: 1,
            pressure: 0.5
        }, extra || {});
    }

    function dispatchMouseLikeEvent(target, type, clientX, clientY, extra) {
        if (!(target instanceof HTMLElement)) {
            return;
        }
        const mouseInit = buildPointerInit(clientX, clientY, extra);
        if (type.startsWith('pointer') && typeof PointerEvent !== 'undefined') {
            const pointerInit = Object.assign({}, mouseInit, {
                pressure: type === 'pointerdown' ? 0.5 : 0
            });
            target.dispatchEvent(new PointerEvent(type, pointerInit));
        }
        if (/^mouse|click|dblclick$/.test(type)) {
            target.dispatchEvent(new MouseEvent(type, mouseInit));
        }
    }

    function getEventTargetAt(clientX, clientY, fallback) {
        const hit = document.elementFromPoint(clientX, clientY);
        return hit instanceof HTMLElement ? hit : fallback;
    }

    function collectEventTargets(hitTarget, rootElement) {
        const chain = [];
        let node = hitTarget;
        while (node instanceof HTMLElement) {
            chain.push(node);
            if (node === rootElement) {
                break;
            }
            node = node.parentElement;
        }
        if (rootElement instanceof HTMLElement && !chain.includes(rootElement)) {
            chain.push(rootElement);
        }
        return chain;
    }

    async function simulateMouseMovePath(endX, endY, startX, startY) {
        const steps = randomInt(10, 22);
        for (let i = 1; i <= steps; i++) {
            const progress = i / steps;
            const eased = progress * progress * (3 - 2 * progress);
            const clientX = startX + (endX - startX) * eased + randomFloat(-1.8, 1.8);
            const clientY = startY + (endY - startY) * eased + randomFloat(-1.8, 1.8);
            const target = getEventTargetAt(clientX, clientY, document.body);
            dispatchMouseLikeEvent(target, 'mousemove', clientX, clientY, { buttons: 0 });
            if (typeof PointerEvent !== 'undefined') {
                dispatchMouseLikeEvent(target, 'pointermove', clientX, clientY, { buttons: 0 });
            }
            await sleep(randomInt(14, 42));
        }
    }

    async function simulateHumanClick(element, options) {
        if (!(element instanceof HTMLElement)) {
            return false;
        }

        const settings = Object.assign({
            paddingRatio: 0.22,
            preDelay: [120, 380],
            hoverDelay: [60, 180],
            pressDelay: [55, 140],
            postDelay: [80, 200],
            approachDistance: [45, 110]
        }, options || {});

        await sleep(randomInt(settings.preDelay[0], settings.preDelay[1]));

        const point = getRandomPointInElement(element, settings.paddingRatio);
        const clientX = point.clientX;
        const clientY = point.clientY;
        const approach = settings.approachDistance;
        const startX = clientX + randomFloat(-approach[1], approach[1]);
        const startY = clientY + randomFloat(-approach[0], approach[0]);

        await simulateMouseMovePath(clientX, clientY, startX, startY);
        await sleep(randomInt(settings.hoverDelay[0], settings.hoverDelay[1]));

        const hitTarget = getEventTargetAt(clientX, clientY, element);
        const eventTargets = collectEventTargets(hitTarget, element);

        eventTargets.forEach((target) => {
            dispatchMouseLikeEvent(target, 'mouseover', clientX, clientY, { buttons: 0 });
            dispatchMouseLikeEvent(target, 'mouseenter', clientX, clientY, { buttons: 0 });
            if (typeof PointerEvent !== 'undefined') {
                dispatchMouseLikeEvent(target, 'pointerover', clientX, clientY, { buttons: 0 });
                dispatchMouseLikeEvent(target, 'pointerenter', clientX, clientY, { buttons: 0 });
            }
        });

        await sleep(randomInt(settings.pressDelay[0], settings.pressDelay[1]));

        const clickTarget = hitTarget.closest('#aliyunCaptcha-checkbox-icon, #aliyunCaptcha-checkbox-body, #aliyunCaptcha-checkbox-left, #aliyunCaptcha-checkbox-wrapper') || element;
        dispatchMouseLikeEvent(clickTarget, 'pointerdown', clientX, clientY, { buttons: 1, pressure: 0.5 });
        dispatchMouseLikeEvent(clickTarget, 'mousedown', clientX, clientY, { buttons: 1 });
        await sleep(randomInt(45, 125));
        dispatchMouseLikeEvent(clickTarget, 'pointerup', clientX, clientY, { buttons: 0, pressure: 0 });
        dispatchMouseLikeEvent(clickTarget, 'mouseup', clientX, clientY, { buttons: 0 });
        dispatchMouseLikeEvent(clickTarget, 'click', clientX, clientY, { buttons: 0 });

        await sleep(randomInt(settings.postDelay[0], settings.postDelay[1]));
        return true;
    }

    async function performAliyunCaptchaClick(timeoutMs) {
        const icon = getAliyunCaptchaCheckboxIcon() ||
            document.querySelector('#aliyunCaptcha-checkbox-body') ||
            document.querySelector('#aliyunCaptcha-checkbox-left');
        if (!icon) {
            return false;
        }

        await sleep(randomInt(450, 1100));
        await simulateHumanClick(icon, {
            paddingRatio: 0.18,
            preDelay: [180, 520],
            hoverDelay: [90, 240],
            pressDelay: [70, 160],
            postDelay: [120, 280],
            approachDistance: [55, 130]
        });
        await sleep(randomInt(600, 1200));

        const loading = document.querySelector('#aliyunCaptcha-loading');
        if (loading && isElementVisible(loading)) {
            await waitForCondition(() => {
                return !isElementVisible(loading) || !!document.querySelector('.aliyunCaptcha-checkbox-icon-checked');
            }, Math.min(timeoutMs, 12000), 400);
        }

        const popupGone = await waitForCondition(() => !getAliyunCaptchaPopup(), Math.min(timeoutMs, 15000), 400);
        return popupGone;
    }

    async function handleVerification(timeoutMs, epoch = automationEpoch) {
        const deadline = Date.now() + (timeoutMs || 12000);
        let handled = false;
        let securityConfirmed = false;
        let aliyunClicked = false;
        let sliderHandled = false;
        let idleSince = Date.now();

        while (Date.now() < deadline) {
            if (epoch !== automationEpoch || isAutomationInterrupted()) return false;
            let activeThisTick = false;

            if (!securityConfirmed) {
                const confirmBtn = getSecurityCheckConfirmButton(getSecurityCheckDialog());
                if (confirmBtn) {
                    await sleep(randomInt(SECURITY_DIALOG_CONFIRM_DELAY_MIN_MS, SECURITY_DIALOG_CONFIRM_DELAY_MAX_MS));
                    if (epoch !== automationEpoch || isAutomationInterrupted()) return false;
                    clickConfirmFast(confirmBtn);
                    await sleep(SECURITY_DIALOG_POST_CLICK_MS);
                    securityConfirmed = true;
                    handled = true;
                    activeThisTick = true;
                    idleSince = Date.now();
                }
            }

            if (!aliyunClicked && getAliyunCaptchaPopup()) {
                if (await performAliyunCaptchaClick(deadline - Date.now())) {
                    aliyunClicked = true;
                    handled = true;
                    activeThisTick = true;
                    idleSince = Date.now();
                }
            }

            if (!sliderHandled) {
                const rectMask = document.querySelector('#rectMask');
                if (rectMask && isElementVisible(rectMask)) {
                    rectMask.click();
                    await sleep(2000);
                    if (epoch !== automationEpoch || isAutomationInterrupted()) return false;
                    await simulateSlider();
                    // 只有当滑块弹层真的消失或出现成功标志才视为已处理，
                    // 否则下一轮 while 还能再次尝试拖动。
                    const sliderGone = !isElementVisible(rectMask) && !document.querySelector('#nc_1__scale_text > span, .nc_iconfont.btn_slide');
                    if (sliderGone) {
                        sliderHandled = true;
                    }
                    handled = true;
                    activeThisTick = true;
                    idleSince = Date.now();
                }
            }

            if (activeThisTick) {
                await sleep(SECURITY_DIALOG_POLL_MS);
                continue;
            }

            if (Date.now() - idleSince >= 1200) {
                break;
            }

            await sleep(SECURITY_DIALOG_POLL_MS);
        }

        return handled;
    }

    async function submitSurvey(epoch = automationEpoch) {
        const interrupted = () => epoch !== automationEpoch || !isAutomationStillActive();
        if (interrupted()) return { ok: false, reason: 'interrupted' };
        const submitBtn = getSubmitButton();
        if (!submitBtn) {
            return { ok: false, reason: 'no-submit-button' };
        }

        if (!recordPendingSubmission()) throw new Error('无法保存提交确认记录，已取消点击');
        clickActionButton(submitBtn, epoch);
        if (interrupted()) return { ok: false, reason: 'interrupted' };
        if (isCompletionPage()) return { ok: true };
        const verificationHandled = await handleVerification(undefined, epoch);
        if (interrupted()) return { ok: false, reason: 'interrupted' };

        if (verificationHandled) {
            const completedAfterVerification = await waitForCondition(() => isCompletionPage(), 1800, 250);
            if (!completedAfterVerification) {
                const retrySubmit = getSubmitButton();
                if (retrySubmit && !getAliyunCaptchaPopup() && !getSecurityCheckDialog() && !interrupted()) {
                    clickActionButton(retrySubmit, epoch);
                    if (!interrupted()) await handleVerification(undefined, epoch);
                }
            }
        } else {
            await sleep(800);
        }

        // 只接受明确的完成页信号。按钮可能因加载、校验或 DOM 重绘暂时消失，不能据此判定成功。
        if (interrupted()) return { ok: false, reason: 'interrupted' };
        const navigated = await waitForCondition(() => {
            return isCompletionPage();
        }, 8000, 250);

        if (navigated) {
            return { ok: true };
        }
        // 提交按钮仍在且没跳转 => 大概率验证码未通过 / 提交被拒
        logWarning('提交未确认完成', { verificationHandled, stillHasSubmit: !!getSubmitButton() });
        return { ok: false, reason: 'verification-failed', verificationFailed: true };
    }

    async function runOneAutomationSubmission() {
        const attemptEpoch = automationEpoch;
        try {
            showAutomationProgress();
            captureAttemptQuotaSnapshot();

            const started = await ensureSurveyStarted();
            if (!isAutomationStillActive() || attemptEpoch !== automationEpoch) {
                return;
            }
            if (!started) {
                throw new Error('未识别到题目页或封面开始按钮');
            }

            const result = await fillAllQuestions();
            if (!isAutomationStillActive() || attemptEpoch !== automationEpoch) {
                return;
            }
            if (result.submitted) handleCompletion();
        } catch (error) {
            const session = loadAutomationSession();
            if (attemptEpoch !== automationEpoch || !session || isAutomationInterrupted()) return;
            logWarning('自动化单次提交出错', error);
            const message = error.message || '未知错误';
            clearPendingSubmission(session);
            restoreAttemptQuotaSnapshot(session);
            session.retryCount = Math.max(0, Number(session.retryCount) || 0) + 1;
            session.lastError = `本次执行失败：${message}`;
            session.attemptQuotaSnapshot = null;
            const maxRetries = Math.max(0, Number(session.maxRetries) || 2);
            if (session.retryCount <= maxRetries) {
                saveAutomationSession(session);
                updateAutomationProgress();
                showToast(`执行失败，正在进行第 ${session.retryCount} 次重试。`, { duration: 3500 });
                scheduleNextSubmissionRedirect(session);
                return;
            }
            session.paused = true;
            saveAutomationSession(session);
            updateAutomationProgress();
            showToast('重试次数已用完，任务已暂停。', { duration: 5000 });
        }
    }

    async function executeAutoFillAndSubmit() {
        if (!isAutomationStillActive()) {
            return;
        }
        await runOneAutomationSubmission();
    }

    async function withQuotaRollback(callback) {
        let snapshot = null;
        try {
            snapshot = taskStore.read(QUOTA_STATE_KEY);
        } catch (error) {
            // 读不到快照就无法保证能回滚。此时若静默继续，下一次「配额不足」
            // 会把本次尝试的消耗算进总数，用户看到份数凭空减少却查不到原因。
            logWarning('读取配额快照失败，本次不做回滚', error);
        }
        try {
            return await callback();
        } finally {
            try {
                if (snapshot === null) {
                    taskStore.remove(QUOTA_STATE_KEY);
                } else {
                    taskStore.write(QUOTA_STATE_KEY, snapshot);
                }
            } catch (error) {
                logWarning('恢复配额快照失败', error);
            }
        }
    }

    async function previewSelectionPlan() {
        syncStateFromDom();
        saveConfig();
        clearAutomationStoppedFlag();
        const started = await ensureSurveyStarted();
        if (!started) {
            showToast('未识别到题目页或开始按钮，无法生成预览。');
            return;
        }
        updateAllRelationVisibility();
        const highlighted = [];
        getVisibleQuestionNodes().forEach((node) => {
            const questionId = extractQuestionId(node, 0);
            const question = findConfigQuestionForNode(questionId, node);
            if (!question || question.enabled === false) {
                return;
            }
            const relations = parseRelations(node);
            if (relations.length && !isRelationSatisfied(relations)) {
                return;
            }
            node.classList.add('wjx-preview-highlight');
            highlighted.push(node);
            if (['radio', 'rating', 'dropdown', 'checkbox'].includes(question.type)) {
                const indexes = question.type === 'checkbox'
                    ? pickCheckboxIndicesForQuestion(question)
                    : [pickOptionIndexForQuestion(question)];
                const options = getChoiceElements(node, question.type);
                indexes.forEach((index) => {
                    if (options[index]) {
                        options[index].classList.add('wjx-preview-highlight');
                        highlighted.push(options[index]);
                    }
                });
            }
        });
        showToast(`已高亮 ${highlighted.filter((node) => node.matches('.field, .div_question, .ui-field-contain')).length} 道题的预选结果。`);
        setTimeout(() => highlighted.forEach((node) => node.classList.remove('wjx-preview-highlight')), 6000);
    }

    async function fillToSubmitAndPause() {
        syncStateFromDom();
        saveConfig();
        clearAutomationStoppedFlag();
        try {
            const result = await withQuotaRollback(async () => {
                const started = await ensureSurveyStarted();
                if (!started) {
                    throw new Error('未识别到题目页或开始按钮');
                }
                return fillAllQuestions({ stopBeforeSubmit: true });
            });
            if (result && result.readyToSubmit) {
                showToast('已填写到提交前，请检查答案后手动提交。', { duration: 5000 });
            }
        } catch (error) {
            logWarning('填写到提交前失败', error);
            showToast(`填写失败：${error.message || '未知错误'}`);
        }
    }

    async function previewFillOnce() {
        syncStateFromDom();
        saveConfig();
        // 预览填写是独立入口，必须复位上一轮自动化留下的停止标志，
        // 否则 fillSorting 等按 isAutomationInterrupted 提前退出的路径会静默漏填。
        clearAutomationStoppedFlag();
        if (!State.config.questions.length) {
            showToast('当前没有可填写的题目配置。');
            return;
        }
        let quotaSnapshot = null;
        try {
            quotaSnapshot = taskStore.read(QUOTA_STATE_KEY);
        } catch (error) {}
        try {
            const started = await ensureSurveyStarted();
            if (!started) {
                showToast('未识别到题目页或开始按钮，无法预览。');
                return;
            }
            // 仅填写当前可见页，不翻页、不提交
            syncQuestionConfigForCurrentPage();
            updateAllRelationVisibility();
            const visibleNodes = getVisibleQuestionNodes();
            if (!visibleNodes.length) {
                showToast('当前页面未识别到可填写题目。');
                return;
            }
            const filledIds = new Set();
            for (let pass = 0; pass < 8; pass++) {
                updateAllRelationVisibility();
                let filledInPass = false;
                for (const node of getVisibleQuestionNodes()) {
                    const questionId = extractQuestionId(node, 0);
                    if (filledIds.has(questionId)) {
                        continue;
                    }
                    const relations = parseRelations(node);
                    if (relations.length && !isRelationSatisfied(relations)) {
                        continue;
                    }
                    const question = findConfigQuestionForNode(questionId, node);
                    if (!question || question.enabled === false) {
                        continue;
                    }
                    const filled = await fillQuestion(question, node);
                    if (!filled) {
                        continue;
                    }
                    filledIds.add(questionId);
                    updateAllRelationVisibility();
                    await scaledDelay(120, 320);
                    filledInPass = true;
                }
                if (!filledInPass) {
                    break;
                }
            }
            showToast(`预览完成：已填写 ${filledIds.size} 道题（未提交，可检查后手动操作）。`);
        } catch (error) {
            logWarning('预览填写出错', error);
            showToast(`预览填写出错: ${error.message || '未知错误'}`);
        } finally {
            try {
                if (quotaSnapshot === null) {
                    taskStore.remove(QUOTA_STATE_KEY);
                } else {
                    taskStore.write(QUOTA_STATE_KEY, quotaSnapshot);
                }
            } catch (error) {}
        }
    }

    async function simulateSlider() {
        const slider = document.querySelector('#nc_1__scale_text > span') || document.querySelector('.nc_iconfont.btn_slide');
        if (!slider) {
            return;
        }
        // 读取轨道实际宽度，避免硬编码 300px 导致拖不到底或越界
        const track = document.querySelector('#nc_1_n1z, .nc_iconfont.btn_slide, .nc-lang-cnt, .scale_text') || slider.parentElement;
        const trackRect = (track && track.getBoundingClientRect) ? track.getBoundingClientRect() : slider.getBoundingClientRect();
        const sliderRect = slider.getBoundingClientRect();
        const startX = sliderRect.left + sliderRect.width / 2;
        const startY = sliderRect.top + sliderRect.height / 2;
        // 目标位移 = 轨道宽度 - 滑块宽度，留一点余量
        const totalWidth = Math.max(40, (trackRect.width || 300) - sliderRect.width - 4);

        const dispatchDrag = (type, clientX, clientY) => {
            const target = type === 'mousemove' || type === 'mouseup' ? document : slider;
            target.dispatchEvent(new MouseEvent(type, {
                bubbles: true,
                cancelable: true,
                clientX,
                clientY
            }));
        };

        dispatchDrag('mousedown', startX, startY);

        const steps = randomInt(15, 25);
        for (let i = 0; i <= steps; i++) {
            await new Promise(r => setTimeout(r, 50 + Math.random() * 100));
            const progress = i / steps;
            const clientX = startX + totalWidth * progress + (Math.random() * 6 - 3);
            const clientY = startY + (Math.random() * 6 - 3);
            dispatchDrag('mousemove', clientX, clientY);
        }

        dispatchDrag('mouseup', startX + totalWidth, startY);
    }

    init();
})();
