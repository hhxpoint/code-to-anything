// 纯函数回归：从 demo 内联脚本的 // <pure> 块提取纯函数，在 Node 中校验确定性、往返与错误用例。
// 由 tools/check.mjs 调用；不引入外部依赖，不修改 demo 的单文件形态。

import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sha256 = (s) => createHash('sha256').update(s).digest('hex');

function loadPure(demo, names) {
  const html = readFileSync(join(ROOT, demo), 'utf8');
  const blocks = [...html.matchAll(/\/\/ <pure>\r?\n([\s\S]*?)\/\/ <\/pure>/g)].map((m) => m[1]);
  if (!blocks.length) throw new Error(`${demo} 缺少 // <pure> … // </pure> 标记块`);
  return new Function(blocks.join('\n') + `\nreturn { ${names.join(', ')} };`)();
}

function throwsWith(fn, pattern) {
  try {
    fn();
  } catch (e) {
    return String(e.message).includes(pattern);
  }
  return false;
}

const LETTER_SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function abcToMidi(tok) {
  const m = /^([_^]?)([A-Ga-g])([',]*)$/.exec(tok);
  if (!m) return NaN;
  const acc = m[1] === '^' ? 1 : m[1] === '_' ? -1 : 0;
  let oct = m[2] === m[2].toLowerCase() ? 5 : 4;
  for (const ch of m[3]) oct += ch === "'" ? 1 : -1;
  return (oct + 1) * 12 + LETTER_SEMI[m[2].toUpperCase()] + acc;
}

export function runRegressions(check) {
  regressMusic(check);
  regressUi(check);
  regressVideo(check);
  regress3d(check);
  regressSvg(check);
  regressShader(check);
}

function regressMusic(check) {
  const W = 'regress/code2music';
  const music = loadPure('demos/code2music/index.html', [
    'PERC', 'MELO', 'SCALE', 'VOICES', 'parse', 'degreeToSemi', 'mulberry32',
    'minorKey', 'abcPitch', 'abcVoiceLine', 'buildAbc', 'updateVoiceInSource', 'TONIC_MIDI',
    'PROJECT_DSL', 'canonicalVoices', 'toJsonProject', 'fromJsonProject', 'serializeProject'
  ]);

  const FIXTURE = `# test
bpm 112
bars 2
kick x...x...x...x...
snare ....x.......x...
hat ..x...x...x...x.
bass 0...0...5...3...
lead 4.6.7.9.7.6.4...`;

  const ast = music.parse(FIXTURE);
  check(ast.cfg.bpm === 112 && ast.cfg.bars === 2 && ast.cfg.transpose === 0, W,
    'fixture 参数解析错误');
  check(Object.keys(ast.voices).length === 5 && ast.voices.bass === '0...0...5...3...', W,
    'fixture 声部解析错误');

  const clamped = music.parse('bpm 999\nbars 99\ntranspose +5\nkick x');
  check(clamped.cfg.bpm === 220 && clamped.cfg.bars === 16 && clamped.cfg.transpose === 5, W,
    'bpm / bars 截断或 transpose 正号解析错误');

  const parseErrors = [
    ['guitar x...', '未知声部'],
    ['transpose 13\nkick x...', '超出范围'],
    ['transpose abc\nkick x...', '需要一个整数'],
    ['hello world', '无法解析的行'],
    ['', '至少需要一个声部'],
    ['# only comments\n// still comments', '至少需要一个声部']
  ];
  for (const [src, frag] of parseErrors) {
    check(throwsWith(() => music.parse(src), frag), W, `parse 应报错「${frag}」：${JSON.stringify(src)}`);
  }

  const semi = [music.degreeToSemi('0'), music.degreeToSemi('6'), music.degreeToSemi('7'), music.degreeToSemi('9'), music.degreeToSemi('x')];
  check(semi.join(',') === '0,10,12,15,0', W, `degreeToSemi 映射错误：${semi.join(',')}`);

  const rnd = music.mulberry32(20261213);
  const rndVals = [rnd(), rnd(), rnd(), rnd()].map((x) => x.toFixed(12)).join(', ');
  check(rndVals === '0.593430544948, 0.195698053343, 0.663515038788, 0.088635959895', W,
    `mulberry32 序列偏离基准：${rndVals}`);

  const abc = music.buildAbc(ast);
  check(
    abc.startsWith('X:1\nT:code2music · pattern\nM:4/4\nL:1/16\nQ:1/4=112\nK:Am\n'),
    W, 'ABC 头部偏离基准'
  );
  check(sha256(abc) === '6bb4ff345e43ac885dd8522c51ccf1c72a801f68118bbd917300e3e39315dd1d', W,
    'ABC 输出哈希偏离基准（transpose=0 应逐字节稳定）');

  let bad = null;
  let cases = 0;
  for (const [voice, tonic] of [['bass', 33], ['lead', 57]]) {
    for (let t = -12; t <= 12; t++) {
      for (let d = 0; d <= 9; d++) {
        const want = tonic + music.SCALE[d % 7] + 12 * Math.floor(d / 7) + t;
        const got = abcToMidi(music.abcPitch(d, tonic, t));
        cases++;
        if (got !== want && !bad) bad = `${voice} degree=${d} transpose=${t}：期望 MIDI ${want}，实际 ${got}`;
      }
    }
  }
  check(!bad, W, `移调 ABC 音名 → MIDI 反算不一致（${cases} 例）${bad ? '：' + bad : ''}`);

  let headerBad = null;
  for (let t = -12; t <= 12; t++) {
    const src = FIXTURE.replace('bars 2', `bars 2\ntranspose ${t}`);
    const out = music.buildAbc(music.parse(src));
    const key = `K:${music.minorKey(t).name}`;
    const hasComment = out.includes(`% transpose ${t > 0 ? '+' : ''}${t} semitones`);
    if (!out.includes(key) || (t !== 0 && !hasComment) || (t === 0 && out.includes('% transpose'))) {
      headerBad = `transpose=${t} 期望 ${key}`;
      break;
    }
  }
  check(!headerBad, W, `ABC 调号 / 移调注释不一致${headerBad ? '：' + headerBad : ''}`);

  const srcA = 'bpm 112\nkick x...x...x...x...\nlead 4.6.7.9.7.6.4...\n';
  const rep = music.updateVoiceInSource(srcA, 'kick', 'x.x.x.x.x.x.x.x.');
  check(
    rep.includes('kick x.x.x.x.x.x.x.x.') &&
    rep.includes('lead 4.6.7.9.7.6.4...') &&
    music.parse(rep).voices.kick === 'x.x.x.x.x.x.x.x.',
    W, 'updateVoiceInSource 替换已有声部失败'
  );
  const app = music.updateVoiceInSource('bpm 112\nkick x...', 'hat', 'x.x.');
  check(
    app.includes('hat    x.x.') && music.parse(app).voices.hat === 'x.x.',
    W, 'updateVoiceInSource 追加缺失声部失败'
  );

  // 工程 JSON ⇄ DSL 往返
  const projSrc = FIXTURE.replace('bars 2', 'bars 2\ntranspose -3');
  const proj = music.toJsonProject(projSrc);
  check(
    JSON.stringify(Object.keys(proj)) === JSON.stringify(['dsl', 'bpm', 'bars', 'transpose', 'voices']) &&
    proj.dsl === 'code2music/v1' && proj.bpm === 112 && proj.bars === 2 && proj.transpose === -3 &&
    JSON.stringify(Object.keys(proj.voices)) === JSON.stringify(['kick', 'snare', 'hat', 'bass', 'lead']),
    W, '工程 JSON 导出结构或声部顺序错误'
  );
  check(
    sha256(JSON.stringify(proj)) === '018f347049a8d3ebfdf302e288eba4ec8b2c1ba116bce761c10819e661104225',
    W, '工程 JSON 确定性哈希偏离基准'
  );
  const projDsl = music.serializeProject(music.fromJsonProject(JSON.stringify(proj)));
  check(
    projDsl.startsWith('bpm 112\nbars 2\ntranspose -3\n\nkick   x...x...x...x...\nsnare  ....x.......x...\n'),
    W, '工程 JSON → DSL 序列化格式错误'
  );
  check(
    JSON.stringify(music.toJsonProject(projDsl)) === JSON.stringify(proj) &&
    music.buildAbc(music.parse(projDsl)) === music.buildAbc(music.parse(projSrc)),
    W, '工程 JSON 往返不一致或 ABC 输出漂移'
  );
  const noTrProj = music.fromJsonProject(JSON.stringify({
    dsl: 'code2music/v1', bpm: 90, bars: 1, voices: { lead: '4...' }
  }));
  check(
    noTrProj.cfg.transpose === 0 && !music.serializeProject(noTrProj).includes('transpose'),
    W, '省略 transpose 的工程 JSON 应默认为 0 且序列化不产生 transpose 行'
  );

  const projErrors = [
    ['not json', 'JSON 解析失败'],
    ['[]', 'JSON 顶层必须是对象'],
    ['{}', '"dsl": "code2music/v1"'],
    [JSON.stringify({ dsl: 'code2ui/v1', bpm: 112, bars: 4, voices: { kick: 'x...' } }), '"dsl": "code2music/v1"'],
    [JSON.stringify({ dsl: 'code2music/v1', bars: 4, voices: { kick: 'x...' } }), 'bpm 需要 40–220'],
    [JSON.stringify({ dsl: 'code2music/v1', bpm: 999, bars: 4, voices: { kick: 'x...' } }), 'bpm 需要 40–220'],
    [JSON.stringify({ dsl: 'code2music/v1', bpm: '112', bars: 4, voices: { kick: 'x...' } }), 'bpm 需要 40–220'],
    [JSON.stringify({ dsl: 'code2music/v1', bpm: 112, bars: 0, voices: { kick: 'x...' } }), 'bars 需要 1–16'],
    [JSON.stringify({ dsl: 'code2music/v1', bpm: 112, bars: 4, transpose: 13, voices: { kick: 'x...' } }), 'transpose 需要 -12–12'],
    [JSON.stringify({ dsl: 'code2music/v1', bpm: 112, bars: 4, transpose: 'x', voices: { kick: 'x...' } }), 'transpose 需要 -12–12'],
    [JSON.stringify({ dsl: 'code2music/v1', bpm: 112, bars: 4 }), 'voices 必须是对象'],
    [JSON.stringify({ dsl: 'code2music/v1', bpm: 112, bars: 4, voices: [] }), 'voices 必须是对象'],
    [JSON.stringify({ dsl: 'code2music/v1', bpm: 112, bars: 4, voices: {} }), '至少需要一个声部'],
    [JSON.stringify({ dsl: 'code2music/v1', bpm: 112, bars: 4, voices: { guitar: 'x...' } }), '未知声部 guitar'],
    [JSON.stringify({ dsl: 'code2music/v1', bpm: 112, bars: 4, voices: { kick: 'x. z' } }), 'voices.kick：第 3 个字符 " " 非法'],
    [JSON.stringify({ dsl: 'code2music/v1', bpm: 112, bars: 4, voices: { kick: '' } }), 'voices.kick：pattern 不能为空'],
    [JSON.stringify({ dsl: 'code2music/v1', bpm: 112, bars: 4, voices: { kick: 7 } }), 'voices.kick：pattern 必须是字符串']
  ];
  for (const [text, frag] of projErrors) {
    check(throwsWith(() => music.fromJsonProject(text), frag), W, `工程 JSON 导入应报错「${frag}」`);
  }

  // 导入报错的定位提示：单行消息 + 非法字符指明第几个字符（1 起始、不可见字符转义）
  const locateErr = (text) => { try { music.fromJsonProject(text); return ''; } catch (e) { return e.message; } };
  const mkProject = (voices) => JSON.stringify({ dsl: 'code2music/v1', bpm: 112, bars: 4, voices });
  const posMsg = locateErr(mkProject({ kick: 'x..x...z' }));
  check(
    posMsg === 'voices.kick：第 8 个字符 "z" 非法（只允许 x . 与数字 0–9，pattern 共 8 个字符）',
    W, `非法字符未定位到具体位置：${JSON.stringify(posMsg)}`
  );
  const newlineMsg = locateErr(mkProject({ hat: 'x\nx' }));
  check(
    newlineMsg.startsWith('voices.hat：第 2 个字符 "\\n" 非法') && !newlineMsg.includes('\n'),
    W, `不可见字符的定位消息错误：${JSON.stringify(newlineMsg)}`
  );
  const allMessages = projErrors.map(([text]) => locateErr(text));
  check(allMessages.every((m) => m.length > 0 && !m.includes('\n')), W, '工程 JSON 导入报错应全部为非空单行消息');
  check(locateErr(mkProject({ lead: 'xXoO.09' })) === '', W, '合法 pattern（xXoO 与数字 0–9）不应被误拒');
}

function regressUi(check) {
  const W = 'regress/code2ui';
  const ui = loadPure('demos/code2ui/index.html', [
    'THEMES', 'TOKEN_KEYS', 'HEX_RE', 'PRESETS', 'SPECS', 'CONTAINERS', 'tokenize', 'parse', 'esc', 'renderNode',
    'compile', 'stripNode', 'canonicalTokens', 'toJsonProject', 'validateNode', 'fromJsonProject', 'quoteArg', 'serializeDsl',
    'LEAF_DOC', 'buildPrompt'
  ]);

  const GOLDEN = {
    report: '07e977443457c004839b8f7c5ae8d7e3389b413902ee49f1a655c8b1065390dc',
    form: 'ffbed4d0aab2812465e1c5ef787e616632f82e4f32c7a0b1f74296ed2ad79005',
    dash: 'bb3772d333807b4e0c188f1253aaa4f8776ec264752130627fd006b29553e6fd'
  };
  for (const name of Object.keys(GOLDEN)) {
    const html = ui.compile(ui.PRESETS[name]).html;
    check(sha256(html) === GOLDEN[name], W, `预设 ${name} 编译输出哈希偏离基准`);
    check(html.startsWith('<!doctype html>') && !/<script\b/i.test(html), W, `预设 ${name} 输出应为零脚本 HTML`);
  }

  for (const name of Object.keys(GOLDEN)) {
    const dsl = ui.PRESETS[name];
    const proj = ui.toJsonProject(dsl);
    const back = ui.fromJsonProject(JSON.stringify(proj));
    const dsl2 = ui.serializeDsl(back);
    const proj2 = ui.toJsonProject(dsl2);
    check(
      JSON.stringify(proj) === JSON.stringify(proj2) && ui.compile(dsl2).html === ui.compile(dsl).html,
      W, `预设 ${name} JSON 往返不一致`
    );
  }

  const tricky = {
    dsl: 'code2ui/v1',
    theme: 'mint',
    nodes: [
      { type: 'card', args: ['say "hi" \\ bye'], children: [{ type: 'badge', args: [''] }, { type: 'divider', args: [] }] }
    ]
  };
  const trickyDsl = ui.serializeDsl(ui.fromJsonProject(JSON.stringify(tricky)));
  check(
    JSON.stringify(ui.toJsonProject(trickyDsl)) === JSON.stringify(tricky) &&
    ui.compile(trickyDsl).html === ui.compile(ui.serializeDsl(tricky)).html,
    W, '含引号 / 反斜杠 / 空串的参数序列化往返不一致'
  );

  const dslErrors = [
    ['foo "x"', '未知组件 foo'],
    ['theme neon', 'theme 需要'],
    ['card "a" {\nheading "b"', '缺少对应的 }'],
    ['}', '多余的 }'],
    ['button "x" danger', '第二个参数只能是 primary'],
    ['progress 120 "x"', '0–100'],
    ['card "a" { }', '{ 应位于行末'],
    ['heading "unterminated', '字符串没有闭合'],
    ['theme aurora\ntoken accent', 'token 需要 2 个参数'],
    ['theme aurora\ntoken nope #fff', '未知令牌 nope'],
    ['theme aurora\ntoken accent red', '十六进制颜色'],
    ['theme aurora\ntoken accent #12', '十六进制颜色'],
    ['theme aurora\ntoken accent #fff;}', '十六进制颜色'],
    ['card "a" {\ntoken accent #fff\n}', 'token 只能写在顶层']
  ];
  for (const [src, frag] of dslErrors) {
    check(throwsWith(() => ui.compile(src), frag), W, `DSL 应报错「${frag}」：${JSON.stringify(src)}`);
  }

  const jsonErrors = [
    ['not json', 'JSON 解析失败'],
    ['[]', 'JSON 顶层必须是对象'],
    ['{}', '"dsl": "code2ui/v1"'],
    [JSON.stringify({ dsl: 'code2ui/v1', theme: 'neon', nodes: [] }), 'theme 需要'],
    [JSON.stringify({ dsl: 'code2ui/v1', theme: 'mint', nodes: {} }), 'nodes 必须是数组'],
    [JSON.stringify({ dsl: 'code2ui/v1', theme: 'mint', nodes: [{ type: 'progress', args: ['120', 'x'] }] }), 'nodes[0]：progress'],
    [JSON.stringify({ dsl: 'code2ui/v1', theme: 'mint', nodes: [{ type: 'card', args: [], children: 'x' }] }), 'nodes[0]：card 需要 children 数组'],
    [JSON.stringify({ dsl: 'code2ui/v1', theme: 'mint', nodes: [{ type: 'card', args: [], children: [{ type: 'nope', args: [] }] }] }), 'nodes[0].children[0]：未知组件 nope'],
    [JSON.stringify({ dsl: 'code2ui/v1', theme: 'mint', nodes: [{ type: 'text', args: ['a\nb'] }] }), 'nodes[0]：字符串不能包含换行'],
    [JSON.stringify({ dsl: 'code2ui/v1', theme: 'mint', nodes: [{ type: 'text', args: [1] }] }), 'nodes[0]：args 必须是字符串数组'],
    [JSON.stringify({ dsl: 'code2ui/v1', theme: 'mint', nodes: [{ type: 'button', args: ['x', 'danger'] }] }), 'nodes[0]：button 的第二个参数只能是 primary'],
    [JSON.stringify({ dsl: 'code2ui/v1', theme: 'mint', tokens: [], nodes: [] }), 'tokens 必须是对象'],
    [JSON.stringify({ dsl: 'code2ui/v1', theme: 'mint', tokens: 'x', nodes: [] }), 'tokens 必须是对象'],
    [JSON.stringify({ dsl: 'code2ui/v1', theme: 'mint', tokens: { nope: '#fff' }, nodes: [] }), 'tokens.nope：未知令牌 nope'],
    [JSON.stringify({ dsl: 'code2ui/v1', theme: 'mint', tokens: { accent: 123 }, nodes: [] }), 'tokens.accent：需要'],
    [JSON.stringify({ dsl: 'code2ui/v1', theme: 'mint', tokens: { accent: 'red' }, nodes: [] }), 'tokens.accent：需要']
  ];
  for (const [text, frag] of jsonErrors) {
    check(throwsWith(() => ui.fromJsonProject(text), frag), W, `JSON 导入应报错「${frag}」`);
  }

  // 无 token 行时保持旧 JSON 形态与旧输出
  const plainProj = ui.toJsonProject(ui.PRESETS.report);
  check(
    JSON.stringify(Object.keys(plainProj)) === JSON.stringify(['dsl', 'theme', 'nodes']) &&
    JSON.stringify(ui.parse(ui.PRESETS.report).tokens) === '{}',
    W, '无 token 行的 spec 不应产生 tokens 字段'
  );

  // token 覆盖：只覆盖指定令牌，其余沿用主题
  const tinted = 'theme aurora\ntoken accent #ff0\ntoken bg #010203\ntoken accent2 #a78bfa80\nheading "令牌"\nprogress 50 "x"';
  const tintedSpec = ui.parse(tinted);
  check(
    tintedSpec.tokens.accent === '#ff0' && tintedSpec.tokens.bg === '#010203' && tintedSpec.tokens.accent2 === '#a78bfa80',
    W, 'token 覆盖解析错误'
  );
  const tintedHtml = ui.compile(tinted).html;
  check(
    tintedHtml.includes('--accent: #ff0;') && tintedHtml.includes('--bg: #010203;') &&
    tintedHtml.includes('--accent2: #a78bfa80;') && tintedHtml.includes('--ink: #e8edf7;') &&
    !tintedHtml.includes('#38bdf8'),
    W, 'token 覆盖未正确写入 CSS 或污染了未覆盖令牌'
  );
  check(
    ui.parse('theme mint\ntoken accent #111\ntoken accent #222').tokens.accent === '#222',
    W, '后写的 token 应覆盖先写的'
  );

  // 含 token 的 JSON / DSL 往返
  const tintedProj = ui.toJsonProject(tinted);
  check(
    JSON.stringify(Object.keys(tintedProj)) === JSON.stringify(['dsl', 'theme', 'tokens', 'nodes']) &&
    tintedProj.tokens.accent === '#ff0',
    W, '含 token 的 JSON 导出结构错误'
  );
  const tintedDsl = ui.serializeDsl(ui.fromJsonProject(JSON.stringify(tintedProj)));
  check(
    tintedDsl.startsWith('theme aurora\ntoken bg #010203\ntoken accent #ff0\ntoken accent2 #a78bfa80\n'),
    W, 'token 序列化顺序或格式错误'
  );
  check(
    JSON.stringify(ui.toJsonProject(tintedDsl)) === JSON.stringify(tintedProj) && ui.compile(tintedDsl).html === tintedHtml,
    W, '含 token 的 JSON 往返不一致'
  );

  // 旧版 JSON（无 tokens 字段）仍可导入，序列化不产生 token 行
  const legacy = ui.fromJsonProject(JSON.stringify({
    dsl: 'code2ui/v1', theme: 'mint', nodes: [{ type: 'text', args: ['hi'] }]
  }));
  check(
    JSON.stringify(legacy.tokens) === '{}' && !ui.serializeDsl(legacy).split('\n').some((l) => l.startsWith('token ')),
    W, '旧版 JSON（无 tokens）兼容性被破坏'
  );

  // 组件库提示词：确定性、覆盖全部主题 / 令牌 / 组件 / 容器，参数个数与 SPECS 一致
  const prompt = ui.buildPrompt();
  check(
    prompt === ui.buildPrompt() &&
    sha256(prompt) === '91808a646bf112b792d20412fe179ec9fb45184507f623087a4640d80840444e',
    W, '组件库提示词确定性哈希偏离基准'
  );
  check(
    Object.keys(ui.THEMES).every((t) => prompt.includes(t)) &&
    ui.TOKEN_KEYS.every((k) => prompt.includes(k)) &&
    Object.keys(ui.SPECS).every((k) => prompt.includes(`- ${k}（`) && prompt.includes(ui.LEAF_DOC[k])) &&
    ui.CONTAINERS.every((k) => prompt.includes(`- ${k} `)),
    W, '组件库提示词未覆盖全部主题 / 令牌 / 组件 / 容器'
  );
  check(
    prompt.includes('- progress（2 个参数）') && prompt.includes('- bullets（1–16 个参数）') &&
    prompt.includes('- divider（0 个参数）') && prompt.includes('- button（1–2 个参数）'),
    W, '组件库提示词的参数个数说明与 SPECS 不一致'
  );
  check(
    prompt.includes('## 示例\n' + ui.PRESETS.report.trimEnd()) && !/<script\b/i.test(ui.compile(ui.PRESETS.report).html),
    W, '组件库提示词示例缺失或示例不可编译'
  );
}

function regressVideo(check) {
  const W = 'regress/code2video';
  const v = loadPure('demos/code2video/index.html', ['PRESETS', 'U', 'compileScript', 'recordFrame', 'createRecorder']);

  const VW = 1280, VH = 720;
  const opsOf = (name, t) => v.recordFrame(v.PRESETS[name], t, VW, VH);
  const joined = (ops) => ops.join('\n');

  // 记录器语义：方法 / 属性赋值 / 渐变 / 文本测量按顺序进入指令流，数值保留 6 位小数
  const tiny = 'function render(ctx, t, W, H, U) {' +
    ' ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);' +
    ' const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "a"); g.addColorStop(1, "b");' +
    ' ctx.fillStyle = g; ctx.fillRect(0, 0, 1 / 3, 2 / 3);' +
    ' ctx.font = "600 15px mono"; ctx.fillText(U.rgba("#38bdf8", 0.5), 10, 20); }';
  const tinyOps = v.recordFrame(tiny, 0.25, VW, VH);
  check(
    JSON.stringify(tinyOps) === JSON.stringify([
      'set fillStyle("#fff")', 'fillRect(0,0,1280,720)',
      'createLinearGradient(0,0,0,720)', 'grad#1.addColorStop(0,"a")', 'grad#1.addColorStop(1,"b")',
      'set fillStyle(grad#1)', 'fillRect(0,0,0.333333,0.666667)',
      'set font("600 15px mono")', 'fillText("rgba(56,189,248,0.5)",10,20)'
    ]),
    W, `记录器指令流语义错误：${JSON.stringify(tinyOps)}`
  );

  // 两个预设的关键帧（t = 0 / 0.5 / 0.9）：指令条数与 sha256 锁定
  const GOLD = {
    gradient: {
      0: ['5b796ecdce325515371abe31cd59dc9399537a12e1a2f82bc1f49611b0520f41', 432],
      0.5: ['b1a2a10cdf88208110069376e31321afea50d1e2fbaa1a7a0dcd87986b10f103', 432],
      0.9: ['2adf000e60087269a59393bae956f7550869f32bfa5d6c2aacd4c96cbeba0cf1', 432]
    },
    sinecity: {
      0: ['7c985f04879ad51844efaa741f28847485ed5716613d3abc6c0a979f86884e8e', 171],
      0.5: ['7698fc735e03b4fb63f1802247db63a2da778dea5b80fa590d3ccb5dd7fc1ea0', 171],
      0.9: ['d8dd8f542610f3cc1976d29904a8cdd81c178629249b7a4cc066264df669a17a', 171]
    }
  };
  for (const name of Object.keys(GOLD)) {
    for (const t of Object.keys(GOLD[name]).map(Number)) {
      const ops = opsOf(name, t);
      const [hash, count] = GOLD[name][t];
      check(
        ops.length === count && sha256(joined(ops)) === hash,
        W, `预设 ${name} 在 t=${t} 的帧指令序列偏离基准（${ops.length} 条）`
      );
    }
  }

  // 确定性：同一脚本同一时刻重复记录逐条一致；不同 t 必须产生不同的绘图指令
  check(
    joined(opsOf('gradient', 0.5)) === joined(opsOf('gradient', 0.5)) &&
    joined(opsOf('sinecity', 0.9)) === joined(opsOf('sinecity', 0.9)),
    W, '同一脚本同一时刻重复记录的指令流不一致'
  );
  check(
    joined(opsOf('gradient', 0)) !== joined(opsOf('gradient', 0.5)) &&
    joined(opsOf('gradient', 0.5)) !== joined(opsOf('gradient', 0.9)) &&
    joined(opsOf('sinecity', 0)) !== joined(opsOf('sinecity', 0.9)),
    W, '不同的 t 应产生不同的绘图指令（帧必须是 t 的函数）'
  );

  // 指令流内容抽查：关键文案 / 公式药丸 / 地面渐变确实被画出来
  const gradOps = opsOf('gradient', 0.5);
  check(
    gradOps.includes('fillText("Gradient Descent",64,92)') &&
    gradOps.includes('fillText("θ ← θ − η · ∇L(θ)",886,82)') &&
    gradOps.includes('fillText("loss = 0.158",886,126)'),
    W, 'gradient 预设关键帧缺少标题 / 公式药丸 / 损失读数指令'
  );
  const sineOps = opsOf('sinecity', 0.9);
  check(
    sineOps.includes('fillText("SINE CITY",56,84)') &&
    sineOps.includes('createLinearGradient(0,576,0,720)'),
    W, 'sinecity 预设关键帧缺少标题或地面渐变指令'
  );

  // 画布状态纪律：每帧内 save / restore 必须配对，避免样式泄漏到下一帧
  for (const name of Object.keys(GOLD)) {
    const ops = opsOf(name, 0.5);
    const saves = ops.filter((o) => o === 'save()').length;
    const restores = ops.filter((o) => o === 'restore()').length;
    check(saves > 0 && saves === restores, W, `${name} 的 save / restore 不配对（${saves} / ${restores}）`);
  }

  // 编译错误：无 render 给出中文提示，语法错误直接抛出
  check(
    throwsWith(() => v.recordFrame('// 没有函数', 0, VW, VH), '必须声明 render(ctx, t, W, H, U) 函数'),
    W, '缺少 render 函数时应报错'
  );
  const throwsAny = (fn) => { try { fn(); return false; } catch { return true; } };
  check(throwsAny(() => v.recordFrame('function render( {', 0, VW, VH)), W, '语法错误脚本应抛错');
}

function regress3d(check) {
  const W = 'regress/code23d';
  const d3 = loadPure('demos/code23d/index.html', [
    'PLA_DENSITY_G_CM3', 'SLICE_BINS', 'analyzeSolid', 'mergeSolids', 'massGrams',
    'triAboveMean', 'heightSlices', 'mergeHeightSlices', 'slicePercents', 'nonManifoldNote'
  ]);

  const box = (x0, y0, z0, x1, y1, z1) => {
    const pos = Float32Array.from([
      x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0,
      x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1
    ]);
    const idx = Uint16Array.from([
      0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7,
      0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2,
      0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5
    ]);
    return { pos, idx };
  };
  const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

  const b = box(0, 0, 0, 10, 20, 30);
  const s = d3.analyzeSolid(b.pos, b.idx);
  check(
    s && s.tris === 12 && s.verts === 8 && s.open === 0 && s.nonManifold === 0 && s.checked === true,
    W, '10×20×30 长方体：三角面 / 顶点 / 水密性计数错误'
  );
  check(near(s.vol, 6000) && near(s.area, 2200), W, `长方体体积 / 表面积错误：${s.vol} / ${s.area}`);
  check(
    s.centroid && near(s.centroid[0], 5) && near(s.centroid[1], 10) && near(s.centroid[2], 15),
    W, `长方体重心错误：[${s.centroid}]`
  );
  check(
    d3.PLA_DENSITY_G_CM3 === 1.24 && d3.massGrams(6000).toFixed(2) === '7.44',
    W, `PLA 质量估算错误：${d3.massGrams(6000)}`
  );

  // 反向缠绕：体积取绝对值，重心不受绕序影响
  const flipIdx = Uint16Array.from(b.idx);
  for (let i = 0; i < flipIdx.length; i += 3) {
    const t = flipIdx[i + 1]; flipIdx[i + 1] = flipIdx[i + 2]; flipIdx[i + 2] = t;
  }
  const sf = d3.analyzeSolid(b.pos, flipIdx);
  check(
    near(sf.vol, 6000) && near(sf.centroid[0], 5) && near(sf.centroid[1], 10) && near(sf.centroid[2], 15),
    W, '反向缠绕应保持体积与重心不变'
  );

  // 四面体：非长方体也能算对（体积 = a³/6，重心 = 顶点均值）
  const tet = {
    pos: Float32Array.from([0, 0, 0, 100, 0, 0, 0, 100, 0, 0, 0, 100]),
    idx: Uint16Array.from([0, 2, 1, 0, 1, 3, 1, 2, 3, 0, 3, 2])
  };
  const st = d3.analyzeSolid(tet.pos, tet.idx);
  check(
    near(st.vol, 1e6 / 6, 1e-6) && near(st.area, 15000 + (Math.sqrt(3) / 2) * 10000, 1e-6) &&
    near(st.centroid[0], 25) && near(st.centroid[1], 25) && near(st.centroid[2], 25) && st.open === 0,
    W, `四面体体积 / 表面积 / 重心错误：${JSON.stringify(st)}`
  );

  // 未索引几何（挤出几何常见）：逐三角形直接读取，结果与索引几何一致
  const niPos = new Float32Array(b.idx.length * 3);
  for (let k = 0; k < b.idx.length; k++) {
    const vi = b.idx[k];
    niPos[k * 3] = b.pos[vi * 3]; niPos[k * 3 + 1] = b.pos[vi * 3 + 1]; niPos[k * 3 + 2] = b.pos[vi * 3 + 2];
  }
  const sn = d3.analyzeSolid(niPos, null);
  check(
    near(sn.vol, 6000) && near(sn.area, 2200) && sn.verts === 8 && sn.open === 0,
    W, '未索引几何的分析结果应与索引几何一致'
  );

  // 开放壳体（去掉顶面）：开放边 4
  const openArr = Array.from(b.idx);
  openArr.splice(6, 6);
  const so = d3.analyzeSolid(b.pos, Uint16Array.from(openArr));
  check(so.open === 4 && so.nonManifold === 0 && so.tris === 10, W, `开放边计数错误：${JSON.stringify(so)}`);

  // 重复面 → 非流形边 5（对角边 4 次 + 四条外边各 3 次）
  const sd = d3.analyzeSolid(b.pos, Uint16Array.from([...b.idx, 0, 2, 1, 0, 3, 2]));
  check(sd.open === 0 && sd.nonManifold === 5, W, `非流形边计数错误：${JSON.stringify(sd)}`);

  // 多网格合并：体积相加，重心按体积加权
  const mEq = d3.mergeSolids([
    d3.analyzeSolid(...Object.values(box(0, 0, 0, 10, 10, 10))),
    d3.analyzeSolid(...Object.values(box(20, 0, 0, 30, 10, 10)))
  ]);
  check(
    mEq && near(mEq.vol, 2000) && near(mEq.area, 1200) && near(mEq.tris, 24) && near(mEq.verts, 16) &&
    near(mEq.centroid[0], 15) && near(mEq.centroid[1], 5) && near(mEq.centroid[2], 5),
    W, `等体积合并重心错误：${JSON.stringify(mEq)}`
  );
  const mW = d3.mergeSolids([
    d3.analyzeSolid(...Object.values(box(0, 0, 0, 10, 20, 30))),
    d3.analyzeSolid(...Object.values(box(0, 0, 0, 10, 10, 10)))
  ]);
  check(
    near(mW.vol, 7000) && near(mW.centroid[1], 65 / 7) && near(mW.centroid[2], 95 / 7),
    W, `不等体积合并重心未按体积加权：${JSON.stringify(mW.centroid)}`
  );

  // 退化面（三顶点按坐标焊接后重合的零面积三角形，如 LatheGeometry 轴心极点 / ExtrudeGeometry 倒角接缝）：
  // 不参与边计数，但单独计数备查；体积 / 表面积不变
  const sdeg = d3.analyzeSolid(b.pos, Uint16Array.from([...b.idx, 0, 0, 1]));
  check(
    sdeg.tris === 13 && sdeg.degenerate === 1 && sdeg.open === 0 && sdeg.nonManifold === 0 &&
    near(sdeg.vol, 6000) && near(sdeg.area, 2200),
    W, `退化三角形应被忽略并计数：${JSON.stringify(sdeg)}`
  );

  // 仿 LatheGeometry 拓扑（与 three r170 的顶点 / 索引生成顺序一致）：
  // 闭合轮廓 [[0,-5],[10,0],[0,5]] 绕轴 8 段 → 两个正八棱锥底对底
  const lathe = (points, segments) => {
    const pos = new Float32Array((segments + 1) * points.length * 3);
    let k = 0;
    for (let i = 0; i <= segments; i++) {
      const phi = (i / segments) * Math.PI * 2, sn = Math.sin(phi), cs = Math.cos(phi);
      for (const [r, y] of points) { pos[k++] = r * sn; pos[k++] = y; pos[k++] = r * cs; }
    }
    const idx = [];
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < points.length - 1; j++) {
        const base = j + i * points.length;
        idx.push(base, base + points.length, base + 1, base + points.length + 1, base + 1, base + points.length);
      }
    }
    return { pos, idx: Uint16Array.from(idx) };
  };
  const spindle = lathe([[0, -5], [10, 0], [0, 5]], 8);
  const ss = d3.analyzeSolid(spindle.pos, spindle.idx);
  const octArea = 0.5 * 8 * 100 * Math.sin(Math.PI / 4);
  const coneVol = (octArea * 5) / 3;
  const slant = Math.hypot(10 * Math.cos(Math.PI / 8), 5);
  const lateral = 2 * 8 * 0.5 * (2 * 10 * Math.sin(Math.PI / 8)) * slant;
  check(
    ss.tris === 32 && ss.verts === 10 && ss.degenerate === 16 && ss.open === 0 && ss.nonManifold === 0 &&
    near(ss.vol, coneVol * 2, 1e-5) && near(ss.area, lateral, 1e-5) &&
    ss.centroid && near(ss.centroid[0], 0, 1e-9) && near(ss.centroid[1], 0, 1e-9) && near(ss.centroid[2], 0, 1e-9),
    W, `旋转体极点退化面处理错误：${JSON.stringify(ss)}`
  );
  // 反向轮廓（法线朝内）：体积取绝对值、重心不变
  const spindleRev = lathe([[0, 5], [10, 0], [0, -5]], 8);
  const sr = d3.analyzeSolid(spindleRev.pos, spindleRev.idx);
  check(
    near(sr.vol, ss.vol) && near(sr.area, ss.area) && near(sr.centroid[1], 0, 1e-9) &&
    sr.open === 0 && sr.nonManifold === 0 && sr.degenerate === 16,
    W, `反向轮廓的旋转体应与正向等价：${JSON.stringify(sr)}`
  );
  // 合并多网格时退化面计数累加
  const mDeg = d3.mergeSolids([d3.analyzeSolid(b.pos, b.idx), ss]);
  check(
    mDeg.tris === 44 && mDeg.verts === 18 && mDeg.degenerate === 16 && mDeg.open === 0 && mDeg.nonManifold === 0 &&
    near(mDeg.vol, 6000 + ss.vol) && near(mDeg.area, 2200 + ss.area),
    W, `合并网格的退化面 / 体积 / 表面积错误：${JSON.stringify(mDeg)}`
  );

  // 确定性哈希：同一组输入永远得到同一组物理量
  const lock = JSON.stringify({
    box: { tris: s.tris, verts: s.verts, vol: s.vol, area: s.area, centroid: s.centroid, open: s.open, nonManifold: s.nonManifold },
    tet: { vol: st.vol, area: st.area, centroid: st.centroid, open: st.open, nonManifold: st.nonManifold },
    merge: { tris: mEq.tris, verts: mEq.verts, vol: mEq.vol, area: mEq.area, centroid: mEq.centroid },
    weighted: mW.centroid,
    open: { tris: so.tris, open: so.open, nonManifold: so.nonManifold },
    nonmanifold: { tris: sd.tris, open: sd.open, nonManifold: sd.nonManifold },
    mass: d3.massGrams(6000).toFixed(6)
  });
  check(
    sha256(lock) === '72b851fa652f8095a2365d517e78aab80bbdbbc424e5a56b70c2d376ceb5113a',
    W, '几何 / 物理质检确定性哈希偏离基准'
  );

  // 退化面 / 旋转体极点的确定性哈希（新增能力单独锁定，旧基准保持不动）
  const lockDeg = JSON.stringify({
    sdeg: { tris: sdeg.tris, verts: sdeg.verts, degenerate: sdeg.degenerate, open: sdeg.open, nonManifold: sdeg.nonManifold, vol: sdeg.vol, area: sdeg.area },
    spindle: { tris: ss.tris, verts: ss.verts, degenerate: ss.degenerate, open: ss.open, nonManifold: ss.nonManifold, vol: ss.vol, area: ss.area, centroid: ss.centroid },
    reversed: { vol: sr.vol, area: sr.area, centroid: sr.centroid, open: sr.open, nonManifold: sr.nonManifold, degenerate: sr.degenerate },
    merge: { tris: mDeg.tris, verts: mDeg.verts, degenerate: mDeg.degenerate, vol: mDeg.vol, area: mDeg.area }
  });
  check(
    sha256(lockDeg) === '13aec57962e1755dd38b11dff24b0525ccab781a3b4c6119772991fb01fc5f22',
    W, '退化面 / 旋转体极点质检确定性哈希偏离基准'
  );

  // 分层体积 / 重心高度（按包围盒 y 范围等分 SLICE_BINS 层）：解析积分的闭式 + 解析对照 + 合并 + 哈希
  check(s.minY === 0 && s.maxY === 20 && ss.minY === -5 && ss.maxY === 5, W,
    `analyzeSolid 的 y 范围错误：box ${s.minY}–${s.maxY} / spindle ${ss.minY}–${ss.maxY}`);

  // 三角形上 (y−Y)⁺ 的面积平均：0 / 3 / 1 / 2 个正顶点的闭式
  check(
    d3.triAboveMean(-1, -2, -3) === 0 && d3.triAboveMean(2, 2, 2) === 2 &&
    near(d3.triAboveMean(1, -1, -1), 1 / 12) && near(d3.triAboveMean(1, 1, -1), 5 / 12) &&
    near(d3.triAboveMean(-1, 1, -1), 1 / 12) && near(d3.triAboveMean(1, 0, -1), 1 / 6),
    W, 'triAboveMean 闭式错误'
  );

  // 长方体 10×20×30：8 层每层 750（体积 6000），百分比按最大余数法取整且总和 100
  const bs = d3.heightSlices(b.pos, b.idx, 8);
  check(
    bs && bs.minY === 0 && bs.maxY === 20 && bs.bins === 8 && d3.SLICE_BINS === 8 &&
    bs.volumes.every((v) => near(v, 750, 1e-6)) && near(bs.total, 6000, 1e-6),
    W, `长方体 8 层体积错误：${bs && bs.volumes.join(',')}`
  );
  const bPct = d3.slicePercents(bs.volumes);
  check(
    bPct.join(',') === '13,13,13,13,12,12,12,12' && bPct.reduce((a, b) => a + b, 0) === 100,
    W, `长方体分层百分比错误：${bPct.join(',')}`
  );

  // 四面体：截面面积 (100−y)²/2，V(Y) = (100³ − (100−Y)³)/6 → 2 层体积 875000/6 与 125000/6（87.5% : 12.5%）
  const ts = d3.heightSlices(tet.pos, tet.idx, 2);
  const tPct = ts ? d3.slicePercents(ts.volumes) : [];
  check(
    ts && near(ts.volumes[0], 875000 / 6, 1e-3) && near(ts.volumes[1], 125000 / 6, 1e-3) &&
    near(ts.total, 1e6 / 6, 1e-3) && tPct.reduce((a, b) => a + b, 0) === 100 &&
    Math.abs(tPct[0] - 87.5) <= 1,
    W, `四面体分层体积错误：${ts && ts.volumes.join(',')} / ${tPct.join(',')}`
  );

  // 反向缠绕 / 反向轮廓：分层体积不受绕序影响（符号归一）；双锥旋转体关于中面对称、上下各半
  const vsF = d3.heightSlices(spindle.pos, spindle.idx, 8);
  const vsR = d3.heightSlices(spindleRev.pos, spindleRev.idx, 8);
  const vsF2 = d3.heightSlices(spindle.pos, spindle.idx, 2);
  check(
    vsF.volumes.every((v, i) => near(v, vsR.volumes[i], 1e-4)) && near(vsF.total, ss.vol, 1e-4) &&
    vsF.volumes.every((v, i) => near(v, vsF.volumes[vsF.volumes.length - 1 - i], 1e-6)) &&
    vsF2.volumes.every((v) => near(v, ss.vol / 2, 1e-4)),
    W, `旋转体分层体积错误（双锥应关于中面对称、2 层各占一半）：${vsF.volumes.join(',')}`
  );

  // 未索引几何：分层体积与索引几何一致
  const niS = d3.heightSlices(niPos, null, 8);
  check(
    niS && niS.volumes.every((v, i) => near(v, bs.volumes[i], 1e-6)) && near(niS.total, 6000, 1e-6),
    W, '未索引几何的分层体积应与索引几何一致'
  );

  // 多网格合并：两个 10³ 立方体上下叠放（共用 0–20 的 y 范围）→ 下层 1000 / 上层 1000
  const halfA = box(0, 0, 0, 10, 10, 10);
  const halfB = box(0, 10, 0, 10, 20, 10);
  const mStack = d3.mergeHeightSlices([
    d3.heightSlices(halfA.pos, halfA.idx, 2, 0, 20),
    d3.heightSlices(halfB.pos, halfB.idx, 2, 0, 20)
  ]);
  check(
    mStack && near(mStack.volumes[0], 1000, 1e-6) && near(mStack.volumes[1], 1000, 1e-6) &&
    d3.slicePercents(mStack.volumes).join(',') === '50,50',
    W, `合并网格的分层体积错误：${mStack && mStack.volumes.join(',')}`
  );
  check(
    d3.mergeHeightSlices([
      d3.heightSlices(halfA.pos, halfA.idx, 2, 0, 20),
      d3.heightSlices(halfB.pos, halfB.idx, 4, 0, 20)
    ]) === null && d3.heightSlices(halfA.pos, halfA.idx, 1) === null &&
    d3.slicePercents([1, 1, 1]).join(',') === '34,33,33' && d3.slicePercents([0, 0]).join(',') === '0,0',
    W, '分层参数不一致 / 层数 < 2 应返回 null，最大余数法分配错误'
  );

  // 分层质检确定性哈希
  const lockSlice = JSON.stringify({
    box: bs.volumes, boxPct: bPct,
    tet: ts.volumes, tetPct: tPct,
    spindle: vsF.volumes, spindlePct: d3.slicePercents(vsF.volumes),
    merged: mStack.volumes
  });
  check(
    sha256(lockSlice) === 'f8d19446b4ec38e0e91fff8d34e93885df661c85eeea9d9fdec820ac23d5cddb',
    W, '分层质量质检确定性哈希偏离基准'
  );

  // 非流形可读诊断：把重合边拆成「重复面（焊接后三顶点完全相同的多余三角形，可自动去重）」与
  // 「真非流形边（去掉重复面后仍 >2 面共享）」，并给出首个问题坐标（重复面取面心、真非流形边取边中点）
  check(
    s.dupFaces === 0 && s.nmEdges === 0 && s.dupEdges === 0 && s.dupAt === null && s.nmAt === null &&
    d3.nonManifoldNote(s) === '',
    W, '水密长方体不应产生非流形诊断'
  );
  check(
    sd.dupFaces === 2 && sd.nmEdges === 0 && sd.dupEdges === 5 && sd.nonManifold === 5 &&
    sd.dupAt && near(sd.dupAt[0], 20 / 3, 1e-6) && near(sd.dupAt[1], 20 / 3, 1e-6) && near(sd.dupAt[2], 0, 1e-9) &&
    sd.nmAt === null,
    W, `重复面诊断错误：${JSON.stringify({ dupFaces: sd.dupFaces, nmEdges: sd.nmEdges, dupEdges: sd.dupEdges, dupAt: sd.dupAt })}`
  );
  check(
    d3.nonManifoldNote(sd) === '重复面 2 处（可自动去重）@ (6.7, 6.7, 0.0)',
    W, `重复面诊断文案错误：${d3.nonManifoldNote(sd)}`
  );

  // 真非流形边：box 的边 0–1 再挂一片「鳍」三角形（新顶点 8 在 (0,−10,0)），不是任何面的重复
  const finPos = new Float32Array([...b.pos, 0, -10, 0]);
  const finIdx = Uint16Array.from([...b.idx, 0, 1, 8]);
  const sfin = d3.analyzeSolid(finPos, finIdx);
  check(
    sfin.open === 2 && sfin.nonManifold === 1 && sfin.nmEdges === 1 && sfin.dupFaces === 0 && sfin.dupEdges === 0 &&
    sfin.nmAt && near(sfin.nmAt[0], 5) && near(sfin.nmAt[1], 0) && near(sfin.nmAt[2], 0) && sfin.dupAt === null,
    W, `真非流形边诊断错误：${JSON.stringify({ open: sfin.open, nonManifold: sfin.nonManifold, nmEdges: sfin.nmEdges, nmAt: sfin.nmAt })}`
  );
  check(
    d3.nonManifoldNote(sfin) === '真非流形边 1 条 @ (5.0, 0.0, 0.0)',
    W, `真非流形诊断文案错误：${d3.nonManifoldNote(sfin)}`
  );

  // 混合：重复面 + 真非流形边同时存在（重复 z=0 面 + 鳍；边 0–1 已被重复面变成重合边，鳍再加入不新增重合边数）
  const smix = d3.analyzeSolid(finPos, Uint16Array.from([...b.idx, 0, 2, 1, 0, 3, 2, 0, 1, 8]));
  check(
    smix.dupFaces === 2 && smix.nmEdges === 1 && smix.dupEdges === 4 && smix.nonManifold === 5 && smix.open === 2 &&
    smix.nmAt && near(smix.nmAt[0], 5) && smix.dupAt && near(smix.dupAt[0], 20 / 3, 1e-6),
    W, `混合非流形诊断错误：${JSON.stringify({ dupFaces: smix.dupFaces, nmEdges: smix.nmEdges, dupEdges: smix.dupEdges, nonManifold: smix.nonManifold, open: smix.open })}`
  );
  check(
    d3.nonManifoldNote(smix) === '真非流形边 1 条 @ (5.0, 0.0, 0.0) · 重复面 2 处（可自动去重）@ (6.7, 6.7, 0.0)',
    W, `混合非流形诊断文案错误：${d3.nonManifoldNote(smix)}`
  );

  // 同一面出现三次：多出的两次都计入重复面，去掉重复后仍是水密
  const s3 = d3.analyzeSolid(b.pos, Uint16Array.from([...b.idx, 0, 2, 1, 0, 2, 1]));
  check(
    s3.dupFaces === 2 && s3.nmEdges === 0 && s3.dupEdges === 3 && s3.nonManifold === 3 && s3.open === 0,
    W, `三次重复面的诊断错误：${JSON.stringify({ dupFaces: s3.dupFaces, nmEdges: s3.nmEdges, dupEdges: s3.dupEdges, nonManifold: s3.nonManifold })}`
  );

  // 合并多网格：重复面 / 真非流形边计数累加，首个坐标取首个非空（与输入顺序无关）
  const mDiagA = d3.mergeSolids([s, sd, sfin]);
  const mDiagB = d3.mergeSolids([sfin, sd, s]);
  check(
    mDiagA.dupFaces === 2 && mDiagA.nmEdges === 1 && mDiagA.dupEdges === 5 &&
    mDiagA.nmAt && mDiagA.nmAt[0] === sfin.nmAt[0] && mDiagA.dupAt && mDiagA.dupAt[0] === sd.dupAt[0] &&
    mDiagB.nmAt[0] === sfin.nmAt[0] && mDiagB.dupAt[0] === sd.dupAt[0] &&
    d3.nonManifoldNote(mDiagA) === d3.nonManifoldNote(mDiagB),
    W, `合并网格的非流形诊断聚合错误：${JSON.stringify({ dupFaces: mDiagA.dupFaces, nmEdges: mDiagA.nmEdges, dupAt: mDiagA.dupAt, nmAt: mDiagA.nmAt })}`
  );
  check(
    d3.nonManifoldNote(null) === '' && d3.nonManifoldNote({ checked: false }) === '',
    W, '未检查 / 空结果不应输出非流形诊断'
  );

  // 非流形诊断确定性哈希
  const lockDiag = JSON.stringify({
    clean: { dupFaces: s.dupFaces, dupEdges: s.dupEdges, nmEdges: s.nmEdges, dupAt: s.dupAt, nmAt: s.nmAt, note: d3.nonManifoldNote(s) },
    dup: { dupFaces: sd.dupFaces, dupEdges: sd.dupEdges, nmEdges: sd.nmEdges, dupAt: sd.dupAt, nmAt: sd.nmAt, note: d3.nonManifoldNote(sd) },
    fin: { dupFaces: sfin.dupFaces, dupEdges: sfin.dupEdges, nmEdges: sfin.nmEdges, dupAt: sfin.dupAt, nmAt: sfin.nmAt, note: d3.nonManifoldNote(sfin) },
    mix: { dupFaces: smix.dupFaces, dupEdges: smix.dupEdges, nmEdges: smix.nmEdges, dupAt: smix.dupAt, nmAt: smix.nmAt, note: d3.nonManifoldNote(smix) },
    triple: { dupFaces: s3.dupFaces, dupEdges: s3.dupEdges, nmEdges: s3.nmEdges, nonManifold: s3.nonManifold }
  });
  check(
    sha256(lockDiag) === '03f53919ae45c22b17a22a07db228ebb2ff61e4f2fa4eb56018d0ead42a27814',
    W, '非流形诊断确定性哈希偏离基准'
  );
}

function regressSvg(check) {
  const W = 'regress/code2svg';
  const s = loadPure('demos/code2svg/index.html', ['W', 'H', 'PALETTES', 'BRUSHES', 'CUSTOM_BRUSH_SRC', 'compileBrush', 'generateSVG', 'sha256Hex']);

  // 画布尺寸与配色表
  check(s.W === 900 && s.H === 1200, W, `画布尺寸偏离基准：${s.W}x${s.H}`);
  check(
    ['aurora', 'ember', 'mono'].every((k) => s.PALETTES[k] && typeof s.PALETTES[k].glow === 'string'),
    W, '配色表缺少 aurora / ember / mono'
  );

  // 默认输出锁定：字符数 + sha256（seed 20261213 / aurora / 280）
  const def = s.generateSVG(20261213, 'aurora', 280);
  check(
    def.length === 214660 &&
    sha256(def) === '2793053edc0478744cfe36cda9ff4c45b4d94f4ce635c643351352c4d658a74f',
    W, `默认输出偏离基准（${def.length} 字符）`
  );

  // 页面内纯 JS SHA-256 必须与 Node crypto 逐字节一致（浏览器显示的指纹可被回归复核）
  check(s.sha256Hex(def) === sha256(def), W, '页面内 sha256Hex 与 Node crypto 不一致（默认 SVG）');
  check(
    s.sha256Hex('') === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' &&
    s.sha256Hex('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    W, 'sha256Hex 标准向量（空串 / "abc"）错误'
  );
  check(
    s.sha256Hex('code→anything · 矢量') === sha256('code→anything · 矢量'),
    W, 'sha256Hex 多字节 UTF-8 编码错误'
  );
  for (const n of [55, 56, 63, 64, 65]) {
    const str = 'a'.repeat(n);
    check(s.sha256Hex(str) === sha256(str), W, `sha256Hex 在 ${n} 字节边界错误`);
  }

  // 确定性：同输入重复生成逐字节一致；换种子 / 配色 / 线条数都会改变输出
  check(s.generateSVG(20261213, 'aurora', 280) === def, W, '同输入重复生成不一致');
  const ember = s.generateSVG(20261213, 'ember', 280);
  const other = s.generateSVG(20261214, 'aurora', 280);
  const mono60 = s.generateSVG(20261213, 'mono', 60);
  check(def !== ember && def !== other && def !== mono60, W, '换种子 / 配色 / 线条数应改变输出');

  // 结构：900×1200 viewBox、每条线一个 path、无 NaN / undefined / Infinity、标题行正确
  check(
    def.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1200" width="900" height="1200"') &&
    def.trimEnd().endsWith('</svg>'),
    W, 'SVG 头尾结构偏离基准'
  );
  check(!/NaN|undefined|Infinity/.test(def), W, 'SVG 中出现 NaN / undefined / Infinity');
  check(
    (def.match(/<path /g) || []).length === 280 && (mono60.match(/<path /g) || []).length === 60,
    W, '线条数应与 <path> 数一致（280 / 60）'
  );
  check(def.includes('seed 20261213 · aurora · 280 strokes'), W, '标题行缺少 seed / palette / count 文案');

  // 未知配色回退 aurora（颜色用 aurora，文案仍记录输入 key）
  const fallback = s.generateSVG(20261213, 'nope', 280);
  check(
    fallback.includes(s.PALETTES.aurora.glow) && fallback.includes('· nope ·'),
    W, '未知配色应回退 aurora'
  );

  // 确定性哈希锁：四个代表输出 + 字符数
  const lock = JSON.stringify({
    def: sha256(def),
    ember: sha256(ember),
    seed: sha256(other),
    mono60: sha256(mono60),
    len: [def.length, ember.length, other.length, mono60.length]
  });
  check(
    sha256(lock) === 'e68fd6a4b4549c0267591d3fad1aacf0e59839e061d3286f3cefb88084b251d3',
    W, 'code2svg 确定性哈希偏离基准'
  );

  // 笔触即程序：三支纯函数笔触 marks(pts, w, op, color) → SVG 元素串
  const bnames = Object.keys(s.BRUSHES);
  check(
    bnames.join(',') === 'line,ribbon,bead' &&
    bnames.every((k) => typeof s.BRUSHES[k].label === 'string' && s.BRUSHES[k].label.length > 0 &&
      typeof s.BRUSHES[k].marks === 'function'),
    W, `笔触集合偏离基准：${bnames.join(',')}`
  );
  check(
    s.BRUSHES.line.marks([[0, 0], [10, 10]], 1, 0.5, '#fff') ===
      '<path d="M0.0 0.0L10.0 10.0" fill="none" stroke="#fff" stroke-width="1.00" stroke-opacity="0.50" stroke-linecap="round"/>' &&
    s.BRUSHES.ribbon.marks([[0, 0], [10, 10]], 1, 0.5, '#fff') ===
      '<path d="M-0.1 0.1L9.9 10.1L10.1 9.9L0.1 -0.1Z" fill="#fff" fill-opacity="0.50" stroke="none"/>' &&
    s.BRUSHES.bead.marks([[0, 0], [10, 10], [20, 20]], 1, 0.5, '#fff') ===
      '<circle cx="0.0" cy="0.0" r="1.05" fill="#fff" fill-opacity="0.50"/><circle cx="20.0" cy="20.0" r="1.05" fill="#fff" fill-opacity="0.50"/>',
    W, '笔触 marks 纯函数输出偏离基准'
  );

  // 未知笔触回退 line（与默认输出逐字节一致）
  check(s.generateSVG(20261213, 'aurora', 280, 'nope') === def, W, '未知笔触应回退 line');

  // 飘带 / 点彩：确定性、互不相同、无坏值、结构与标题
  const ribbon = s.generateSVG(20261213, 'aurora', 280, 'ribbon');
  const bead = s.generateSVG(20261213, 'aurora', 280, 'bead');
  check(
    s.generateSVG(20261213, 'aurora', 280, 'ribbon') === ribbon &&
    s.generateSVG(20261213, 'aurora', 280, 'bead') === bead &&
    ribbon !== def && bead !== def && ribbon !== bead,
    W, '飘带 / 点彩重复生成应一致且互不相同'
  );
  check(
    !/NaN|undefined|Infinity/.test(ribbon) && !/NaN|undefined|Infinity/.test(bead) &&
    ribbon.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1200" width="900" height="1200"') &&
    ribbon.trimEnd().endsWith('</svg>') && bead.trimEnd().endsWith('</svg>'),
    W, '飘带 / 点彩输出结构或数值异常'
  );
  check(
    (ribbon.match(/<path /g) || []).length === 280 && ribbon.includes('Z" fill="#') &&
    (bead.match(/<path /g) || []).length === 0 &&
    (bead.match(/<circle cx="[^"]+" cy="[^"]+" r="[^"]+" fill="#/g) || []).length > 280 &&
    def.includes('280 strokes</text>') && ribbon.includes('280 strokes · ribbon</text>') &&
    bead.includes('280 strokes · bead</text>'),
    W, '飘带 / 点彩的标记类型、数量或标题文案偏离基准'
  );

  // 同一轨迹换落墨：line 的第一条流线起点 = bead 的第一粒点（同一种子轨迹不变）
  const startLine = /<path d="M([\d.-]+) ([\d.-]+)L/.exec(def);
  const startBead = /<circle cx="([\d.-]+)" cy="([\d.-]+)" r="[\d.-]+" fill="#/.exec(bead);
  check(
    !!startLine && !!startBead && startLine[1] === startBead[1] && startLine[2] === startBead[2] &&
    startLine[1] === '102.7' && startLine[2] === '670.5',
    W, '换笔触后首条轨迹起点应保持一致（同一种子轨迹不变）'
  );

  // 页面内 sha256Hex 对非默认笔触输出同样与 Node crypto 一致
  check(
    s.sha256Hex(ribbon) === sha256(ribbon) && s.sha256Hex(bead) === sha256(bead),
    W, 'sha256Hex 与 Node crypto 不一致（飘带 / 点彩）'
  );

  // 笔触输出哈希锁 + 三笔触组合锁
  check(
    sha256(ribbon) === '4c99629edecc9e24812733dc3a2805b149f9f212afbb8d598635fed6d8c77fb8' &&
    sha256(bead) === 'a430a084a138324b10321daea4e0ff66aaab4778c4863b29b7c74af06e34d8a7',
    W, '飘带 / 点彩输出哈希偏离基准'
  );
  const lockBrush = JSON.stringify({
    line: sha256(def),
    ribbon: sha256(ribbon),
    bead: sha256(bead),
    len: [def.length, ribbon.length, bead.length]
  });
  check(
    sha256(lockBrush) === '54e72b4ebc0fe41a66fc31da3bdd42c3c146f8ab9a225f64523a7375af78a564',
    W, 'code2svg 三笔触组合哈希偏离基准'
  );

  // 自定义笔触程序（页面内可改写 marks）：默认程序可编译，三类错误各有可读文案
  const loadedCustom = s.compileBrush(s.CUSTOM_BRUSH_SRC);
  check(
    typeof loadedCustom.fn === 'function' && loadedCustom.err === undefined,
    W, 'CUSTOM_BRUSH_SRC 应能编译为笔触函数'
  );
  const errSyntax = s.compileBrush('let x = ;').err || '';
  const errType = s.compileBrush('return 42;').err || '';
  const errRuntime = s.compileBrush('throw new Error("boom");').err || '';
  check(
    errSyntax.includes('语法错误') &&
    errType.includes('必须返回 SVG 元素字符串') && errType.includes('number') &&
    errRuntime.includes('运行出错') && errRuntime.includes('boom') &&
    (s.compileBrush('').err || '').includes('必须返回 SVG 元素字符串'),
    W, 'compileBrush 错误分类（语法 / 返回值 / 运行）偏离基准'
  );

  // 自定义笔触输出：确定、与内置三支互异、结构正常、标题带 · custom
  const custom = s.generateSVG(20261213, 'aurora', 280, 'custom', loadedCustom.fn);
  check(
    s.generateSVG(20261213, 'aurora', 280, 'custom', loadedCustom.fn) === custom &&
    custom !== def && custom !== ribbon && custom !== bead &&
    !/NaN|undefined|Infinity/.test(custom) &&
    custom.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1200" width="900" height="1200"') &&
    custom.trimEnd().endsWith('</svg>') &&
    custom.includes('280 strokes · custom</text>') &&
    (custom.match(/<rect /g) || []).length > 280,
    W, '自定义笔触输出应确定、互异、结构正常且标题带 · custom'
  );

  // 未传合法笔触函数时回退 line（与默认输出逐字节一致）
  check(
    s.generateSVG(20261213, 'aurora', 280, 'custom') === def &&
    s.generateSVG(20261213, 'aurora', 280, 'custom', 'not-a-function') === def,
    W, '自定义笔触缺少合法函数时应回退 line'
  );

  // 同轨迹不变量：自定义笔触拿到的 pts 与内置笔触完全相同（首条流线起点 102.7, 670.5）
  const probeBrush = s.compileBrush(
    'return pts[0][0].toFixed(1) + "," + pts[0][1].toFixed(1) + "|" + pts[pts.length - 1][0].toFixed(1) + "," + pts[pts.length - 1][1].toFixed(1);'
  ).fn;
  const probeOut = s.generateSVG(20261213, 'aurora', 280, 'custom', probeBrush);
  check(
    probeOut.includes('\n102.7,670.5|') && probeOut.includes('280 strokes · custom</text>'),
    W, '自定义笔触与内置笔触应共享同一轨迹（首条流线起点 102.7, 670.5）'
  );

  // 页面内 sha256Hex 对自定义笔触输出同样与 Node crypto 一致 + 哈希锁 + 组合锁
  check(s.sha256Hex(custom) === sha256(custom), W, 'sha256Hex 与 Node crypto 不一致（自定义笔触）');
  check(
    sha256(custom) === '10cfea04d3c91b4f9da0d4a8bf0d926a71dcf0c19e9308f58ad2090eb6fb6823',
    W, '自定义笔触输出哈希偏离基准'
  );
  const lockCustom = JSON.stringify({
    code: sha256(s.CUSTOM_BRUSH_SRC),
    out: sha256(custom),
    len: [s.CUSTOM_BRUSH_SRC.length, custom.length]
  });
  check(
    sha256(lockCustom) === '7c28d16d80be3124df8c8a9dd49481fa30254303bc5491df837a7ba1e4a05e9d',
    W, 'code2svg 自定义笔触组合哈希偏离基准'
  );
}

function regressShader(check) {
  const W = 'regress/code2shader';
  const s = loadPure('demos/code2shader/index.html', [
    'PRESETS', 'FRAG_HEADER', 'VERTEX_SRC', 'buildFragment', 'parseShaderLog', 'sha256Hex'
  ]);

  // 预设：三个，各有中文 label 与 GLSL 源码；源码自带 main 与 gl_FragColor，不重复声明 precision / uniform
  const names = Object.keys(s.PRESETS);
  check(names.join(',') === 'aurora,plasma,mandelbrot', W, `预设集合偏离基准：${names.join(',')}`);
  check(
    names.every((k) => typeof s.PRESETS[k].label === 'string' && s.PRESETS[k].label.length > 0 &&
      /void\s+main\s*\(/.test(s.PRESETS[k].src) && s.PRESETS[k].src.includes('gl_FragColor') &&
      !/^\s*(precision|uniform)\b/m.test(s.PRESETS[k].src)),
    W, '预设应有 label、包含 void main 与 gl_FragColor，且不重复声明 precision / uniform'
  );

  // 头部与包装：固定 3 行（precision + 两个 uniform），buildFragment 统一规范换行并补尾换行
  check(
    JSON.stringify(s.FRAG_HEADER) === JSON.stringify(['precision highp float;', 'uniform vec2 u_res;', 'uniform float u_time;']) &&
    s.VERTEX_SRC.includes('attribute vec2 a_pos') && s.VERTEX_SRC.includes('gl_Position'),
    W, 'FRAG_HEADER / VERTEX_SRC 偏离基准'
  );
  const wrapped = s.buildFragment(s.PRESETS.aurora.src);
  check(
    wrapped.startsWith('precision highp float;\nuniform vec2 u_res;\nuniform float u_time;\n') &&
    wrapped.endsWith(s.PRESETS.aurora.src.trimEnd() + '\n') &&
    s.buildFragment('void main() {}\r\n') === s.FRAG_HEADER.join('\n') + '\nvoid main() {}\n' &&
    s.buildFragment('void main() {}\n\n\n') === s.FRAG_HEADER.join('\n') + '\nvoid main() {}\n' &&
    s.buildFragment('') === s.FRAG_HEADER.join('\n') + '\n\n',
    W, 'buildFragment 头部 / 换行规范化错误'
  );

  // 驱动日志 → 用户行号（头部 3 行被减去）；警告同映射；头部自身的问题报「头部第 N 行」；无法解析的行原样保留
  check(
    s.parseShaderLog('', 3) === '' && s.parseShaderLog(null, 3) === '' && s.parseShaderLog('  \n\n ', 3) === '' &&
    s.parseShaderLog("ERROR: 0:7: 'foo' : undeclared identifier\n", 3) === "第 4 行：'foo' : undeclared identifier" &&
    s.parseShaderLog("ERROR: 0:4: syntax error\nERROR: 0:9: 'uv' : undeclared identifier", 3) ===
      "第 1 行：syntax error\n第 6 行：'uv' : undeclared identifier" &&
    s.parseShaderLog('ERROR: 0:2: bad header', 3) === '头部第 2 行：bad header' &&
    s.parseShaderLog('WARNING: 0:5: lowp overflow', 3) === '第 2 行：lowp overflow' &&
    s.parseShaderLog('something odd\n\n  ERROR: 0:13: last line  ', 3) === 'something odd\n第 10 行：last line' &&
    s.parseShaderLog('ERROR: 0:2: no header offset', 0) === '第 2 行：no header offset',
    W, 'parseShaderLog 行号映射 / 回退错误'
  );

  // 页面内纯 JS SHA-256 与 Node crypto 一致（标准向量 + 默认完整片段源码）
  check(
    s.sha256Hex('') === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' &&
    s.sha256Hex('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' &&
    s.sha256Hex(wrapped) === sha256(wrapped) &&
    s.sha256Hex('着色器 → 像素') === sha256('着色器 → 像素'),
    W, 'sha256Hex 与 Node crypto 不一致'
  );

  // 确定性：同输入重复组装逐字节一致；每个预设的完整片段源码（含头部）单独锁定 + 组合锁
  const full = {};
  for (const k of names) full[k] = s.buildFragment(s.PRESETS[k].src);
  check(
    s.buildFragment(s.PRESETS.aurora.src) === full.aurora &&
    full.aurora !== full.plasma && full.plasma !== full.mandelbrot,
    W, '同输入重复组装不一致或不同预设源码相同'
  );
  check(
    sha256(full.aurora) === 'b0939ab6a5770dcf987dc064aeec5213c46a3fc4a8edfce432b72fc826172e31' &&
    sha256(full.plasma) === '98d69763c4fd28c2383852ce7448e08740e43afc18328d9c8cbe3ac49f974583' &&
    sha256(full.mandelbrot) === '030fe30bb4eb7106fb0eb4f452597888927859490dc0124413e41482187fc7dd',
    W, '预设完整片段源码哈希偏离基准'
  );
  const lockFragment = JSON.stringify({
    aurora: sha256(full.aurora),
    plasma: sha256(full.plasma),
    mandelbrot: sha256(full.mandelbrot),
    len: names.map((k) => full[k].length)
  });
  check(
    sha256(lockFragment) === '8a5f514cd79e1022674ec2027dd2541611955ec6ecf2651e743eabd1e6e1afe4',
    W, 'code2shader 片段源码组合哈希偏离基准'
  );
}
