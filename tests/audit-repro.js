// 仅在临时本地页面上运行。保留完整用户脚本的作用域和同名函数覆盖行为。
// node tests/audit-repro.js    FAIL 表示实际结果与预期不符，ERROR 表示测试本身异常。
'use strict';
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { isDeepStrictEqual } = require('node:util');
const { Browser } = require('./cdp');

const source = fs.readFileSync(path.join(__dirname, '..', '问卷星.js'), 'utf8');
const end = /\binit\(\);\s*\}\)\(\);\s*$/;
const field = (id, type, controls, attrs = '') =>
  `<div class="field ui-field-contain" topic="${id}" type="${type}" ${attrs}>
    <div class="field-label">测试题${id}</div>${controls}</div>`;
const text = field(1, 1, '<input type="text">');
const submit = '<button type="button" id="ctlNext">提交</button>';
const choices = (id, labels, multi = false, attrs = '') => {
  const kind = multi ? 'checkbox' : 'radio';
  return field(id, multi ? 4 : 3, '<div class="ui-controlgroup">' +
    labels.map((label, i) => `<div class="ui-${kind}"><input type="${kind}" name="q${id}" value="${i+1}"><span class="label">${label}</span></div>`).join('') +
    '</div>', attrs);
};
const radio = choices(1, ['甲', '乙']);
const cases = [];
function check(name, html, expected, run) { cases.push({ name, html, expected, run }); }

check('对照：普通提交按钮在手动确认模式下不被点击', text + submit, [true, 0], async () => {
  let clicks = 0;
  document.querySelector('#ctlNext').onclick = () => clicks++;
  const result = await fillAllQuestions({stopBeforeSubmit: true});
  return [result.readyToSubmit, clicks];
});
check('对照：问卷页拒绝读取其他问卷的会话', text, null, () => {
  saveAutomationSession({surveyKey: 'other-survey', remaining: 3});
  return loadAutomationSession();
});
check('对照：一般比例配置可以正常恢复', radio, [70, 30], () => {
  State.config.questions[0].weights = [70, 30];
  saveConfig();
  refreshQuestions({silent: true, preserveInputs: false});
  return loadConfig().questions[0].weights;
});
check('填写到提交前暂停不得点击带有“继续”字样的提交按钮',
  text + '<button type="button" id="submit_button">提交并继续</button>', 0, async () => {
    let clicks = 0;
    document.querySelector('#submit_button').onclick = function () {
      clicks++;
      this.textContent = '提交';
    };
    await fillToSubmitAndPause();
    return clicks;
  });
check('停止后不得再点击提交', text + submit, 0, async () => {
  let clicks = 0;
  document.querySelector('#ctlNext').onclick = () => clicks++;
  document.querySelector('#wjx-start-automation').click();
  // 一题等待 200～500ms，提交前再等待 800～1500ms。
  await sleep(650);
  if (!document.querySelector('.field input').value || clicks) throw Error('未进入预定时间窗口');
  document.querySelector('#wjx-progress-stop').click();
  await sleep(1600);
  return clicks;
});
check('暂停不能被提交失败的重试覆盖', text + submit, true, async () => {
  saveAutomationSession({surveyKey: State.surveyKey, remaining: 2, total: 2, url: location.href});
  document.querySelector('#ctlNext').onclick = () => document.querySelector('#wjx-progress-pause').click();
  await runOneAutomationSubmission();
  clearTimeout(automationRedirectTimer);
  return loadAutomationSession()?.paused;
});
check('一题成功、另一必答题失败时应阻止进入待提交状态',
  text + field(2, 1, '<input type="text" readonly verify="多级下拉">', 'req="1"') + submit,
  false, async () => {
    try { return !!(await fillAllQuestions({stopBeforeSubmit: true})).readyToSubmit; }
    catch (error) { if (/未填|未答|必答|手动/.test(error.message)) return false; throw error; }
  });
check('自动暂停时回滚本次单选配额', radio, [1, 0], () => {
  State.config.distributionMode = 'count';
  State.config.questions[0].weights = [1, 0];
  initQuotaState();
  saveAutomationSession({surveyKey: State.surveyKey, remaining: 1, total: 1, verifyFailures: 1, attemptQuotaSnapshot: null});
  captureAttemptQuotaSnapshot();
  consumeFlatQuota('1', 0);
  if (!noteVerificationFailure()) throw Error('未触发自动暂停');
  return getFlatQuotas('1');
});
check('同源其他问卷的完成页不得扣当前份数', '<div class="success-tip">提交成功</div>', 3, () => {
  localStorage.removeItem(AUTOMATION_STOPPED_KEY);
  saveAutomationSession({surveyKey: 'other-survey', url: new URL('other.html', location.href).href, remaining: 3, total: 3});
  handleCompletion();
  clearTimeout(automationRedirectTimer);
  return JSON.parse(localStorage.getItem(REMAINING_COUNT_KEY)).remaining;
});
check('问卷已结束不能视为本次提交成功', '', false, () => {
  document.title = '问卷已结束';
  return isCompletionPage();
});
check('清理当前问卷不得删除其他问卷的会话和配额', text, [true, true], () => {
  saveAutomationSession({surveyKey: 'other-survey', remaining: 3});
  saveQuotaState({surveyKey: 'other-survey', quotas: {}});
  window.confirm = () => true;
  document.querySelector('#wjx-clear-storage').click();
  return [!!localStorage.getItem(REMAINING_COUNT_KEY), !!localStorage.getItem(QUOTA_STATE_KEY)];
});
check('多父题 | 要求全部满足，$ 要求任一满足', radio + choices(2, ['甲', '乙']), [false, true], () => {
  document.querySelector('input[name=q1]').checked = true;
  return ['1,1|2,1', '1,1$2,1'].map(value => {
    const child = document.createElement('div');
    child.setAttribute('relation', value);
    return isRelationSatisfied(parseRelations(child));
  });
});
check('手动选择父题后，脚本应释放子题 hidden 标志',
  radio + field(2, 1, '<input type="text">', 'relation="1,1" style="display:none"'), false, async () => {
    await sleep(1700);
    const parent = document.querySelector('input[name=q1]');
    const child = document.querySelector('[topic="2"]');
    parent.onchange = () => { child.style.display = ''; };
    parent.click();
    await sleep(600);
    if (!parent.checked || child.style.display) throw Error('页面联动未执行');
    return child.hidden;
  });
check('单选配置 [1,0] 在刷新后保持不变', radio, [1, 0], () => {
  State.config.questions[0].weights = [1, 0];
  saveConfig();
  refreshQuestions({silent: true, preserveInputs: false});
  return loadConfig().questions[0].weights;
});
check('编辑后立即清除，延迟保存不得重建存档', text, false, async () => {
  const input = document.querySelector('#wjx-target-count');
  input.value = '9';
  input.dispatchEvent(new Event('input', {bubbles: true}));
  window.confirm = () => true;
  document.querySelector('#wjx-clear-storage').click();
  await sleep(500);
  return !!loadConfig();
});
check('数量模式下拉配额耗尽时不能选回占位项并报告成功',
  field(1, 7, '<select><option>请选择</option><option selected>甲</option></select>'),
  [false, 1], async () => {
    State.config.distributionMode = 'count';
    const q = State.config.questions[0];
    q.weights = [0];
    initQuotaState();
    const result = await fillQuestion(q, document.querySelector('.field'));
    return [result, document.querySelector('.field select').selectedIndex];
  });
check('多选重填时应移除计划外的旧选项', choices(1, ['甲', '乙'], true, 'maxvalue="1"'), ['2'], async () => {
  document.querySelector('input[name=q1]').checked = true;
  const q = State.config.questions[0];
  q.weights = [0, 100];
  await fillQuestion(q, document.querySelector('.field'));
  return Array.from(document.querySelectorAll('input[name=q1]:checked'), x => x.value);
});
check('最少选两项时排他过滤后仍应满足下限', choices(1, ['甲', '乙', '无'], true, 'minvalue="2"'), 2, () =>
  pickMultipleIndices([100, 0, 100], 2, 2, ['甲', '乙', '无']).length);
check('正常选项超过 20 项应全部可配置', choices(1, Array.from({length: 23}, (_, i) => '项目' + i)), 23,
  () => State.config.questions[0].optionLabels.length);
check('重名标签不能让后续选项发生错位', choices(1, ['同名', '同名', '末项']), '3', async () => {
  const q = State.config.questions[0];
  q.weights = q.optionLabels.map(label => Number(label === '末项'));
  await fillQuestion(q, document.querySelector('.field'));
  return document.querySelector('input[name=q1]:checked')?.value;
});
check('矩阵点击无效时不得计为成功并扣配额',
  field(1, 6, '<table><tr class="trlabel"><td>甲</td><td>乙</td></tr><tr rowindex="0"><td><a dval="1">甲</a></td><td><a dval="2">乙</a></td></tr></table>'),
  [false, [1, 0]], () => {
    State.config.distributionMode = 'count';
    const q = State.config.questions[0];
    q.weights = [1, 0];
    initQuotaState();
    return [fillMatrix(document.querySelector('.field'), q), getMatrixRowQuotas(q.id, 0)];
  });
check('输入框有上下限时不能把越界候选值判成成功', field(1, 1, '<input type="number" min="1" max="10">'),
  false, async () => {
    const q = State.config.questions[0];
    q.content = ['99'];
    const ok = await fillQuestion(q, document.querySelector('.field'));
    return ok && !document.querySelector('.field input').checkValidity();
  });
check('滑块显示值与实际取值应一致', field(1, 8, '<input type="range" min="0" max="10"><span class="slider-value"></span>'),
  true, () => {
    fillSlide(document.querySelector('.field'), 80, 80);
    return document.querySelector('.field input').value === document.querySelector('.slider-value').textContent;
  });
check('小数份数不应原样进入会话', text, true, () => {
  document.querySelector('#wjx-target-count').value = '1.5';
  document.querySelector('#wjx-start-automation').click();
  const s = loadAutomationSession();
  stopAutomation();
  return !s || Number.isSafeInteger(s.remaining);
});
check('导入零匹配配置时保留当前问卷的权重', radio, [90, 10], () => {
  State.config.questions[0].weights = [90, 10];
  saveConfig();
  applyImportedConfig({questions: [{type: 'radio', id: '99', weights: [20, 80]}]});
  return loadConfig().questions[0].weights;
});
check('同号同题型的新增选项同步到模型', radio, 3, () => {
  const option = document.createElement('div');
  option.className = 'ui-radio';
  option.innerHTML = '<input type="radio" name="q1" value="3"><span class="label">丙</span>';
  document.querySelector('.ui-controlgroup').appendChild(option);
  syncQuestionConfigForCurrentPage();
  return State.config.questions[0].optionLabels.length;
});
check('内嵌填空按界面提示留空时不自动生成答案',
  choices(1, ['甲<input type="text" class="OtherRadioText">', '乙']), '', async () => {
    document.querySelector('[data-role="option-fill"]').value = '';
    syncStateFromDom();
    const q = State.config.questions[0];
    q.weights = [100, 0];
    await fillQuestion(q, document.querySelector('.field'));
    return document.querySelector('.OtherRadioText').value;
  });
check('数量模式的单题配额耗尽应明确提示原因', radio + submit, true, async () => {
  State.config.distributionMode = 'count';
  State.config.questions[0].weights = [0, 0];
  initQuotaState();
  try { await fillAllQuestions({stopBeforeSubmit: true}); }
  catch (error) { return /配额/.test(error.message) || error.message; }
  return '未拦截';
});

// 极端数值可能导致主线程死循环。用有超时的 VM 执行原函数，避免阻塞浏览器。
function proportionCompletes(weight) {
  const body = `
    const input = {dispatchEvent() {}};
    const node = {getAttribute: () => "100", querySelectorAll: () => [input]};
    const config = normalizeImportedConfig({questions: [{type: 'proportion', id: '1', weights: [weight]}]});
    if (config) fillProportion(node, config.questions[0]);
    return true;
  })();`;
  try {
    return vm.runInNewContext(source.replace(end, () => body), {weight, Event}, {timeout: 500});
  } catch (error) {
    if (error.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') return false;
    throw error;
  }
}

check('停止后立刻重启，旧提交回调必须失效', text + submit, [1, true], async () => {
  let clicks = 0, pendingAtClick = false;
  document.querySelector('#ctlNext').onclick = () => {
    clicks++;
    const pending = readPendingSubmission();
    pendingAtClick = !!pending && pending.token === loadAutomationSession()?.pendingToken;
  };
  startAutomation();
  await sleep(650);
  stopAutomation();
  startAutomation();
  await sleep(2300);
  stopAutomation();
  return [clicks, pendingAtClick];
});
check('不同问卷并存时清理一份不改写另一份', radio, [4, [3, 1], false], () => {
  const key = State.surveyKey;
  saveAutomationSession({surveyKey: key, remaining: 4});
  saveQuotaState({surveyKey: key, quotas: {'1': {type:'flat', values:[3, 1]}}});
  State.surveyKey = 'another';
  saveAutomationSession({surveyKey: State.surveyKey, remaining: 8});
  initQuotaState();
  stopAutomation();
  State.surveyKey = key;
  automationAborted = false;
  return [loadAutomationSession()?.remaining, getFlatQuotas('1'), isAutomationAborted()];
});
check('部分导入保留未匹配题的编辑', radio + choices(2, ['甲', '乙']), [[2, 8], [7, 3]], () => {
  document.querySelectorAll('[data-qid="2"] [data-role="weight-input"]').forEach((el, i) => el.value = [7, 3][i]);
  applyImportedConfig({questions: [{id: '1', type: 'radio', weights: [2, 8]}]});
  return loadConfig().questions.map(q => q.weights);
});
check('组合关联保留同一父题的独立条件组', choices(1, ['甲', '乙'], true), [false, true], () => {
  const rel = parseRelations({getAttribute: () => 'q1,1|q1,2'});
  const boxes = document.querySelectorAll('input[name=q1]');
  boxes[0].checked = true;
  const first = isRelationSatisfied(rel);
  boxes[1].checked = true;
  return [first, isRelationSatisfied(rel)];
});
check('占比题极大权重的实际合计和比例', field(1, 12, '<input issum="1"><input issum="1">', 'total="100"'), [true, 75, 25], () => {
  const success = fillProportion(document.querySelector('.field'), {weights: [3e20, 1e20]});
  return [success, ...Array.from(document.querySelectorAll('[issum]'), input => Number(input.value))];
});
check('滑块步长内的取值应写入并同步显示', field(1, 8, '<input type="range" min="0" max="10" step="2"><span class="slider-value"></span>'),
  [true, '6', '6'], () => {
    const ok = fillSlide(document.querySelector('.field'), 5, 7);
    return [ok, document.querySelector('.field input').value, document.querySelector('.slider-value').textContent];
  });
check('矩阵后续行失败不得提前扣首行配额',
  field(1, 6, '<table><tr class="trlabel"><td>甲</td><td>乙</td></tr>' +
    [0, 1].map(i => '<tr rowindex="' + i + '"><td><a dval="1">甲</a></td><td><a dval="2">乙</a></td></tr>').join('') + '</table>'),
  [false, [1, 0], [1, 0]], () => {
    State.config.distributionMode = 'count';
    const q = State.config.questions[0];
    q.weights = [1, 0];
    initQuotaState();
    document.querySelector('a[dval]').onclick = function () { this.classList.add('rate-on'); };
    return [fillMatrix(document.querySelector('.field'), q), getMatrixRowQuotas(q.id, 0), getMatrixRowQuotas(q.id, 1)];
  });
check('暂停期间旧尝试抛错不应清除或重试任务', text, [true, 2, 0], async () => {
  saveAutomationSession({surveyKey: State.surveyKey, remaining: 2, total: 2, retryCount: 0});
  fillAllQuestions = async () => { toggleAutomationPause(); throw Error('模拟旧任务失败'); };
  await runOneAutomationSubmission();
  const state = loadAutomationSession();
  return [state?.paused, state?.remaining, state?.retryCount];
});
check('仅配置相等权重时刷新仍保留配置', radio, [1, 1], () => {
  State.config.questions[0].weights = [1, 1];
  saveConfig();
  refreshQuestions({silent: true, preserveInputs: false});
  return loadConfig().questions[0].weights;
});
check('面板反馈入口使用指定 QQ 群链接和官方群图片', text, [
  'https://qm.qq.com/cgi-bin/qm/qr?k=eaD75euXXiX0pi2EbBjm8gK0XpU_ahhp&jump_from=webapi&authKey=/IfdPa2o7YT8NAE0Y3PTws96lwWDN+a6yWyQr9c8AruYw2y+EFUt7us3T9f/6y/c',
  '//pub.idqqimg.com/wpa/images/group.png',
  '星夜提取工具',
  1
], () => {
  const link = document.querySelector('.wjx-head-actions .wjx-feedback-link');
  const image = link?.querySelector('img');
  return [link?.getAttribute('href'), image?.getAttribute('src'), image?.getAttribute('alt'),
    document.querySelectorAll('.wjx-head-actions a').length];
});

// 使用真实的文档导航，确认点击触发整页跳转后依然能识别本次提交。
async function completionNavigation(page, file, done) {
  fs.writeFileSync(file, '<!doctype html><meta charset="utf-8"><body id="survey">' + text + submit);
  fs.writeFileSync(done, '<!doctype html><meta charset="utf-8"><title>提交成功</title><body id="complete">提交成功');
  await page.goto(pathToFileURL(file).href);
  if (!await page.waitFor('!!document.querySelector("#survey")')) throw Error('问卷页载入失败');
  await page.evaluate('localStorage.clear(); sessionStorage.clear()');
  await page.evaluate(source);
  await page.evaluate(`(() => {
    document.querySelector('#ctlNext').onclick = () => { location.href = ${JSON.stringify(pathToFileURL(done).href)}; };
    document.querySelector('#wjx-target-count').value = '3';
    document.querySelector('#wjx-start-automation').click();
  })()`);
  if (!await page.waitFor('!!document.querySelector("#complete")')) throw Error('未进入完成页');
  const readAfterInit = () => page.evaluate(source.replace(end, () =>
    'init(); clearTimeout(automationRedirectTimer); return loadAutomationSession()?.remaining; })();'));
  const first = await readAfterInit();
  await page.goto(pathToFileURL(done).href + '?reload=1');
  if (!await page.waitFor('location.search === "?reload=1" && !!document.querySelector("#complete")')) throw Error('未刷新完成页');
  return [first, await readAfterInit()];
}

async function main() {
  if (!end.test(source)) throw Error('用户脚本入口已变化，请检查测试注入位置');
  const server = net.createServer();
  await new Promise((resolve, reject) => server.on('error', reject).listen(0, '127.0.0.1', resolve));
  const browser = new Browser(server.address().port);
  await new Promise(resolve => server.close(resolve));
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'wjx-audit-'));
  const file = path.join(dir, 'audit.html');
  const done = path.join(dir, 'success.html');
  let failed = 0, errors = 0, page;
  try {
    for (const weight of [100, 1e20]) {
      const completed = proportionCompletes(weight);
      if (!completed) failed++;
      console.log(completed ? 'PASS' : 'FAIL', '占比题在 500ms 内返回，权重', weight);
    }
    await browser.launch();
    page = await browser.newPage();
    for (const [i, test] of cases.entries()) {
      try {
        fs.writeFileSync(file, `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><body data-case="${i}">${test.html}`);
        await page.goto(pathToFileURL(file).href + '?case=' + i);
        if (!await page.waitFor(`document.body?.dataset.case === "${i}"`)) throw Error('本地页面未加载');
        await page.evaluate('localStorage.clear(); sessionStorage.clear()');
        const actual = await page.evaluate(source.replace(end, () => `init(); return (${test.run})(); })();`));
        const ok = isDeepStrictEqual(actual, test.expected);
        if (!ok) failed++;
        console.log(ok ? 'PASS' : 'FAIL', test.name, JSON.stringify({expected: test.expected, actual}));
      } catch (error) {
        errors++;
        console.error('ERROR', test.name, error.message);
      }
    }
    const result = await completionNavigation(page, file, done);
    const countedOnce = isDeepStrictEqual(result, [2, 2]);
    console.log(countedOnce ? 'PASS' : 'FAIL', '本地跨页提交成功后刷新只扣一份', result);
    if (!countedOnce) failed++;
    console.log({total: cases.length + 3, failed, errors});
    process.exitCode = errors ? 2 : failed ? 1 : 0;
  } finally {
    page?.close();
    browser.kill();
    if (fs.existsSync(file)) fs.unlinkSync(file);
    if (fs.existsSync(done)) fs.unlinkSync(done);
    fs.rmdirSync(dir);
  }
}
main().catch(error => { console.error(error); process.exitCode = 2; });
