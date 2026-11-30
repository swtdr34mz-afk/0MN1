// Baut src/ zu einer einzigen Datei index.html (für GitHub Pages und zum Teilen).
// Aufruf: node build.js
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const version = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).version;

let html = src('index.template.html');
html = html.replace('<!--STYLE-->', () => `<style>\n${src('style.css')}\n</style>`);
const files = ['sysex.js', 'i18n.js', 'dev-yamaha-fm.js', 'native.js', 'dev-others.js', 'dev-swtd.js', 'virtual.js', 'midi.js', 'library.js', 'core.js', 'r3pl1c4.js', 'app.js'];
// die gemeinsamen Synth-Beschreibungen (synths/*.json, swtd-synth/1 – dieselben wie in den Plugins)
const synthDir = path.join(__dirname, 'synths');
const synths = fs.existsSync(synthDir) ? fs.readdirSync(synthDir).filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(fs.readFileSync(path.join(synthDir, f), 'utf8'))) : [];
const scripts = `<script>window.OMNI = { version: ${JSON.stringify(version)}, swtdSynthDescriptions: ${JSON.stringify(synths)} };</script>\n` + files.map(f => `<script>\n${src(f)}\n</script>`).join('\n');
html = html.replace('<!--SCRIPTS-->', () => scripts);
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('index.html gebaut (v' + version + '):', (html.length / 1024).toFixed(0), 'KB');
