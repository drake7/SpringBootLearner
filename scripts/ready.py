# Dev helper: python3 scripts/ready.py <lesson-id> [predict]  marks a lesson ready (and predict:true) in lessons.js
import re, sys
p = 'assets/lessons.js'; s = open(p).read()
lid = sys.argv[1]
m = re.search(r'id: "%s",(?:.|\n)*?ready: (false|true)' % re.escape(lid), s)
blk = m.group(0)
new = blk.replace('ready: false', 'ready: true')
if len(sys.argv) > 2: new = new.replace('predict: false', 'predict: true')
s = s.replace(blk, new, 1); open(p, 'w').write(s)
