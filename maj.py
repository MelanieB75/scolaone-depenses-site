# Met à jour index.html : chaque fichier de l'application est appelé avec une empreinte de son contenu
# (?v=…), via une « import map ». Le navigateur recharge ainsi tout fichier modifié, et garde les autres en cache.
import hashlib, json, pathlib, re
root = pathlib.Path(__file__).parent
h = lambda f: hashlib.sha256((root / f).read_bytes()).hexdigest()[:10]
mods = sorted(p.name for p in root.iterdir() if p.suffix in ('.mjs', '.js'))
imap = {'imports': {'./' + m: './' + m + '?v=' + h(m) for m in mods}}
html = (root / 'index.html').read_text()
html = re.sub(r'<script type="importmap">.*?</script>', '', html, flags=re.S)
html = re.sub(r'href="scolaone-1013\.css[^"]*"', 'href="scolaone-1013.css?v=' + h('scolaone-1013.css') + '"', html)
html = re.sub(r'<script type="module" src="app-1013\.js[^"]*"></script>',
              '<script type="importmap">' + json.dumps(imap) + '</script><script type="module" src="app-1013.js?v=' + h('app-1013.js') + '"></script>', html)
(root / 'index.html').write_text(html)
print(len(mods), 'fichiers versionnés')
