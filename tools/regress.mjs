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
