"""Draws simple test icons. Use: python make_icons.py <folder> <back colour> <budget|screen>"""
import sys
from PIL import Image, ImageDraw

OUT, BACK, KIND = sys.argv[1:4]


def icon(n, pad=0.0, rounded=True):
    k = n * 4
    im = Image.new('RGBA', (k, k), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    u, z = k / 512, 1 - 2 * pad
    if rounded:
        d.rounded_rectangle([0, 0, k - 1, k - 1], 112 * u, fill=BACK)
    else:
        d.rectangle([0, 0, k, k], fill=BACK)
    f = lambda x: (256 + (x - 256) * z) * u
    w = int(30 * u * z)
    if KIND == 'budget':
        d.rounded_rectangle([f(105), f(155), f(407), f(397)], 47 * u * z, outline='#fff', width=w)
        d.line([f(152), f(130), f(336), f(130)], fill='#fff', width=w)
        d.ellipse([f(302), f(252), f(350), f(300)], fill='#ffd166')
    else:
        d.rounded_rectangle([f(95), f(130), f(417), f(335)], 30 * u * z, outline='#fff', width=w)
        d.line([f(180), f(390), f(332), f(390)], fill='#fff', width=w)
        d.ellipse([f(232), f(208), f(280), f(256)], fill='#ffd166')
    return im.resize((n, n), Image.LANCZOS)


icon(192).save(OUT + '/icon-192.png')
icon(512).save(OUT + '/icon-512.png')
icon(512, 0.12, False).save(OUT + '/icon-maskable-512.png')
icon(180, 0.06, False).convert('RGB').save(OUT + '/icon-180.png')
shape = ('<rect x="120" y="170" width="272" height="212" rx="32"/><path d="M152 130h184"/><circle cx="326" cy="276" r="24" fill="#ffd166" stroke="none"/>' if KIND == 'budget'
         else '<rect x="110" y="145" width="292" height="175" rx="24"/><path d="M180 390h152"/><circle cx="256" cy="232" r="24" fill="#ffd166" stroke="none"/>')
open(OUT + '/icon.svg', 'w', newline='\n').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="%s"/><g fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round">%s</g></svg>\n' % (BACK, shape))
