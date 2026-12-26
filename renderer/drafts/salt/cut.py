"""python3 -I cut.py names... : r/<n>.* -> pic/<n>.png (its shadow in the alpha) and pic/<n>-m.png (its mirror image)"""
import sys, os; import numpy as np; from PIL import Image, ImageFilter; O = os.path.dirname(os.path.abspath(__file__)); os.makedirs(O + '/pic', exist_ok=True)
for n in sys.argv[1:]:
    f = O + '/r/' + n; L = lambda k: np.asarray(Image.open(f + '.' + k + '.png').convert('L')).astype(float) / 255; c = np.asarray(Image.open(f + '.col.png').convert('RGB')).astype(float); m = L('mask'); s = L('shade'); H, W = m.shape
    m = np.asarray(Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(.6))).astype(float) / 255; yy, xx = np.mgrid[0:H, 0:W]; e = np.minimum.reduce([xx, yy, W - 1 - xx, H - 1 - yy]) / W; fe = np.clip(e / .06, 0, 1)
    s = np.asarray(Image.fromarray((np.where(m > .5, 0, s) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(W / 260))).astype(float) / 255 * fe; A = 1 - (1 - m) * (1 - s * .55); tint = np.array([26, 40, 66.]); rgb = (c * m[..., None] + tint * (A - m)[..., None]) / np.maximum(A, 1e-3)[..., None]
    Image.fromarray(np.dstack([np.clip(rgb, 0, 255), A * 255]).round().astype('uint8'), 'RGBA').save(O + '/pic/' + n + '.png')
    if os.path.exists(f + '.mirror.png'): Image.fromarray(np.dstack([np.asarray(Image.open(f + '.mirror.png').convert('RGB')), (L('mirmask') * 255).astype('uint8')]), 'RGBA').save(O + '/pic/' + n + '-m.png')
