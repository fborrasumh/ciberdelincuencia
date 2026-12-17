// Comprueba que cada t('frase') de evaluacion.js tiene traducción en inglés y portugués:  node tests/i18n_check.js
const fs = require('fs'), vm = require('vm'), path = require('path'), src = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const ctx = {}; vm.createContext(ctx); vm.runInContext(src('i18n.js') + '\n' + src('i18n_eval.js') + '\n;this.I18N=I18N;', ctx);
const js = src('evaluacion.js'), lits = new Set(); let m;
const rx = /\bt\(\s*'((?:[^'\\]|\\.)*)'/g; while ((m = rx.exec(js))) lits.add(m[1].replace(/\\'/g, "'"));
const extra = [...js.matchAll(/(?:AV_TXT = \{|FILTROS = \[|TABS = \[)([\s\S]*?)(?:\};|\];)/g)].flatMap(x => [...x[1].matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(y => y[1]));
const faltan = []; for (const k of [...lits, ...extra]) { if (/^[a-z_]+$/.test(k) || k.startsWith('guia.')) continue; for (const l of ['en', 'pt']) if (ctx.I18N[l][k] === undefined) faltan.push(l + ': ' + k.slice(0, 70)); }
if (faltan.length) { console.log('Faltan traducciones:\n' + faltan.join('\n')); process.exit(1); } console.log(`✓ ${lits.size + extra.length} frases de evaluacion.js traducidas a en y pt`);
