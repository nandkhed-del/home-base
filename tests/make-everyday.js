// everyday/index.html is index.html with its own config, manifest and colors. Run `npm run everyday` after changing index.html.
const fs = require("node:fs"), path = require("node:path"), root = path.join(__dirname, "..");
const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error("expected once in index.html: " + a); return s.replace(a, b); };
function everydayHtml(){
  let s = fs.readFileSync(path.join(root, "index.html"), "utf8");
  s = swap(s, '<meta charset="utf-8">\n', '<meta charset="utf-8">\n<!-- Made from ../index.html by `npm run everyday`. Change that file, not this one. -->\n<base href="../">\n');
  s = swap(s, '<html lang="en">', '<html lang="en" class="everyday">');
  s = swap(s, 'content="#f4b43c"', 'content="#c5d8cb"');
  s = swap(s, 'href="icon-192.png"', 'href="everyday/icon-192.png"');
  s = swap(s, 'href="manifest.json"', 'href="everyday/manifest.json"');
  return swap(s, 'src="config.js', 'src="everyday/config.js');
}
module.exports = { everydayHtml };
if (require.main === module) fs.writeFileSync(path.join(root, "everyday", "index.html"), everydayHtml());
