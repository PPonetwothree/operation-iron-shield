/*
 * Builds iron-shield-standalone.html: a single-file version with styles.css and script.js inlined.
 * Chart.js is still loaded from the CDN; when offline the app falls back to built-in SVG charts.
 *   node tools/build-standalone.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const js = fs.readFileSync(path.join(ROOT, 'script.js'), 'utf8').replace(/<\/script>/gi, '<\/script>');
html = html.replace('<link rel="stylesheet" href="styles.css">', () => `<style>\n${css}\n</style>`);
html = html.replace('<script src="script.js" defer></script>', '');
html = html.replace('</body>', () => `<script>\n${js}\n</script>\n</body>`);
fs.writeFileSync(path.join(ROOT, 'iron-shield-standalone.html'), html);
console.log('iron-shield-standalone.html written (' + Math.round(html.length / 1024) + ' KB)');
