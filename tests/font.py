"""把畫面用到的字從霞鶩文楷 (OFL) 抽出來。用法：python3 tests/font.py LXGWWenKai-Bold.ttf"""
import sys, glob, os
from fontTools import subset
from fontTools.ttLib import TTFont
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
text = ''.join(open(f, encoding='utf8').read() for f in [root + '/index.html', *glob.glob(root + '/js/*.js')])
chars = {c for c in text if ord(c) > 0x2000} | set(map(chr, range(32, 127)))
f = TTFont(sys.argv[1]); s = subset.Subsetter(); s.populate(unicodes=[ord(c) for c in chars]); s.subset(f)
for n in f['name'].names:
    if n.nameID in (1, 3, 4, 6, 16): n.string = 'TaijiKai'
f.flavor = 'woff2'; f.save(root + '/fonts/taiji-kai.woff2'); print(len(chars), os.path.getsize(root + '/fonts/taiji-kai.woff2'))
