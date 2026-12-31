/* JMG Ultra Studio – the optional models that look at and listen to footage on this computer, and the small helper
   program that runs them (Settings › Vision & listening models).

   Nothing here is on the computer until the editor presses Download: the size is shown first, the file comes straight
   from where its makers publish it (Hugging Face, GitHub) over HTTPS, and it is only used once its SHA-256 checksum
   matches the one written here. A download can be stopped and carries on where it left off.

   The helper is llama.cpp's own server (MIT), started hidden on this computer only (127.0.0.1, a free port), at low
   priority, and stopped when it has had nothing to do for a few minutes. It speaks the same language as Ollama and
   LM Studio, so US.ai's “model on this computer” code talks to it; nothing it is given leaves the computer.

   Research, sources and what wasn't confirmed: dev/docs/research-understanding.md. */
(function () {
  'use strict';
  const US = window.US;
  const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
  // at: a commit of the repository, so a file its makers replace later can't break the checksum written here
  const HFat = (repo, at, file) => `https://huggingface.co/${repo}/resolve/${at}/${file}`;
  const HF = (repo, file) => `https://huggingface.co/${repo}/resolve/main/${file}`;
  const NEMO = file => `https://github.com/NVIDIA/NeMo-Speech.cpp/releases/download/v0.3.1/${file}`;
  const GH = (tag, file) => `https://github.com/ggml-org/llama.cpp/releases/download/${tag}/${file}`;

  /* ---------- the catalogue: every model for this computer, in one list ----------
     Sizes and checksums as published on the date below. models-2.json in the repository is this same list (“Check for
     updates” reads it). models.json is the list for copies before this one: it stays as it is, because they would show
     and start these models wrongly.
       use        what it can do: 'vision', 'listening', 'decide' (quick checks: it picks from set answers and writes nothing), 'find' (finding shots by meaning, js/core/find.js), 'speakers' (who speaks when, js/core/speakers.js) (a word this version doesn't know: the entry isn't shown)
       runtime    the program that runs it, when that isn't the helper: one of `runtimes`
       needs      the oldest helper it runs in (a llama.cpp build number)
       ask        sent with each request: { temperature }
       oneLine    ask it for its answer on one line (Gemma: twice as quick)
       serve      how the helper is started for it: { ctx, ubatch, repeatPenalty, topK, minP, imageMaxTokens,
                  embeddings (it turns pictures, sound and words into numbers to compare, and writes nothing) }
       stillsPerAsk  stills in one request (LFM3-VL: one – with several it is no quicker and its wording gets poor, 22 Dec 2026)
       framesPerCheck  frames of a select it judges at once, when that isn't the same
       langs      the speech it understands; none = its makers don't say
       best       what it is the recommended model for: those models together are the set one button downloads (theSet)
       licenceNote  who may use it, when that isn't everyone: shown on its row and asked before Download
       extraFiles come with the model but it works without them (a speed-up)
       retired    { since, use }: no longer offered; one that is here keeps working and says what is better now
     known: names and sizes of models the editor may have in Ollama – labels, and what is offered there. */
  const BUILTIN = {
    version: 3, date: '2026-12-23',
    // the helper: one archive per kind of computer; `exe` is where the program is inside it
    runtime: {
      id: 'llama-server', name: 'The helper that runs models (llama.cpp)', version: 'b12359', licence: 'MIT', source: 'https://github.com/ggml-org/llama.cpp',
      builds: {
        'darwin-arm64': { name: 'llama-b12359-bin-macos-arm64.tar.gz', url: GH('b12359', 'llama-b12359-bin-macos-arm64.tar.gz'), bytes: 16907811, sha256: '82b00abc740160e1b9980e6cc79c117345fa34af058c80e6c0a69aa8ddccde75', exe: 'llama-b12359/llama-server' },
        'darwin-x64': { name: 'llama-b12359-bin-macos-x64.tar.gz', url: GH('b12359', 'llama-b12359-bin-macos-x64.tar.gz'), bytes: 12661621, sha256: '25320d529077ef5a3d16e7b5da26438f221d88c8c0930a32b0c79457f5eede56', exe: 'llama-b12359/llama-server' },
        'win32-x64': { name: 'llama-b12359-bin-win-cpu-x64.zip', url: GH('b12359', 'llama-b12359-bin-win-cpu-x64.zip'), bytes: 25097509, sha256: '837c1655e87df3b66989f4be33a792a1399c785bf259038dc75c900096683e69', exe: 'llama-server.exe' }
      }
    },
    // other programs, each only for the models that name it (`runtime`): downloaded with the first of them, deleted with the last
    runtimes: {
      'nemo-speech': {
        id: 'nemo-speech', name: 'The program that tells speakers apart (NeMo-Speech.cpp)', short: 'the program that tells speakers apart', version: '0.3.1', licence: 'Apache-2.0', source: 'https://github.com/NVIDIA/NeMo-Speech.cpp',
        builds: {
          'darwin-arm64': { name: 'nemo-speech-0.3.1-macos-aarch64-metal.tar.gz', url: NEMO('nemo-speech-0.3.1-macos-aarch64-metal.tar.gz'), bytes: 7251038, sha256: '97f776f7dfb2c17c591105b1fab5125908ce7ac235d8d34fe0193e47595df326', exe: 'nemo-speech-0.3.1-macos-aarch64-metal/bin/nemo-speech' },
          'darwin-x64': { name: 'nemo-speech-0.3.1-macos-x86_64-cpu.tar.gz', url: NEMO('nemo-speech-0.3.1-macos-x86_64-cpu.tar.gz'), bytes: 7754922, sha256: '4cbb90da580458391f768f4f3c4cb3650b0e5837972f06a84e231923577bbc1a', exe: 'nemo-speech-0.3.1-macos-x86_64-cpu/bin/nemo-speech' },
          'win32-x64': { name: 'nemo-speech-0.3.1-windows-x86_64-cpu.zip', url: NEMO('nemo-speech-0.3.1-windows-x86_64-cpu.zip'), bytes: 8704456, sha256: '18b422adc6866fcc0778c6505a5ea0bd5d4e10e4916cde6b8687b63ac25ae3c8', exe: 'nemo-speech-0.3.1-windows-x86_64-cpu/bin/nemo-speech.exe' }
        }
      }
    },
    models: [
      { id: 'lfm3-vl-2b', name: 'LFM3-VL 2B', use: ['vision'], version: '1', licence: 'LFM Open License v1.0', source: 'https://huggingface.co/LiquidAI/LFM3-VL-2B-GGUF', memory: 'about 2.5 GB', needs: 11960, stillsPerAsk: 1, framesPerCheck: 3, assume: [0.7, 6], best: ['vision'],
        licenceNote: 'Free to use, paid work included, for a person or an organisation with less than US$10 million of revenue a year. A larger one needs its own licence from Liquid AI.',
        ask: { temperature: 0.1 }, serve: { topK: 50, repeatPenalty: 1.1 },
        what: 'Quick and accurate: tells soft, dark and blown-out shots from good ones, and says what is in a picture. Looks only – it doesn’t listen.',
        files: [
          { role: 'model', name: 'LFM3-VL-2B-QAD-Q4_0.gguf', url: HFat('LiquidAI/LFM3-VL-2B-GGUF', '1add221a5ea6c047fcf1eaaf2d247939d7cf8849', 'LFM3-VL-2B-QAD-Q4_0.gguf'), bytes: 1049615648, sha256: '621c455376cb96a20891697deb9975c6fb47dd5ea98ed3ad1f3b7e8f24f0b1e6' },
          { role: 'mmproj', name: 'mmproj-LFM3-VL-2B-Q8_0.gguf', url: HFat('LiquidAI/LFM3-VL-2B-GGUF', '1add221a5ea6c047fcf1eaaf2d247939d7cf8849', 'mmproj-LFM3-VL-2B-Q8_0.gguf'), bytes: 203031872, sha256: 'c5c5b58d544a18da919172d2d0368090ea1a4a351b6feb7f8a326a264a5918ab' }
        ] },
      { id: 'smolvlm2-500m', name: 'SmolVLM2 500M', use: ['vision'], version: '1', licence: 'Apache-2.0', source: 'https://huggingface.co/ggml-org/SmolVLM2-500M-Video-Instruct-GGUF', memory: 'about 1 GB', stillsPerAsk: 1, retired: { since: '2026-12', use: 'lfm3-vl-2b' }, assume: [1, 6],
        what: 'The smallest. Quick, plain descriptions – for a computer with little memory, or to try it out.',
        files: [
          { role: 'model', name: 'SmolVLM2-500M-Video-Instruct-Q8_0.gguf', url: HF('ggml-org/SmolVLM2-500M-Video-Instruct-GGUF', 'SmolVLM2-500M-Video-Instruct-Q8_0.gguf'), bytes: 436808704, sha256: '6f67b8036b2469fcd71728702720c6b51aebd759b78137a8120733b4d66438bc' },
          { role: 'mmproj', name: 'mmproj-SmolVLM2-500M-Video-Instruct-Q8_0.gguf', url: HF('ggml-org/SmolVLM2-500M-Video-Instruct-GGUF', 'mmproj-SmolVLM2-500M-Video-Instruct-Q8_0.gguf'), bytes: 108785184, sha256: '921dc7e259f308e5b027111fa185efcbf33db13f6e35749ddf7f5cdb60ef520b' }
        ] },
      { id: 'smolvlm2-2.2b', name: 'SmolVLM2 2.2B', use: ['vision'], version: '1', licence: 'Apache-2.0', source: 'https://huggingface.co/ggml-org/SmolVLM2-2.2B-Instruct-GGUF', memory: 'about 3 GB', stillsPerAsk: 1, retired: { since: '2026-12', use: 'lfm3-vl-2b' }, assume: [2, 10],
        what: 'A light all-rounder: better descriptions than the smallest, still modest in size.',
        files: [
          { role: 'model', name: 'SmolVLM2-2.2B-Instruct-Q4_K_M.gguf', url: HF('ggml-org/SmolVLM2-2.2B-Instruct-GGUF', 'SmolVLM2-2.2B-Instruct-Q4_K_M.gguf'), bytes: 1112602656, sha256: '0cf76814555b8665149075b74ab6b5c1d428ea1d3d01c1918c12012e8d7c9f58' },
          { role: 'mmproj', name: 'mmproj-SmolVLM2-2.2B-Instruct-Q8_0.gguf', url: HF('ggml-org/SmolVLM2-2.2B-Instruct-GGUF', 'mmproj-SmolVLM2-2.2B-Instruct-Q8_0.gguf'), bytes: 592523200, sha256: 'ae07ea1facd07dd3230c4483b63e8cda96c6944ad2481f33d531f79e892dd024' }
        ] },
      { id: 'gemma-4-e2b', name: 'Gemma 4 E2B', oneLine: true, use: ['vision', 'listening'], version: '1', licence: 'Apache-2.0', source: 'https://huggingface.co/ggml-org/gemma-4-E2B-it-GGUF', memory: 'about 4.5 GB', stillsPerAsk: 4, chunkSec: 30, assume: [3, 15],
        what: 'An optional extra for spoken words: dictation in Ask, and putting right words an interview’s transcript got wrong. Weaker than the recommended models at looking, and at telling sounds apart.',
        files: [
          { role: 'model', name: 'gemma-4-E2B-it-Q4_0.gguf', url: HF('ggml-org/gemma-4-E2B-it-GGUF', 'gemma-4-E2B-it-Q4_0.gguf'), bytes: 2841481184, sha256: '8e30dff3ac4c8434c49a7036fa15564bdbb6044e42bf04550bf1a096ad7e6a52' },
          { role: 'mmproj', name: 'mmproj-gemma-4-E2B-it-Q8_0.gguf', url: HF('ggml-org/gemma-4-E2B-it-GGUF', 'mmproj-gemma-4-E2B-it-Q8_0.gguf'), bytes: 557368096, sha256: '042cc2561806cd3b5cb5efb25cab76911e3100c43cc09d854904f921924b1429' }
        ] },
      { id: 'gemma-4-e4b', name: 'Gemma 4 E4B', oneLine: true, use: ['vision', 'listening'], version: '1', licence: 'Apache-2.0', source: 'https://huggingface.co/ggml-org/gemma-4-E4B-it-GGUF', memory: 'about 6.5 GB (a computer with 16 GB or more)', stillsPerAsk: 4, chunkSec: 30, retired: { since: '2026-12', use: 'lfm3-vl-2b' }, assume: [5, 25],
        what: 'Large and slow. Looks, and listens to speech.',
        files: [
          { role: 'model', name: 'gemma-4-E4B-it-Q4_0.gguf', url: HF('ggml-org/gemma-4-E4B-it-GGUF', 'gemma-4-E4B-it-Q4_0.gguf'), bytes: 4590807392, sha256: 'a555b900214b477d8880e7832e0b8925e139b0159640036b09fe472b6f2097f2' },
          { role: 'mmproj', name: 'mmproj-gemma-4-E4B-it-Q8_0.gguf', url: HF('ggml-org/gemma-4-E4B-it-GGUF', 'mmproj-gemma-4-E4B-it-Q8_0.gguf'), bytes: 559874848, sha256: '9257f21a0f5358204b4a612cff83fad2e56412f4f607f0049331ce60c0cf9d34' }
        ] },
      { id: 'd1-omni-2b', name: 'd1-Omni 2B', use: ['decide'], version: '1', licence: 'LFM Open License v1.0', source: 'https://huggingface.co/LiquidAI/d1-Omni-2B-GGUF', memory: 'about 2 GB', needs: 12359, assume: [0.15, 1.5], best: ['decide'],
        licenceNote: 'Free to use, paid work included, for a person or an organisation with less than US$10 million of revenue a year. A larger one needs its own licence from Liquid AI.',
        serve: { ctx: 8192, ubatch: 4096 },   // everything it is asked at once has to fit in one batch
        what: 'Answers set questions about a picture or a piece of sound, quickly: is this shot usable, is someone laughing. It writes nothing – no descriptions, no notes.',
        files: [
          { role: 'model', name: 'd1-Omni-2B-Q4_0.gguf', url: HFat('LiquidAI/d1-Omni-2B-GGUF', '7caa4b216831f7bc2db635f1a8e996c4b0e2d2d7', 'd1-Omni-2B-Q4_0.gguf'), bytes: 1049625376, sha256: '248f1a8bc88bed55436774178682514fe988f0ccd6c744b72a05d95f235c6a77' },
          { role: 'mmproj', name: 'mmproj-d1-Omni-2B-Q8_0.gguf', url: HFat('LiquidAI/d1-Omni-2B-GGUF', '7caa4b216831f7bc2db635f1a8e996c4b0e2d2d7', 'mmproj-d1-Omni-2B-Q8_0.gguf'), bytes: 326104416, sha256: 'df82c605f811ab76c6ad27dcdadb7573630a4e7fd8207b527bf5184beb2669b3' }
        ] },
      { id: 'embeddinggemma-2', name: 'EmbeddingGemma 2', use: ['find'], version: '1', licence: 'Apache-2.0', source: 'https://huggingface.co/ggml-org/embeddinggemma-2-GGUF', memory: 'about 1.5 GB', needs: 12359, best: ['find'],
        serve: { ctx: 4096, ubatch: 4096, embeddings: true },
        what: 'Finds shots by what they look and sound like, even when nobody has described them: type “a red bus” or “people clapping”, in English, Hebrew and many other languages. It only finds – it doesn’t describe.',
        files: [
          { role: 'model', name: 'embeddinggemma-2-Q8_0.gguf', url: HFat('ggml-org/embeddinggemma-2-GGUF', '6ea3e3a309d12a4779cfda98b8c19800d2d5da71', 'embeddinggemma-2-Q8_0.gguf'), bytes: 309855456, sha256: '2188ac1deca4b77dffefd603c2776a9d76d9d74ec01841392982ebb840b09135' },
          { role: 'mmproj', name: 'mmproj-embeddinggemma-2-Q8_0.gguf', url: HFat('ggml-org/embeddinggemma-2-GGUF', '6ea3e3a309d12a4779cfda98b8c19800d2d5da71', 'mmproj-embeddinggemma-2-Q8_0.gguf'), bytes: 554821056, sha256: '0531309472a6bc6f4b146c3736eee7795ec9db1903c25490d3c937490cef6dd8' }
        ] },
      { id: 'nemotron-3-diarization', name: 'Nemotron 3 Diarization', use: ['speakers'], runtime: 'nemo-speech', version: '1', licence: 'OpenMDW-1.1', source: 'https://huggingface.co/nvidia/Nemotron-3-Diarization', memory: 'about 1.5 GB', best: ['speakers'],
        what: 'Hears who is speaking when, for up to eight people, in any language – quickly, and also when they talk over each other. Two very similar voices can still be taken for one person.',
        files: [
          { role: 'model', name: 'Nemotron-3-Diarization.q8_0.gguf', url: HFat('nvidia/Nemotron-3-Diarization', '52a432672732425e4c19765b9fec9b5810e6f4ba', 'Nemotron-3-Diarization.q8_0.gguf'), bytes: 107012128, sha256: '08456d9e22cd9a323c0364d98375f3746d6e68507ebb705cd46438c534c7a3a1' }
        ] }
    ],
    known: [
      { id: 'qwen3.5:4b', name: 'Qwen 3.5 (4B)', size: '3.4 GB', needs: 'about 8 GB of memory', use: 'vision', best: true,
        what: 'Looks at stills of your footage and describes them, on this computer.',
        where: 'Describe the footage (Overnight prep, or “describe my footage” in Ask) and Ask’s “look at this clip” – when you choose “A model on this computer” to do the looking. Not needed if Claude or Gemini describe your footage.' },
      { id: 'minicpm-v4.6:1b', name: 'MiniCPM-V 4.6 (1B)', size: '1.6 GB', needs: 'about 4 GB of memory', use: 'vision',
        what: 'A smaller, quicker model for describing stills – for a computer with little memory. Its descriptions are plainer.',
        where: 'The same places as the one above, instead of it.' },
      { id: 'gemma4:e4b', name: 'Gemma 4 (E4B)', size: '9.6 GB', needs: '16 GB of memory or more', use: 'vision',
        what: 'A larger model for describing stills: better at reading writing in the picture, slower.',
        where: 'The same places, on a strong computer.' }
    ]
  };
  // the list of newer versions, kept in the app's own repository (a few KB of text; nothing about you is sent)
  const MANIFEST_URL = 'https://raw.githubusercontent.com/argaerghe34/JMG-Ultra-Studio/main/models-2.json';
  const HOSTS = /^(huggingface\.co|github\.com|raw\.githubusercontent\.com)$/i;   // where a download may start

  /** A manifest is only believed when every file in it is HTTPS from a known place and has a size and a checksum. */
  function validManifest(m) {
    const okFile = f => { try { const u = new URL(f.url); return u.protocol === 'https:' && HOSTS.test(u.hostname) && /^[0-9a-f]{64}$/.test(f.sha256) && f.bytes > 0 && typeof f.name === 'string' && !/[\\/]|\.\./.test(f.name); } catch (e) { return false; } };
    if (!m || typeof m !== 'object' || !(m.version >= 1) || !Array.isArray(m.models) || !m.runtime || !m.runtime.builds) return false;
    const okVersion = v => /^[\w][\w.-]*$/.test(String(v)) && !/\.\./.test(String(v));   // versions become folder names
    const okRuntime = r => !!r && typeof r === 'object' && okVersion(r.version) && !!r.builds && Object.values(r.builds).every(b => okFile(b) && typeof b.exe === 'string' && !/\.\.|^[\\/]/.test(b.exe) && (b.version == null || okVersion(b.version)));
    if (!okRuntime(m.runtime)) return false;
    // the other programs: named like a folder (never the helper's own), and every model's program is in the list
    const others = m.runtimes == null ? {} : m.runtimes;
    if (typeof others !== 'object' || Array.isArray(others) || !Object.entries(others).every(([id, r]) => /^[a-z][a-z0-9-]*$/.test(id) && !/^helper|^llama-server$/.test(id) && okRuntime(r))) return false;
    if (!m.models.every(x => !x || x.runtime == null || (typeof x.runtime === 'string' && Object.prototype.hasOwnProperty.call(others, x.runtime)))) return false;
    return m.models.every(x => x && /^[a-z0-9.-]+$/.test(x.id || '') && okVersion(x.version) && Array.isArray(x.files) && x.files.length && x.files.every(okFile) && Array.isArray(x.use)
      && (x.extraFiles == null || (Array.isArray(x.extraFiles) && x.extraFiles.every(okFile))) && (x.needs == null || x.needs > 0));
  }
  /** The catalogue in use: the one built in, or a newer one fetched earlier (when it checks out). */
  function manifest() {
    const got = US.settings.get('understand.catalogue', null);
    return got && validManifest(got) && got.version > BUILTIN.version ? got : BUILTIN;
  }
  const USES = ['vision', 'listening', 'decide', 'find', 'speakers'];   // what this version of the app can do with a model
  const list = () => manifest().models.filter(m => m.use.some(u => USES.includes(u)));
  /** The one to suggest for a job. */
  const bestFor = (m, use) => m.best === true || (Array.isArray(m.best) && m.best.includes(use));   // true: for everything it does
  const recommended = (use = 'vision') => list().find(m => bestFor(m, use) && m.use.includes(use) && !m.retired) || list().find(m => m.use.includes(use) && !m.retired) || null;
  const known = () => manifest().known || BUILTIN.known;
  const get = id => list().find(m => m.id === id) || null;
  const totalBytes = m => (m.files || []).reduce((n, f) => n + f.bytes, 0);
  const fmtSize = n => (n >= 1e9 ? (n / 1e9).toFixed(n >= 1e10 ? 0 : 1) + ' GB' : Math.max(1, Math.round(n / 1e6)) + ' MB');

  /* ---------- where they are kept ---------- */
  /** The models folder (Settings can move it): beside the cache, never inside a project. */
  function dir() {
    const custom = String(US.settings.get('understand.modelsDir', '') || '').trim();
    return US.fsx.ensureDir(custom || path.join(path.dirname(US.fsx.cacheDir()), 'models'));
  }
  const modelDir = m => path.join(dir(), m.id + '-v' + m.version);
  const fileOf = (m, role) => { const f = m.files.find(x => x.role === role) || m.files[0]; return path.join(modelDir(m), f.name); };
  /** Is this model on the computer, whole? (Each file is there at its full size; checked against its checksum when it came down.) */
  function installed(id) {
    const m = typeof id === 'string' ? get(id) : id;
    return !!m && m.files.every(f => US.fsx.size(path.join(modelDir(m), f.name)) === f.bytes);
  }
  /** Versions of a model on disk that the catalogue has moved on from: [{id, dir}] */
  function oldVersions() {
    const out = [];
    let names = []; try { names = fs.readdirSync(dir()); } catch (e) { return out; }
    for (const n of names) { const x = /^(.+)-v([^-]+)$/.exec(n); if (!x) continue; const m = get(x[1]); if (m && String(m.version) !== x[2]) out.push({ id: x[1], dir: path.join(dir(), n) }); }
    return out;
  }
  function rmrf(d) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* in use: next time */ } }
  /** Delete a model from this computer (frees its space). */
  function remove(id) {
    const m = get(id); if (!m) return false;
    if (helper.model === id) stop();
    for (const [p, of] of running) if (of === id) killProc(p, running);
    // every version of it, also one an interrupted update left behind (it would be offered as an update otherwise)
    let names = []; try { names = fs.readdirSync(dir()); } catch (e) { /* none */ }
    for (const n of names) if (n.startsWith(id + '-v') && !n.slice(id.length + 2).includes('-')) rmrf(path.join(dir(), n));
    for (const k of ['understand.visionModel', 'understand.listenModel']) if (US.settings.get(k, '') === id) US.settings.set(k, k === 'understand.listenModel' ? 'builtin' : '');
    if (US.settings.get('understand.decideModel', '') === id) US.settings.set('understand.decideModel', '');
    if (US.settings.get('understand.findModel', '') === id) US.settings.set('understand.findModel', '');
    if (US.settings.get('understand.speakersModel', '') === id) US.settings.set('understand.speakersModel', '');
    if (m.runtime && !list().some(x => x.runtime === m.runtime && installed(x))) runtimeOf(m.runtime).remove();   // its program goes with the last model that needs it
    US.bus.emit('models', { id, removed: true });
    return true;
  }

  /* ---------- downloading: resumable, checked ---------- */
  function sha256File(file) {
    return new Promise((resolve, reject) => { const hsh = crypto.createHash('sha256'), s = fs.createReadStream(file); s.on('data', c => hsh.update(c)); s.on('error', reject); s.on('end', () => resolve(hsh.digest('hex'))); });
  }
  const live = new Set();
  US.bus.on('hard-stop', () => { for (const r of live) { try { r.destroy(new US.UserError('CANCELLED')); } catch (e) { /* gone */ } } live.clear(); });
  /**
   * Fetch one file to dest, carrying on from a part already there, then check its size and SHA-256. onProgress(done, total).
   * check() may throw to stop (the part is kept for next time). allowLocal: tests fetch from 127.0.0.1 over http.
   */
  function fetchFile(f, dest, { onProgress = () => {}, check = null, allowLocal = false } = {}) {
    const part = dest + '.part';
    const bad = (title, action, detail) => new US.UserError('AI_FAILED', { title, action, detail });
    return new Promise((resolve, reject) => {
      US.fsx.ensureDir(path.dirname(dest));
      let hops = 0;
      const go = url => {
        let u; try { u = new URL(url); } catch (e) { return reject(bad('The download address isn’t right.', 'Check for updates to the model list, then try again.', String(url))); }
        const local = allowLocal && /^(127\.0\.0\.1|localhost)$/.test(u.hostname);
        if (!local && (u.protocol !== 'https:' || (hops === 0 && !HOSTS.test(u.hostname)))) return reject(bad('That download isn’t from a place Ultra Studio trusts.', 'Nothing was downloaded.', String(url)));
        const have = US.fsx.size(part);
        const req = (u.protocol === 'https:' ? require('https') : require('http')).get(url, { headers: Object.assign({ 'user-agent': 'JMG-Ultra-Studio' }, have > 0 ? { range: `bytes=${have}-` } : {}), timeout: 60000 }, res => {
          if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) { res.resume(); if (++hops > 6) return reject(bad('The download kept being sent elsewhere.', 'Try again later.', url)); return go(new URL(res.headers.location, url).toString()); }
          if (res.statusCode === 416) { res.resume(); try { fs.unlinkSync(part); } catch (e) { /* gone */ } hops++; return go(url); }   // the part was longer than the file: start again
          if (res.statusCode !== 200 && res.statusCode !== 206) { res.resume(); return reject(bad('The download didn’t start.', res.statusCode === 404 ? 'This file has moved. Check for updates to the model list (Settings › Vision & listening models).' : 'Check the internet connection, then try again.', `HTTP ${res.statusCode} for ${url}`)); }
          const from = res.statusCode === 206 ? have : 0;
          const out = fs.createWriteStream(part, { flags: from ? 'a' : 'w' });
          let done = from, stopped = null;
          res.on('data', c => {
            done += c.length; onProgress(done, f.bytes);
            if (check) { try { check(); } catch (e) { stopped = e; req.destroy(e); } }
          });
          res.pipe(out);
          const fail = e => { out.close(); reject(stopped || (e && e.code === 'CANCELLED' ? e : bad('The download was interrupted.', 'Press Download again – it carries on from where it stopped.', String(e && e.message || e)))); };
          res.on('error', fail); req.on('error', fail);
          out.on('finish', async () => {
            if (stopped) return reject(stopped);
            try {
              if (US.fsx.size(part) !== f.bytes) { if (US.fsx.size(part) > f.bytes) fs.unlinkSync(part); throw bad('The download is incomplete.', 'Press Download again – it carries on from where it stopped.', `${US.fsx.size(part)} of ${f.bytes} bytes`); }
              const sum = await sha256File(part);
              if (sum !== f.sha256) { fs.unlinkSync(part); throw bad('The downloaded file isn’t the one expected, so it was thrown away.', 'Try again. If it happens twice, check for updates to the model list.', `sha256 ${sum}, expected ${f.sha256}`); }
              US.fsx.renameRetry ? await US.fsx.renameRetry(part, dest) : fs.renameSync(part, dest);
              resolve(dest);
            } catch (e) { reject(e); }
          });
        });
        live.add(req); req.on('close', () => live.delete(req));
        req.on('timeout', () => req.destroy(new Error('no answer for a minute')));
        req.on('error', e => { if (!req.res) reject(e && e.code === 'CANCELLED' ? e : bad('Couldn’t reach the download.', 'Check the internet connection, then try again.', String(e && e.message || e))); });
      };
      go(f.url);
    });
  }
  function freeSpace(d) { try { const s = fs.statfsSync ? fs.statfsSync(d) : null; return s ? s.bavail * s.bsize : Infinity; } catch (e) { return Infinity; } }
  /** Download every file of a set (a model, or the helper's archive) with one progress bar. */
  async function fetchAll(files, into, job, label, opts = {}) {
    const total = files.reduce((n, f) => n + f.bytes, 0);
    if (freeSpace(dir()) < total * 1.05) throw new US.UserError('AI_FAILED', { title: `There isn’t room for ${label} on this disk.`, action: `It needs ${fmtSize(total)}. Free some space, or move the models folder in Settings › Vision & listening models.` });
    let before = 0;
    for (const f of files) {
      const dest = path.join(into, f.name);
      if (US.fsx.size(dest) !== f.bytes) {
        await fetchFile(f, dest, Object.assign({ check: job && (() => job.check()), onProgress: (d) => { job && job.progress((before + d) / total, `Downloading ${label} · ${fmtSize(before + d)} of ${fmtSize(total)}`); if (opts.onProgress) opts.onProgress(before + d, total); } }, opts));
      }
      before += f.bytes;
    }
    return total;
  }

  /* ---------- the helper program ---------- */
  const platformKey = () => `${process.platform}-${process.arch}`;
  // rt: which program – '' for the helper (llama-server), else one of the list's `runtimes`; each has folders of its own
  const programIn = (man, rt) => (rt ? (man.runtimes || {})[rt] : man.runtime) || null;
  const buildIn = (man, rt = '') => { const p = programIn(man, rt); return p ? p.builds[platformKey()] || null : null; };
  /** The helper version a list wants on this kind of computer: a build may name its own (some computers stay on an older one). */
  const wantedIn = (man, rt = '') => { const b = buildIn(man, rt); return b ? String(b.version || programIn(man, rt).version) : ''; };
  const folder = rt => (rt || 'helper') + '-';
  const helperDir = (v, rt = '') => path.join(dir(), folder(rt) + v);
  /** Where the program is in any version's folder (the version is part of the path inside the Mac archives). */
  const exeIn = (man, v, rt = '') => { const b = buildIn(man, rt); return b ? path.join(helperDir(v, rt), b.exe.split(wantedIn(man, rt)).join(v)) : ''; };
  const verNum = v => { const x = /(\d+)/.exec(String(v)); return x ? +x[1] : NaN; };
  /** Which of two versions is newer: every number in them, in order (b12359; 0.3.1). -> above 0 when a is */
  const compareVer = (a, b) => { const x = String(a).match(/\d+/g) || [], y = String(b).match(/\d+/g) || []; for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (+x[i] || 0) - (+y[i] || 0); if (d) return d; } return 0; };
  /**
   * The helper on this computer: the version the list wants, else the newest one that is here – so an app update that
   * wants a newer helper never leaves the models without one. -> {version, dir, exe} or null
   */
  function helperHere(man = manifest(), rt = '') {
    if (!buildIn(man, rt)) return null;
    const at = v => { const exe = exeIn(man, v, rt); return US.fsx.exists(exe) ? { version: v, dir: helperDir(v, rt), exe } : null; };
    const want = at(wantedIn(man, rt)); if (want) return want;
    let names = []; try { names = fs.readdirSync(dir()); } catch (e) { return null; }
    return names.filter(n => n.startsWith(folder(rt))).map(n => at(n.slice(folder(rt).length))).filter(Boolean).sort((a, b) => compareVer(b.version, a.version))[0] || null;
  }
  const exePath = () => { const h = helperHere(); return h ? h.exe : exeIn(manifest(), wantedIn(manifest())); };
  /** Does the program run on this computer? (A newer helper may need a newer system.) No answer in a minute counts as yes: a first start can be slow. -> true, false, or 'later' when it couldn't be tried (a virus checker has the file) */
  const launches = exe => new Promise(resolve => { require('child_process').execFile(exe, ['--version'], { cwd: path.dirname(exe), windowsHide: true, timeout: 60000 }, (err) => resolve(!err || err.killed ? true : /^(EBUSY|EPERM|EACCES|ENOENT|EAGAIN|EMFILE)$/.test(err.code) ? 'later' : false)); });
  const skipKey = rt => 'understand.helperSkip' + (rt ? '.' + rt : '');
  const programs = new Map();
  /** The program a model runs in: the helper, or its own (`runtime` in the catalogue). Same care for each: checked, tried once, kept until a newer one is here whole. */
  const runtimeOf = (rt = '') => { if (!programs.has(rt)) programs.set(rt, program(rt)); return programs.get(rt); };
  const program = rt => ({
    supported: () => !!buildIn(manifest(), rt),
    installed: () => !!helperHere(manifest(), rt),
    exe: () => { const h = helperHere(manifest(), rt); return h ? h.exe : ''; },
    bytes: () => (buildIn(manifest(), rt) || { bytes: 0 }).bytes,
    info: () => { const man = manifest(), p = programIn(man, rt) || { version: '' }, h = helperHere(man, rt), v = h ? h.version : wantedIn(man, rt) || p.version; return Object.assign({ platform: platformKey() }, p, { build: buildIn(man, rt), version: v, dir: helperDir(v, rt), wanted: wantedIn(man, rt) }); },
    /**
     * Download and unpack the helper a list wants (checked first), beside any older one. Unpacked with the system's own
     * tar – on Windows 10 and later it reads zips too. It is tried once before it counts: one that won't run here is
     * thrown away, and the older one stays in use. list: another list than the one in use; launch: tests.
     */
    async install(job, { list: man = manifest(), launch = launches, ...opts } = {}) {
      const b = buildIn(man, rt), v = wantedIn(man, rt), what = rt ? (programIn(man, rt) || {}).short || 'the program it runs in' : 'the helper';
      if (!b) throw new US.UserError('AI_FAILED', { title: 'The helper that runs models isn’t available for this kind of computer.', action: 'Use “Cloud”, or a model you already have in Ollama or LM Studio (Settings › AI).', detail: platformKey() });
      const exe = exeIn(man, v, rt), d = helperDir(v, rt), tmp = d + '.new';   // unpacked under another name: a half-done one is never taken for a helper
      if (US.fsx.exists(exe)) return true;
      rmrf(path.join(tmp, 'out')); US.fsx.ensureDir(path.join(tmp, 'out'));
      await fetchAll([b], tmp, job, what, opts);
      job && job.busy('Unpacking ' + what, 'computer');
      await new Promise((resolve, reject) => {
        require('child_process').execFile(process.platform === 'win32' ? 'tar.exe' : '/usr/bin/tar', ['-xf', path.join(tmp, b.name), '-C', path.join(tmp, 'out')], { windowsHide: true, timeout: 120000 }, err => (err ? reject(new US.UserError('AI_FAILED', { title: 'The helper couldn’t be unpacked.', action: 'Try the download again.', detail: String(err.message || err) })) : resolve()));
      });
      const fresh = path.join(tmp, 'out', b.exe);
      if (!US.fsx.exists(fresh)) { rmrf(tmp); throw new US.UserError('AI_FAILED', { title: 'The helper isn’t where it should be after unpacking.', action: 'Check for updates to the model list, then try again.', detail: fresh }); }
      if (process.platform !== 'win32') { try { fs.chmodSync(fresh, 0o755); } catch (e) { /* already */ } }
      const runs = await launch(fresh);
      if (runs === 'later') throw new US.UserError('AI_FAILED', { title: 'The helper couldn’t be tried just now.', action: 'Another program (a virus checker, perhaps) has its file. Try again in a few minutes.', detail: fresh });
      if (!runs) {
        rmrf(tmp); US.settings.set(skipKey(rt), v);   // not offered again and again
        const e = new US.UserError('AI_FAILED', { title: 'The new helper doesn’t run on this computer.', action: helperHere(manifest(), rt) ? 'The one already here stays in use, so your models carry on as before.' : rt ? 'It may need a newer version of the system. Ultra Studio carries on without it.' : 'It may need a newer version of the system. Use “Cloud”, or a model in Ollama or LM Studio.', detail: `${v} on ${platformKey()} ${os.release()}` });
        e.wontRun = true; throw e;
      }
      rmrf(d);   // whatever was left there without a program in it
      if (US.fsx.renameRetry) await US.fsx.renameRetry(path.join(tmp, 'out'), d); else fs.renameSync(path.join(tmp, 'out'), d);
      rmrf(tmp);
      if (US.settings.get(skipKey(rt), '')) US.settings.set(skipKey(rt), '');
      US.bus.emit('models', { runtime: true });
      return true;
    },
    remove() { if (!rt) stop(); for (const d of helperDirs(rt)) rmrf(d); US.bus.emit('models', { runtime: true, removed: true }); }
  });
  const runtime = runtimeOf('');
  /** Is the helper here older than a model needs? */
  const tooOld = m => { const h = m && helperHere(manifest(), m.runtime); return !!(m && m.needs && h && verNum(h.version) < m.needs); };
  function helperDirs(rt = '') { try { return fs.readdirSync(dir()).filter(n => n.startsWith(folder(rt))).map(n => path.join(dir(), n)); } catch (e) { return []; } }

  /* One model runs at a time. Whoever asks it something holds it until the answer is in (`use`): while it is held it is
     never stopped for being idle, and another model waits its turn instead of cutting the answer off. Starts wait in
     line, so two at the same moment can't leave a stray program behind. */
  const helper = { proc: null, model: '', url: '', last: 0, starting: null, timer: null, holds: new Set(), gen: 0 };
  const procs = new Set();   // every one started and not yet gone, so none can outlive the panel
  const running = new Map(); // the other programs' processes, while they work: process -> the model it runs (js/core/speakers.js)
  /** One of those was started: watched like the helper, so it can't outlive the panel or run on while its files are deleted. */
  function track(p, id) { if (!p.pid) return; running.set(p, id); p.on('exit', () => running.delete(p)); watch(p.pid); }
  const IDLE_STOP = 3 * 60000;
  let closing = false;       // the panel is going away: nothing waiting in line may start any more
  /** Ask it to go; five seconds later, make it. */
  const killProc = (p, among = procs) => {
    try { p.kill(); } catch (e) { /* gone */ }
    if (among.has(p)) { const t = setTimeout(() => { if (among.has(p)) { try { p.kill('SIGKILL'); } catch (e) { /* gone */ } } }, 5000); if (t && t.unref) t.unref(); }
  };
  /** Stop it now, whatever it is doing (deleting the model, closing the panel). */
  function stop() {
    clearTimeout(helper.timer);
    const p = helper.proc; helper.proc = null; helper.model = ''; helper.url = ''; helper.starting = null; helper.holds.clear(); helper.gen++;
    if (p) killProc(p);
  }
  function stopAll() { closing = true; stop(); for (const p of procs) killProc(p); for (const p of running.keys()) killProc(p, running); }
  /** The idle clock starts again: it runs from the end of the last answer, never during one. */
  function touch() {
    helper.last = Date.now(); clearTimeout(helper.timer);
    helper.timer = setTimeout(() => { if (helper.holds.size) return touch(); if (Date.now() - helper.last >= IDLE_STOP - 500) stop(); }, IDLE_STOP);
    if (helper.timer && helper.timer.unref) helper.timer.unref();
  }
  /**
   * Let the model go now if nobody is using it (the computer is short of memory: js/core/memory.js). Never while it
   * answers, starts, or something waits for it; the next question starts it again as it was. -> true when it went
   */
  async function rest() {
    const idle = () => !!helper.proc && !!helper.url && !helper.holds.size;
    if (!idle() || inLine.waiting) return false;
    return inLine(null, async () => { if (!idle()) return false; stop(); await allGone(); return true; });
  }
  /**
   * A panel that is cut off can't say goodbye (Resolve closes it that fast when it quits; so does a crash), and the
   * helper would stay, with its memory. So a tiny system command watches both, and stops the helper within a few
   * seconds of the panel going; it ends by itself when the helper does. Nothing is lost when it can't be started.
   */
  function watch(pid, panel = process.pid) {
    if (!(pid > 0)) return null;
    const [cmd, args] = process.platform === 'win32'
      ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', `$h=Get-Process -Id ${pid}; $p=Get-Process -Id ${panel}; while (-not $p.HasExited -and -not $h.HasExited) { Start-Sleep -Seconds 2 }; if (-not $h.HasExited) { $h.Kill() }`]]
      : ['/bin/sh', ['-c', `while kill -0 ${panel} && kill -0 ${pid}; do sleep 2; done; kill ${pid} && sleep 5 && kill -9 ${pid}`]];
    try { const w = require('child_process').spawn(cmd, args, { detached: true, windowsHide: true, stdio: 'ignore' }); w.on('error', () => {}); w.unref(); return w; } catch (e) { return null; }
  }
  const pause = ms => new Promise(r => setTimeout(r, ms));
  /** Until every one that was told to stop has really gone, so its memory and its files are free (killProc sees to it within five seconds). */
  async function allGone() { for (let i = 0; procs.size && i < 140; i++) await pause(50); }
  /** Nobody is waiting for an answer – from any model but `except`. */
  async function untilFree(job, except = '') {
    for (let said = false; helper.holds.size && helper.model !== except;) {
      if (job && job.check) job.check();
      if (job && job.busy && !said) { said = true; const m = get(helper.model); job.busy(`Waiting for ${m ? m.name : 'another model'} to finish`, 'computer'); }
      await pause(100);
    }
  }
  let line = Promise.resolve();
  /** One at a time, in the order they came. Stop works while waiting; the turn is then given up. */
  async function inLine(job, fn) {
    const before = line; let done; line = new Promise(r => { done = r; });
    let t = null; inLine.waiting = (inLine.waiting || 0) + 1;   // those in the line, the one at its head too
    try {
      await (job && job.check ? Promise.race([before, new Promise((_, no) => { t = setInterval(() => { try { job.check(); } catch (e) { no(e); } }, 200); })]) : before);
      clearInterval(t);
      return await fn();
    } finally { inLine.waiting--; clearInterval(t); before.then(done); }
  }
  const freePort = () => new Promise((resolve, reject) => { const s = require('net').createServer(); s.unref(); s.on('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
  function health(url) {
    return new Promise(resolve => {
      const req = require('http').get(url + '/health', { timeout: 3000 }, res => { res.resume(); resolve(res.statusCode); });
      req.on('error', () => resolve(0)); req.on('timeout', () => { req.destroy(); resolve(0); });
    });
  }
  /** How the helper is started for a model: this computer only, half the processor, and what its catalogue entry asks for. */
  function startArgs(m, port, cores = os.cpus().length) {
    const s = m.serve || {}, a = ['-m', fileOf(m, 'model')];
    if (m.files.some(f => f.role === 'mmproj')) a.push('--mmproj', fileOf(m, 'mmproj'));
    a.push('--host', '127.0.0.1', '--port', String(port), '--no-webui', '--ctx-size', String(s.ctx || 8192), '--threads', String(Math.max(2, Math.floor(cores / 2))),
      // no thinking out loud: Gemma 4 otherwise spends its whole answer on reasoning and the answer comes back empty
      // (seen in Premiere, 19 Nov 2026). Both flags are in b12359's server README.
      '--reasoning', 'off', '--reasoning-budget', '0',
      // one question at a time, and no store of old ones: the last question's shared beginning is still reused, but the
      // helper would otherwise keep up to 8 GB of earlier ones in memory
      '--parallel', '1', '--cache-ram', '0',
      // should the panel ever be cut off so hard that it can't stop the helper: after ten idle minutes it lets its memory go by itself
      '--sleep-idle-seconds', '600');
    for (const [k, flag] of [['ubatch', '--ubatch-size'], ['ubatch', '--batch-size'], ['repeatPenalty', '--repeat-penalty'], ['topK', '--top-k'], ['minP', '--min-p'], ['imageMaxTokens', '--image-max-tokens']]) if (s[k] != null) a.push(flag, String(s[k]));
    if (s.embeddings) a.push('--embeddings');
    return a;
  }
  /**
   * Start the helper with a model (or return it if it's already running that one). -> its address on this computer.
   * Hidden (no window), this computer only, half the processor's threads, low priority.
   * hold: a token that keeps it running until release(token) – `use` does both ends.
   */
  function start(id, opts = {}) { return inLine(opts.job, () => startNow(id, opts)); }
  /** Give a model something to do: started if need be, never stopped before `ask(url)` is done. -> what ask gave */
  async function use(id, { job = null } = {}, ask) {
    const hold = {}, url = await US.models.start(id, { job, hold });
    try { return await ask(url); } finally { release(hold); }
  }
  // For the models that lay a set answer out over many lines, and spend half their time writing those (`oneLine`; measured
  // 22 Dec 2026: 1.33 -> 0.70 s a still with Gemma 4 E2B, the same fields; LFM3-VL gained nothing by it)
  const ONE_LINE = ' Write the JSON on ONE line, without line breaks or indents.';
  /** Ask one of Ultra Studio's own models: started if need be, with the settings it wants. req: as US.ai.localAt. */
  function ask(id, req, { job = null } = {}) {
    const m = get(id) || {}, full = Object.assign({}, m.ask, req, { model: id });
    if (m.oneLine && req.schema && typeof req.system === 'string') full.system = req.system + ONE_LINE;
    return use(id, { job }, url => US.ai.localAt(Object.assign(full, { url })));
  }
  function release(hold) { helper.holds.delete(hold); touch(); }

  /* ---------- quick checks: set questions about pictures and sound, answered with probabilities ----------
     A decision model writes nothing; llama-server answers for it at /v1/systemone. Only the three kinds of question the
     helper of today knows (b12359): yes/no, one of a list, a score.
     Each question goes in a request of its own: b12359 answers them one by one anyway (no slower), while a newer helper
     (b13368) reads the questions of a request together, and the same question then gets another probability (up to 0.4
     apart, 22 Dec 2026). Alone, both give the same, so the limits the tools go by hold whichever helper is here.
     Like every model here it runs in the helper on
     127.0.0.1; US.ai.helper asks it, and refuses any other address. */
  const FILES = 16;   // pictures and pieces of sound in one request: the most the model takes
  const KINDS = { noul: () => true, choice: q => q.criteria && typeof q.criteria === 'object' && !Array.isArray(q.criteria) && Object.keys(q.criteria).length > 1 && !q.multiple, score: q => Array.isArray(q.criteria) && q.criteria.length >= 2 && q.criteria.length <= 10 };
  /** The model that makes quick checks – chosen, here and able to run – or null. */
  function decider() {
    const m = get(String(US.settings.get('understand.decideModel', '') || ''));
    return m && m.use.includes('decide') && installed(m) && runtime.installed() && !tooOld(m) ? m : null;
  }
  const inPieces = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
  // One line per job in “What was sent to AI”, however many small questions the job asks: opened by the first, its
  // totals brought up to date as it goes on (at most every two seconds).
  const checkLines = new WeakMap();
  function checkLine(job, feature, m, req) {
    const S = US.ai.sent;
    if (job && !checkLines.has(job)) checkLines.set(job, new Map());
    const by = job ? checkLines.get(job) : new Map(), key = feature + '|' + m.id;
    if (!by.has(key)) {
      const L = { h: S.begin({ provider: 'local', model: m.name, feature, req, est: { usd: 0, inputTokens: 0 }, as: job && job.id ? job : undefined }), n: 0, tokens: 0, at: 0, timer: null };
      const write = extra => { clearTimeout(L.timer); L.timer = null; L.at = Date.now(); S.end(L.h, Object.assign({ ok: true, model: m.name, usd: 0, requests: L.n, tokensIn: L.tokens, tokensOut: 0 }, extra)); };
      L.add = (tokens, error) => {
        L.n++; L.tokens += tokens || 0;
        if (error) write({ ok: false, error });
        else if (Date.now() - L.at > 2000) write();
        else if (!L.timer) { L.timer = setTimeout(write, 2000); if (L.timer.unref) L.timer.unref(); }
      };
      by.set(key, L);
    }
    return by.get(key);
  }
  /** The same questions about several lots of files: the average of the answers. */
  function averaged(lots) {
    if (lots.length === 1) return lots[0];
    const out = {}, mean = f => lots.reduce((n, l) => n + f(l), 0) / lots.length;
    for (const id of Object.keys(lots[0])) {
      const a = out[id] = Object.assign({}, lots[0][id]);
      for (const k of ['noul', 'score']) if (a[k] != null) a[k] = mean(l => l[id][k]);
      if (a.probabilities) a.probabilities = Object.fromEntries(Object.keys(a.probabilities).map(k => [k, mean(l => l[id].probabilities[k] || 0)]));
      if (a.type === 'choice') a.choice = Object.keys(a.probabilities).sort((x, y) => a.probabilities[y] - a.probabilities[x])[0];
      delete a.confidence;   // it belonged to one lot
    }
    return out;
  }
  /**
   * Ask the decision model set questions about pictures and sound – on this computer only.
   * stills / sounds: base64, or {data, mime} (JPEG; 16 kHz WAV); state: text or an object to judge, or null;
   * questions: {id: {type: 'noul' (yes/no) | 'choice' | 'score', instructions, criteria}}. They are asked
   * one by one; more than 16 files in turns, and the answers averaged. job: whose it is – for Stop, and for the one
   * line it gets in What was sent to AI (without a job: any object that stands for the piece of work); model: an id,
   * when it isn't the one chosen in Settings.
   * -> {answers: {id: {type, noul: 0–1 | choice, probabilities | score, probabilities}}, ms: how long the answers took}
   */
  async function decide({ stills = [], sounds = [], state = null, questions = {}, job = null, feature = 'Quick checks', model = '' }) {
    const m = model ? get(model) : decider(), ids = Object.keys(questions);
    const bad = (title, action, detail) => new US.UserError('AI_FAILED', { title, action, detail });
    if (!m || !m.use.includes('decide')) throw bad('There’s no model for quick checks on this computer.', 'Settings › Vision & listening models: download one, then choose it under Quick checks.');
    const odd = ids.filter(id => !(KINDS[questions[id].type] && KINDS[questions[id].type](questions[id])));
    if (!ids.length || odd.length) throw bad('That can’t be asked as a quick check.', 'Check for a newer version of Ultra Studio.', odd.length ? 'not yes/no, one of a list or a score: ' + odd.join(', ') : 'no questions');
    const dataUrl = (x, mime) => (typeof x === 'string' ? `data:${mime};base64,${x}` : `data:${x.mime || mime};base64,${x.data}`);
    const files = stills.map(x => dataUrl(x, 'image/jpeg')).concat(sounds.map(x => dataUrl(x, 'audio/wav')));
    const lots = files.length ? inPieces(files, FILES) : [[]];
    const what = [stills.length ? US.plural(stills.length, 'still') : '', sounds.length ? US.plural(sounds.length, 'piece') + ' of sound' : ''].filter(Boolean).join(' and ');
    const stateText = state == null ? '' : (typeof state === 'string' ? state : JSON.stringify(state)) + '\n';
    const line = checkLine(job, feature, m, { system: ids.map(id => questions[id].instructions + (questions[id].criteria ? ' ' + JSON.stringify(questions[id].criteria) : ' (yes or no)')).join('\n'),
      user: `${stateText}[${what || 'no pictures or sound'} at a time, on this computer; the pictures and the sound themselves aren’t kept here]` });
    if (job && !job.check) job = null;   // it only stood for the piece of work
    return use(m.id, { job }, async url => {
      const t0 = Date.now(), got = [];
      for (const lot of lots) {
        const answers = {};
        for (const id of ids) {
          if (job && job.check) job.check();
          let r;
          try { r = await US.ai.helper({ url, path: '/v1/systemone', record: line.h, job, body: { state, files: lot, questions: { [id]: questions[id] } } }); }
          catch (e) {
            line.add(0, String(e && (e.detail || e.message) || e));
            throw e;
          }
          const a = r.status === 200 && r.json && r.json.answers, detail = `${r.status}: ${String(r.text || '').slice(0, 400)}`;
          if (!a || !a[id]) {
            line.add(0, r.status === 200 ? 'an answer was missing' : 'HTTP ' + r.status);
            if (r.status === 501) throw bad(`${m.name} can’t make quick checks with the helper that’s here.`, 'Settings › Vision & listening models: check for updates.', detail);
            if (r.status === 400) throw bad(`${m.name} couldn’t take that question.`, 'Check for updates to Ultra Studio, and to the models in Settings › Vision & listening models.', detail);
            throw bad(`${m.name} gave no proper answer.`, 'Try again.', detail);
          }
          line.add(r.json.usage && r.json.usage.input_tokens);
          answers[id] = a[id];
        }
        got.push(answers);
      }
      return { answers: averaged(got), ms: Date.now() - t0 };
    });
  }
  async function startNow(id, { job, hold = null, spawn = require('child_process').spawn, waitMs = 180000 } = {}) {
    if (job && job.check) job.check();
    const m = get(id);
    if (!m || !installed(m)) throw new US.UserError('AI_FAILED', { title: 'That model isn’t on this computer.', action: 'Settings › Vision & listening models: press Download.' });
    if (!runtime.installed()) throw new US.UserError('AI_FAILED', { title: 'The helper that runs models isn’t on this computer.', action: 'Settings › Vision & listening models: press Download – the helper comes with it.' });
    if (tooOld(m)) throw new US.UserError('AI_FAILED', { title: `${m.name} needs a newer helper than the one here.`, action: 'Settings › Vision & listening models: press Download next to “Updates available”.', detail: `helper ${helperHere().version}, needs b${m.needs}` });
    if (helper.proc && helper.model === id && helper.url) { if (hold) helper.holds.add(hold); touch(); return helper.url; }
    await untilFree(job, id);
    stop(); await allGone();
    const gen = helper.gen, stopped = () => new US.UserError('AI_FAILED', { title: `${m.name} was stopped while it was starting.`, action: 'Try again.' });
    helper.model = id;
    helper.starting = (async () => {
      const port = await freePort(), url = `http://127.0.0.1:${port}`;
      if (helper.gen !== gen || closing) throw stopped();
      const args = startArgs(m, port);
      let err = '', gone = false;
      const exe = exePath(), p = spawn(exe, args, { cwd: path.dirname(exe), windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
      helper.proc = p; procs.add(p);
      watch(p.pid);
      if (p.stderr) p.stderr.on('data', b => { err = (err + b).slice(-3000); });
      p.on('error', e => { gone = true; if (!p.pid) procs.delete(p); err += String(e && e.message || e); });
      p.on('exit', () => { gone = true; procs.delete(p); if (helper.proc === p) { helper.proc = null; helper.url = ''; helper.model = ''; helper.holds.clear(); } });
      try { os.setPriority(p.pid, 10); } catch (e) { /* stays at the usual priority */ }
      job && job.busy(`Starting ${m.name} on this computer`, 'computer');
      const t0 = Date.now();
      for (;;) {
        if (helper.gen !== gen) throw stopped();
        if (gone) throw new US.UserError('AI_FAILED', { title: `${m.name} couldn’t start on this computer.`, action: 'It may need more memory than is free. Try a smaller model, or close other apps.', detail: err.slice(-1200) });
        if ((await health(url)) === 200) break;
        if (Date.now() - t0 > waitMs) { stop(); throw new US.UserError('AI_FAILED', { title: `${m.name} took too long to start.`, action: 'Try again, or a smaller model.', detail: err.slice(-1200) }); }
        job && job.check && job.check();
        await pause(400);
      }
      if (helper.gen !== gen) throw stopped();
      helper.url = url; helper.starting = null; if (hold) helper.holds.add(hold); touch();
      US.log('info', `${m.name} is running on this computer (the helper, ${url})`, '', 'understand');
      return url;
    })();
    try { return await helper.starting; } catch (e) { if (helper.gen === gen) stop(); throw e; }
  }
  try { process.on('exit', stopAll); } catch (e) { /* no process events here */ }
  try { window.addEventListener('beforeunload', stopAll); } catch (e) { /* tests */ }

  /** Do something to the files the helper runs from: after the answer in hand, with the helper stopped, and before anything else starts. */
  const whenIdle = (job, fn) => inLine(job, async () => { await untilFree(job); while (running.size) { if (job && job.check) job.check(); await pause(100); } stop(); await allGone(); return fn(); });

  /** Download a model – and the helper, the first time – as one job. */
  async function download(id, job, opts = {}) {
    const m = get(id);
    if (!m) throw new US.UserError('NOTHING_FOUND', { title: 'That model isn’t in the list.' });
    job && job.set({ who: 'computer', msg: `Downloading ${m.name} (${fmtSize(totalBytes(m))})` });
    if (!opts.skipRuntime && (!runtimeOf(m.runtime).installed() || tooOld(m))) { job && job.range(0, 0.03); await runtimeOf(m.runtime).install(job, opts); job && job.range(0.03, 1); }
    await fetchAll(m.files.concat(m.extraFiles || []), US.fsx.ensureDir(modelDir(m)), job, m.name, opts);
    job && job.range(0, 1);
    // an older version of the same model is no longer needed (once nothing is running from it)
    if (oldVersions().some(o => o.id === id)) await whenIdle(job, sweep);
    if (m.use.includes('vision') && !US.settings.get('understand.visionModel', '')) US.settings.set('understand.visionModel', id);
    if (m.use.includes('decide') && !US.settings.get('understand.decideModel', '')) US.settings.set('understand.decideModel', id);   // 'off' = the editor said no
    if (m.use.includes('find') && !US.settings.get('understand.findModel', '')) US.settings.set('understand.findModel', id);
    if (m.use.includes('speakers') && !US.settings.get('understand.speakersModel', '')) US.settings.set('understand.speakersModel', id);
    US.bus.emit('models', { id, installed: true });
    return { summary: `${m.name} is on this computer (${fmtSize(totalBytes(m))})` };
  }

  /* ---------- updates ---------- */
  function fetchText(url, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const req = require('https').get(url, { headers: { 'user-agent': 'JMG-Ultra-Studio' }, timeout: timeoutMs }, res => { if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); } const c = []; res.on('data', x => { c.push(x); if (c.length > 400) req.destroy(new Error('too big')); }); res.on('end', () => resolve(Buffer.concat(c).toString('utf8'))); });
      req.on('error', reject); req.on('timeout', () => req.destroy(new Error('timeout')));
    });
  }
  const allPrograms = man => [''].concat(Object.keys(man.runtimes || {}));
  /**
   * What a list has newer than what is on this computer: [{id, name, from, to, bytes}] (and the helper). Compared with the
   * disk, not with the list in use – so a newer version that came with an app update is offered too.
   */
  function updatesIn(next, cur = manifest()) {
    const out = [];
    let names = []; try { names = fs.readdirSync(dir()); } catch (e) { /* none yet */ }
    const whole = n => { try { const fsIn = fs.readdirSync(path.join(dir(), n)); return fsIn.some(f => /\.gguf$/.test(f)) && !fsIn.some(f => /\.part$/.test(f)); } catch (e) { return false; } };
    for (const n of next.models) {
      if (installed(n)) continue;
      const c = cur.models.find(x => x.id === n.id), had = c && String(c.version) !== String(n.version) && installed(c) ? c.version
        : (names.map(x => (x.startsWith(n.id + '-v') ? x.slice(n.id.length + 2) : '')).filter(v => v && v !== String(n.version) && whole(n.id + '-v' + v)).pop() || '');
      if (had) out.push({ id: n.id, name: n.name, from: had, to: n.version, bytes: totalBytes(n) });
    }
    for (const rt of allPrograms(next)) {
      const h = helperHere(next, rt), b = buildIn(next, rt), want = wantedIn(next, rt);
      if (h && b && h.version !== want && !(compareVer(h.version, want) > 0) && US.settings.get(skipKey(rt), '') !== want) out.push({ id: rt || 'llama-server', program: true, name: rt ? programIn(next, rt).short || rt : 'the helper', from: h.version, to: want, bytes: b.bytes });
    }
    return out;
  }
  /**
   * Look for a newer model list (a few KB from the app's own repository). Nothing is downloaded by this.
   * -> {checked, updates: [...], newer: the newer list or null}
   */
  async function checkUpdates({ fetch = fetchText } = {}) {
    let next = null;
    try { next = JSON.parse(await fetch(MANIFEST_URL)); } catch (e) { US.settings.set('understand.updateCheck', { at: Date.now(), ok: false }); return { checked: false, updates: [], newer: null, why: String(e && e.message || e) }; }
    if (!validManifest(next)) { US.settings.set('understand.updateCheck', { at: Date.now(), ok: false }); return { checked: false, updates: [], newer: null, why: 'The model list didn’t check out, so it was ignored.' }; }
    const cur = manifest(), newer = next.version > cur.version, updates = updatesIn(newer ? next : cur, cur);
    US.settings.set('understand.updateCheck', { at: Date.now(), ok: true, updates, version: next.version });
    // a list that only adds models changes nothing that is here and downloads nothing: it is simply the list from now on
    if (newer && !updates.length) adopt(next); else US.settings.set('understand.cataloguePending', newer ? next : null);
    if (newer) US.bus.emit('models', { list: next.version });
    return { checked: true, updates, newer: newer ? next : null };
  }
  const pendingList = () => { const p = US.settings.get('understand.cataloguePending', null); return p && validManifest(p) && p.version > manifest().version ? p : null; };
  /** Make a newer list the one in use. A model that is here but no longer in it is kept, marked as retired: it goes on working and can be deleted. */
  function adopt(next) {
    const gone = manifest().models.filter(m => !next.models.some(x => x.id === m.id) && installed(m)).map(m => Object.assign({}, m, { retired: m.retired || { since: next.date || '' } }));
    const was = manifest().runtimes || {}, theirs = {};   // and the program such a model runs in stays known
    for (const m of gone) if (m.runtime && was[m.runtime] && !(next.runtimes || {})[m.runtime]) theirs[m.runtime] = was[m.runtime];
    US.settings.set('understand.catalogue', gone.length ? Object.assign({}, next, { models: next.models.concat(gone) }, Object.keys(theirs).length ? { runtimes: Object.assign(theirs, next.runtimes) } : {}) : next); US.settings.set('understand.cataloguePending', null);
  }
  /** Remove what newer versions have replaced – only where the newer one is here, whole. Nothing may be running. */
  function sweep() {
    for (const o of oldVersions()) if (installed(o.id)) rmrf(o.dir);
    for (const rt of allPrograms(manifest())) { const h = helperHere(manifest(), rt); if (h && h.version === wantedIn(manifest(), rt)) for (const d of helperDirs(rt)) if (d !== h.dir) rmrf(d); }
  }
  /** Updates that haven't been taken yet: from the last check, or from the list this version of the app came with. */
  function pendingUpdates() {
    const p = pendingList(), ups = updatesIn(p || manifest());
    if (p && !ups.length) { adopt(p); whenIdle(null, sweep).catch(() => {}); }   // stopped after the last download: all of it is here, so it is simply in use
    return ups;
  }
  /**
   * Download the new versions of what is here, then take the newer list, then remove the old ones – in that order, so a
   * download that fails or is stopped leaves everything working as it was, and still offered.
   */
  async function applyUpdates(job, opts = {}) {
    const p = pendingList(), next = p || manifest(), ups = updatesIn(next);
    if (!p && !ups.length) return { summary: 'The models are up to date' };
    let n = 0, wontRun = false;
    for (const u of ups) {
      job && job.check();
      if (u.program) {
        try { await runtimeOf(u.id === 'llama-server' ? '' : u.id).install(job, Object.assign({}, opts, { list: next })); } catch (e) { if (!e.wontRun) throw e; wontRun = true; continue; }
      } else { const m = next.models.find(x => x.id === u.id); await fetchAll(m.files.concat(m.extraFiles || []), US.fsx.ensureDir(modelDir(m)), job, m.name, opts); }
      n++;
    }
    await whenIdle(job, () => { if (p) adopt(p); sweep(); });
    US.bus.emit('models', { updated: n });
    return { summary: (n ? `${US.plural(n, 'update')} downloaded` : 'The model list is up to date') + (wontRun ? ' – the new helper doesn’t run on this computer, so the one already here stays in use' : '') };
  }
  const autoUpdate = () => US.settings.get('understand.autoUpdate', false) === true;

  /* ---------- every model on this computer, once – and which job each can do ----------
     Three jobs: reading and writing (story work, Ask), looking at footage, listening. Two ways a model gets here:
     downloaded by Ultra Studio (it runs in the helper, nothing else to install), or the editor's own in Ollama or
     LM Studio. One setting per job; whatever is chosen there is the one used – nothing runs twice. */
  /** The same model under two spellings is one model: case, and Ollama's “:latest”. */
  const sameId = n => String(n || '').trim().toLowerCase().replace(/:latest$/, '');
  /**
   * The inventory from what was found. status: US.ai.localStatus(); names: what the app lists (both of its lists may
   * be given – doubles are dropped); caps: {name: ['vision', …] | null}; chosen: {text, look} (the editor's own model
   * for each job, kept in the list even when the app isn't running).
   * -> {server: {running, app}, models: [{key, id, name, from, here, size, can: {text, look, listen}, why: {…}, removable}]}
   * can.look: true, false (a text-only model) or null (the app doesn't say – LM Studio).
   */
  function inventoryFrom({ status = { ok: false, kind: '' }, names = [], caps = {}, chosen = {} } = {}) {
    const app = status.ok ? (status.kind === 'ollama' ? 'Ollama' : 'LM Studio') : '';
    const out = [];
    for (const m of list().filter(x => installed(x.id))) {
      out.push({ key: 'us:' + m.id, id: m.id, name: m.name, from: 'Ultra Studio', here: true, size: fmtSize(totalBytes(m)), removable: 'us',
        can: { text: false, look: m.use.includes('vision'), listen: m.use.includes('listening'), decide: m.use.includes('decide'), find: m.use.includes('find'), speakers: m.use.includes('speakers') }, why: { text: 'it is set up for looking and listening, not for story work' } });
    }
    const seen = new Set();
    const add = (name, here) => {
      const id = sameId(name); if (!id || seen.has(id)) return; seen.add(id);
      const kn = known().find(k => sameId(k.id) === id), c = Object.keys(caps).find(k => sameId(k) === id), cap = c ? caps[c] : null;
      const look = cap ? cap.includes('vision') : kn ? true : null;
      out.push({ key: 'own:' + name, id: name, name: kn ? kn.name : name, tag: name, from: app || 'Ollama or LM Studio', here, size: kn ? kn.size : '', removable: here && status.kind === 'ollama' ? 'ollama' : '',
        can: { text: true, look, listen: false }, why: Object.assign({ listen: 'Ultra Studio can only listen with its own models' }, look === false ? { look: 'a text-only model – it can’t look at pictures' } : {}) });
    };
    for (const n of names) add(n, true);
    const ownName = n => (/^us:/.test(n || '') ? '' : String(n || '').replace(/^own:/, ''));   // jobs() names its looking choice 'us:…' or 'own:…'
    for (const n of [chosen.text, chosen.look].map(ownName)) if (n) add(n, false);   // chosen, but the app isn't running (or the model has gone)
    return { server: { running: !!status.ok, app }, models: out };
  }
  /** Ask the computer: Ultra Studio's own models on disk, and what Ollama or LM Studio has. */
  async function inventory() {
    let status = { ok: false, kind: '' }, names = [];
    const caps = {};
    try { status = await US.ai.localStatus(); if (status.ok) names = await US.ai.localModels(); } catch (e) { /* not running */ }
    if (status.kind === 'ollama' && US.ai.localCaps) for (const n of names.slice(0, 40)) caps[n] = await US.ai.localCaps(n);
    return inventoryFrom({ status, names, caps, chosen: jobs() });
  }
  /** The model that finds shots by meaning: chosen, on this computer, and able to run. '' = words only. */
  function finder() { const f = String(US.settings.get('understand.findModel', '') || ''), m = get(f); return m && m.use.includes('find') && installed(m) && runtime.installed() ? f : ''; }
  /** The model that hears who is speaking: chosen, on this computer, and able to run. '' = the built-in way. */
  function speakersModel() { const v = String(US.settings.get('understand.speakersModel', '') || ''), m = get(v); return m && m.use.includes('speakers') && installed(m) && runtimeOf(m.runtime).installed() ? v : ''; }
  /** The model chosen for each job, as kept: {text (the editor's own model's name or ''), look ('us:id' | 'own:name' | ''), listen ('builtin' | id), decide ('' | id), find ('' for words only | id), speakers ('' for the built-in way | id)} */
  function jobs() {
    const v = String(US.settings.get('understand.visionModel', '') || ''), own = String(US.settings.get('footage.localModel', '') || '').trim();
    const mine = get(v) && installed(v) ? 'us:' + v : '';
    const l = String(US.settings.get('understand.listenModel', 'builtin') || 'builtin');
    return { text: String(US.settings.get('ai.localModel', '') || '').trim(), look: mine || ((v === 'own' || !v || !mine) && own ? 'own:' + own : ''), lookOwn: own, listen: get(l) && installed(l) ? l : 'builtin', decide: (decider() || {}).id || '', find: finder(), speakers: speakersModel() };
  }
  /** Choose the model for a job (a picker's value). One setting per job – what every tool then uses. */
  function setJob(job, value) {
    value = String(value || '');
    if (job === 'text') US.settings.set('ai.localModel', value.replace(/^own:/, ''));
    else if (job === 'look') {
      if (/^us:/.test(value)) US.settings.set('understand.visionModel', value.slice(3));
      else if (/^own:/.test(value)) { US.settings.set('footage.localModel', value.slice(4)); US.settings.set('understand.visionModel', 'own'); }
      else { US.settings.set('understand.visionModel', ''); US.settings.set('footage.localModel', ''); }
    } else if (job === 'listen') US.settings.set('understand.listenModel', value || 'builtin');
    else if (job === 'decide') US.settings.set('understand.decideModel', value || 'off');
    else if (job === 'find') US.settings.set('understand.findModel', value || 'off');
    else if (job === 'speakers') US.settings.set('understand.speakersModel', value || 'off');
    US.bus.emit('models', { job });
  }
  /**
   * The pickers: for each job every model that could be listed, once, named with where it comes from; one that
   * can't do the job is greyed with the reason. -> {text|look|listen|decide|find|speakers: {value, options: [{value, label, disabled}]}}
   */
  function pickers(inv, now = jobs()) {
    const top = new Set(list().filter(m => !m.retired && m.best).map(m => m.id));
    const label = m => `${m.name}${m.from === 'Ultra Studio' ? (top.has(m.id) ? ' (recommended)' : '') : ` – from ${m.from}`}${m.here ? '' : ' (not found just now)'}`;
    const us = inv.models.filter(m => m.from === 'Ultra Studio'), own = inv.models.filter(m => m.from !== 'Ultra Studio');
    const text = [{ value: '', label: own.length ? 'None chosen' : 'None – this job needs a model from Ollama or LM Studio' }]
      .concat(own.map(m => ({ value: m.tag, label: label(m) })))
      .concat(us.map(m => ({ value: m.key, label: `${m.name} – from Ultra Studio (${m.can.look || m.can.listen ? 'looks and listens' : m.can.find ? 'finds shots' : m.can.speakers ? 'tells speakers apart' : 'quick checks'} only)`, disabled: true })));
    const look = [{ value: '', label: 'Off' }]
      .concat(us.filter(m => m.can.look).map(m => ({ value: m.key, label: label(m) })))
      .concat(own.map(m => (m.can.look === false ? { value: m.key, label: `${m.name} – from ${m.from} (text only – can’t look)`, disabled: true } : { value: m.key, label: label(m) + (m.can.look === null ? ' – must be a model that takes pictures' : '') })));
    const listen = [{ value: 'builtin', label: 'Built-in listening (recommended)' }]
      .concat(us.filter(m => m.can.listen).map(m => ({ value: m.id, label: `Built-in, then ${m.name} (slow, experimental)` })));
    const decide = [{ value: '', label: 'Off' }].concat(us.filter(m => m.can.decide).map(m => ({ value: m.id, label: label(m) })));
    const find = [{ value: '', label: 'Off – search by words only' }].concat(us.filter(m => m.can.find).map(m => ({ value: m.id, label: label(m) })));
    const speakers = [{ value: '', label: 'Built-in way, no model' }].concat(us.filter(m => m.can.speakers).map(m => ({ value: m.id, label: label(m) })));
    // what is chosen now, as the list spells it (the setting may say “Qwen3.5:4b” where Ollama says “qwen3.5:4b”)
    const pickOf = (opts, v, d) => { const o = v ? opts.find(o => !o.disabled && sameId(o.value) === sameId(v)) : null; return o ? o.value : d; };
    return { text: { value: pickOf(text, now.text, ''), options: text }, look: { value: pickOf(look, now.look, ''), options: look }, listen: { value: pickOf(listen, now.listen, 'builtin'), options: listen }, decide: { value: pickOf(decide, now.decide, ''), options: decide }, find: { value: pickOf(find, now.find, ''), options: find }, speakers: { value: pickOf(speakers, now.speakers, ''), options: speakers } };
  }

  /* ---------- the recommended set: one model a job, one button ----------
     Nobody should have to know one model from another, so the catalogue's `best` picks for them. The pickers stay for
     whoever wants something else. Listening needs no model of its own: it is built in, and the quick-checks model tells
     laughter, clapping and crying (22 Dec 2026: 92% of everyday sounds right, Gemma 4 E2B 13%). */
  const SET = [['vision', 'look'], ['decide', 'decide'], ['find', 'find'], ['speakers', 'speakers']];
  const missingBytes = m => m.files.concat(m.extraFiles || []).reduce((n, f) => n + (US.fsx.size(path.join(modelDir(m), f.name)) === f.bytes ? 0 : f.bytes), 0);
  /**
   * The recommended models for this kind of computer, and how things stand.
   * -> {items: [{job, model, here, used, other (the key or id of another model chosen for that job, '' = none)}], bytes: still to download, programs included, total: what they take, here: all of them, used: all of them, off: none is here and nothing else is chosen}
   */
  function theSet() {
    const now = jobs(), items = [], programs = new Set();
    for (const [use, job] of SET) {
      const m = list().find(x => !x.retired && bestFor(x, use) && x.use.includes(use)), rt = m && runtimeOf(m.runtime);
      if (!m || !rt.supported()) continue;
      const ready = rt.installed() && !tooOld(m), here = installed(m) && ready, val = String(now[job] || '').replace(/^us:/, '');
      if (!ready) programs.add(m.runtime || '');
      items.push({ job, model: m, here, used: here && val === m.id, other: val && val !== m.id ? now[job] : '' });
    }
    return { items, bytes: items.reduce((n, x) => n + missingBytes(x.model), 0) + [...programs].reduce((n, rt) => n + runtimeOf(rt).bytes(), 0), total: items.reduce((n, x) => n + totalBytes(x.model), 0),
      here: items.length > 0 && items.every(x => x.here), used: items.length > 0 && items.every(x => x.used) };
  }
  /** Use the recommended model for a job – and what goes with it, so nothing else needs setting. */
  function useBest(x) {
    if (x.job === 'look') US.settings.set('footage.with', '');   // Ask's questions about a clip follow: this computer when it can look
    if (x.job === 'decide') setJob('listen', 'builtin');         // it tells sounds apart better than a listening model, and far quicker
    setJob(x.job, (x.job === 'look' ? 'us:' : '') + x.model.id);
  }
  /** Use the whole set, as far as it is here. */
  function useSet() { const S = theSet(); S.items.filter(x => x.here).forEach(useBest); return S; }
  /** A job whose bar is the stretch a–b of another's, so a download with its own steps can be one of several. */
  function partOf(job, a, b, say) {
    let r = [0, 1]; const o = {};
    for (const k of ['set', 'busy', 'check', 'log']) o[k] = (...x) => { if (job[k]) job[k](...x); return o; };
    o.range = (x, y) => { r = [x, y]; return o; };
    o.progress = (f, msg) => { job.progress(a + (r[0] + f * (r[1] - r[0])) * (b - a), msg ? say + msg : undefined); return o; };
    Object.defineProperty(o, 'cancelled', { get: () => job.cancelled });
    return o;
  }
  /**
   * Download what is missing of the recommended set and use it. Each model is in use as soon as it is here, so one that
   * was stopped half-way keeps what it had and carries on next time. A program that won't run on this computer costs
   * only its own model.
   */
  async function downloadSet(job, opts = {}) {
    const S = theSet(), todo = S.items.filter(x => !x.here), left = [];
    if (freeSpace(dir()) < S.bytes * 1.05) throw new US.UserError('AI_FAILED', { title: 'There isn’t room for the models on this disk.', action: `They need ${fmtSize(S.bytes)}. Free some space, or move the models folder: Settings › Vision & listening models › Choose the models yourself.` });
    let at = 0; const all = todo.reduce((n, x) => n + totalBytes(x.model), 0) || 1;
    for (let i = 0; i < todo.length; i++) {
      const x = todo[i], n = totalBytes(x.model); job && job.check && job.check();
      try { await download(x.model.id, job && partOf(job, at / all, (at + n) / all, `${i + 1} of ${todo.length} · `), opts); useBest(x); }
      catch (e) { if (!e || !e.wontRun || !x.model.runtime) throw e; left.push(x.model.name); }
      at += n;
    }
    useSet();
    return { summary: left.length ? `The models are here and in use, except ${left.join(' and ')}, which doesn’t run on this computer` : `${US.plural(S.items.length, 'model')} here and in use`, left };
  }

  US.models = { theSet, useSet, downloadSet, sameId, inventory, inventoryFrom, jobs, setJob, pickers, BUILTIN, MANIFEST_URL, manifest, validManifest, list, get, totalBytes, fmtSize, dir, modelDir, fileOf, installed, remove, oldVersions, fetchFile, sha256File, download, runtime, runtimeOf, track, recommended, known, tooOld, startArgs, start, use, ask, decide, decider, stop, rest, helper, touch, watch, checkUpdates, pendingUpdates, applyUpdates, updatesIn, autoUpdate, platformKey };
})();
