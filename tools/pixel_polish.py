"""像素角色整理 v3：剝掉切圖時帶進來的灰邊 → 銳利化、提色 → 減色 → 身體加 1px 墨線（飄在旁邊的特效不加）。"""
from PIL import Image, ImageFilter, ImageEnhance
import numpy as np
from scipy import ndimage

INK = (27, 30, 60)
CROSS = np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]])


def peel_grey(a, mask, passes=8):
    """外圈的中性灰（切圖殘渣）一層一層剝掉；很亮的白（毛、衣服）和很暗的原描邊保留。"""
    rgb = a[..., :3].astype(int)
    spread = rgb.max(-1) - rgb.min(-1)
    val = rgb.max(-1)
    greyish = (spread < 24) & (val > 140) & (val < 232) | (spread < 14) & (val > 70) & (val <= 140)
    for _ in range(passes):
        rim = mask & ~ndimage.binary_erosion(mask, CROSS)
        kill = rim & greyish
        if not kill.any():
            break
        mask = mask & ~kill
    return mask


def drop_grey_holes(a, mask, min_size=10):
    """被翅膀、魔力圈包在裡面的大片中性灰（原背景的棋盤格）挖成透明。只給本身沒有灰色部位的角色用。"""
    rgb = a[..., :3].astype(int)
    spread = rgb.max(-1) - rgb.min(-1)
    val = rgb.max(-1)
    grey = mask & (spread < 22) & (val > 150) & (val < 225)
    lab, n = ndimage.label(grey, structure=np.ones((3, 3)))
    if n:
        sizes = ndimage.sum(grey, lab, range(1, n + 1))
        for i, sz in enumerate(sizes, 1):
            if sz >= min_size:
                mask = mask & ~(lab == i)
    return mask


def drop_debris(a, mask, passes=3):
    """原圖棋盤格留下的 1–2px 灰色細線：只挖「又細又灰」的像素，粗的灰色部位（盔甲、狼毛）不動。"""
    rgb = a[..., :3].astype(int)
    spread = rgb.max(-1) - rgb.min(-1)
    val = rgb.max(-1)
    grey = (spread < 30) & (val > 55) & (val < 235)
    for _ in range(passes):
        thick = ndimage.binary_opening(mask, np.ones((3, 3)))
        kill = mask & ~thick & grey
        if not kill.any():
            break
        mask = mask & ~kill
    return mask


def drop_aura(a, mask, hue=(190, 300), min_sat=12, grow=3, boxes=None):
    """挖掉整片帶棋盤格的光芒（例如紫色星空）：先找這段色相，再把夾在裡面、旁邊的灰格一起挖掉。光芒改用程式畫。"""
    hsv = np.array(Image.fromarray(a[..., :3]).convert("HSV")).astype(int)
    h = hsv[..., 0] * 360 // 256
    rgb = a[..., :3].astype(int)
    spread = rgb.max(-1) - rgb.min(-1)
    val = rgb.max(-1)
    aura = mask & (h >= hue[0]) & (h < hue[1]) & (hsv[..., 1] >= min_sat) & (val > 60)
    zone = ndimage.binary_dilation(aura, np.ones((3, 3)), iterations=grow)
    grey = mask & zone & (spread < 34) & (val > 90)
    if boxes:                                   # 只在光芒所在的範圍內挖，角色本身（狼臉、法杖）不碰
        keep = np.zeros_like(mask)
        for x0, y0, x1, y1 in boxes:
            keep[y0:y1, x0:x1] = True
        aura &= keep; grey &= keep
    return mask & ~aura & ~grey


def drop_tint(a, mask, protect=(), max_sat=70, vmin=70, vmax=222, hue=None):
    """光芒裡帶顏色的棋盤格：保護角色本體的範圍，範圍外「不太鮮豔、不太亮」的像素挖掉。
    很亮的白（翅膀、光環）、很暗的描邊、鮮豔的寶石保留。hue 可以再限制色相範圍。"""
    hsv = np.array(Image.fromarray(a[..., :3]).convert("HSV")).astype(int)
    h = hsv[..., 0] * 360 // 256
    sel = mask & (hsv[..., 1] <= max_sat) & (hsv[..., 2] >= vmin) & (hsv[..., 2] <= vmax)
    if hue:
        lo, hi = hue
        sel &= ((h >= lo) | (h < hi)) if lo > hi else ((h >= lo) & (h < hi))
    for x0, y0, x1, y1 in protect:
        sel[y0:y1, x0:x1] = False
    return mask & ~sel


def smooth_tint(a, mask, protect=(), max_sat=90, vmin=70, vmax=228, hue=None, sigma=5.0, lift=1.0, boxes=None,
                glow=None, mix=0.0, alpha=255, min_sat=0):
    """光芒和棋盤格交錯得太密、挖不乾淨時：不挖，改成把那一片「抹平」成柔和的光（棋盤格紋路消失，形狀保留）。"""
    hsv = np.array(Image.fromarray(a[..., :3]).convert("HSV")).astype(int)
    h = hsv[..., 0] * 360 // 256
    sel = mask & (hsv[..., 1] <= max_sat) & (hsv[..., 1] >= min_sat) & (hsv[..., 2] >= vmin) & (hsv[..., 2] <= vmax)
    if hue:
        lo, hi = hue
        sel &= ((h >= lo) | (h < hi)) if lo > hi else ((h >= lo) & (h < hi))
    if boxes:
        keep = np.zeros_like(sel)
        for x0, y0, x1, y1 in boxes:
            keep[y0:y1, x0:x1] = True
        sel &= keep
    for x0, y0, x1, y1 in protect:
        sel[y0:y1, x0:x1] = False
    w = ndimage.gaussian_filter(sel.astype(float), sigma)
    out = a.copy()
    for c in range(3):
        sm = ndimage.gaussian_filter(a[..., c].astype(float) * sel, sigma) / np.maximum(w, 1e-6)
        if glow:                                   # 再往發光的顏色靠（例如金白色）
            sm = sm * (1 - mix) + glow[c] * mix
        out[..., c] = np.where(sel, np.clip(sm * lift, 0, 255), a[..., c])
    return out, sel, alpha


def drop_outside(a, mask, dark=80, grow=1, max_sat=255, protect=(), boxes=None):
    """從圖片外面往內淹：碰到深色描邊就停。淹得到、又不鮮豔的像素就是背景殘渣（光芒裡的棋盤格），挖掉。
    角色有完整描邊的部位淹不進去，所以不會被挖。"""
    hsv = np.array(Image.fromarray(a[..., :3]).convert("HSV")).astype(int)
    wall = mask & (hsv[..., 2] < dark)
    wall = ndimage.binary_dilation(wall, CROSS, iterations=grow) & mask
    open_ = ~wall
    for x0, y0, x1, y1 in protect:
        open_[y0:y1, x0:x1] = False
    lab, _ = ndimage.label(open_, structure=CROSS)
    H, W = mask.shape
    seeds = set(np.unique(lab[~mask])) | set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    seeds.discard(0)
    reach = np.isin(lab, list(seeds)) & mask & (hsv[..., 1] <= max_sat)
    if boxes:
        keep = np.zeros_like(reach)
        for x0, y0, x1, y1 in boxes:
            keep[y0:y1, x0:x1] = True
        reach &= keep
    return mask & ~reach


def colorize(img, hue, sat=90, max_sat=70, darken=1.0, max_val=255):
    """把灰黑的盔甲染色（例如黑甲染成暗紅甲）：不鮮豔的像素換成指定色相，亮度不變；原本就鮮豔的火光、寶石不動。"""
    hsv = np.array(img.convert("HSV")).astype(int)
    sel = (hsv[..., 1] <= max_sat) & (hsv[..., 2] <= max_val)   # 很亮的金屬刃不染
    hsv[..., 0] = np.where(sel, hue * 256 // 360, hsv[..., 0])
    hsv[..., 1] = np.where(sel, np.maximum(hsv[..., 1], sat), hsv[..., 1])
    hsv[..., 2] = np.where(sel, (hsv[..., 2] * darken).clip(0, 255), hsv[..., 2])
    return Image.fromarray(hsv.astype(np.uint8), "HSV").convert("RGB")


def drop_grey_blobs(a, mask, grey_ratio=0.7, fill=0.6):
    """飄在角色旁邊的灰色方塊（棋盤格碎片）：不是最大塊、幾乎都是灰色、形狀方方正正的，就挖掉。"""
    rgb = a[..., :3].astype(int)
    grey = (rgb.max(-1) - rgb.min(-1)) < 24
    lab, n = ndimage.label(mask, structure=np.ones((3, 3)))
    if n < 2:
        return mask
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    big = int(np.argmax(sizes)) + 1
    for i, box in enumerate(ndimage.find_objects(lab), 1):
        if i == big or box is None:
            continue
        comp = lab[box] == i
        area = comp.sum()
        if area > sizes[big - 1] * 0.12:
            continue
        if grey[box][comp].mean() >= grey_ratio and area / comp.size >= fill:
            mask[box] &= ~comp
    return mask


def dye(img, lo, hi, to, max_val=170, min_sat=45, lift=1.35, sat=1.0, min_val=0, protect=(), set_sat=None, vmap=None):
    """只把「暗、又有顏色」的部分染成別的顏色（例如紫紅和服染成金色）；亮的尾巴、頭髮、皮膚不動。"""
    hsv = np.array(img.convert("HSV")).astype(float)
    h = hsv[..., 0] * 360 / 256
    sel = ((h >= lo) | (h < hi)) if lo > hi else ((h >= lo) & (h < hi))
    sel &= (hsv[..., 1] >= min_sat) & (hsv[..., 2] <= max_val) & (hsv[..., 2] >= min_val)
    for x0, y0, x1, y1 in protect:
        sel[y0:y1, x0:x1] = False
    hsv[..., 0] = np.where(sel, to * 256 / 360, hsv[..., 0])
    hsv[..., 1] = np.where(sel, (hsv[..., 1] * sat).clip(0, 255) if set_sat is None else set_sat, hsv[..., 1])
    if vmap:                                       # 亮度重新對應到新的範圍，保留明暗層次（淺粉紅 → 深藍紫）
        lo_in, hi_in, lo_out, hi_out = vmap
        v = (hsv[..., 2] - lo_in) / max(hi_in - lo_in, 1)
        hsv[..., 2] = np.where(sel, (lo_out + v.clip(0, 1) * (hi_out - lo_out)), hsv[..., 2])
    else:
        hsv[..., 2] = np.where(sel, (hsv[..., 2] * lift).clip(0, 255), hsv[..., 2])
    return Image.fromarray(hsv.astype(np.uint8), "HSV").convert("RGB")


def draw_panther_head(a, mask, x, y, s=1.0):
    """馴獸師第 3 階段：黑豹的頭在原圖被棋盤格吃光，重畫一顆朝右的頭（深藍黑色系，上緣有火光反射）。"""
    from PIL import ImageDraw
    W, H = mask.shape[1], mask.shape[0]
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    def E(cx, cy, rx, ry, c): d.ellipse([x + (cx - rx) * s, y + (cy - ry) * s, x + (cx + rx) * s, y + (cy + ry) * s], fill=c)
    def P(pts, c): d.polygon([(x + px * s, y + py * s) for px, py in pts], fill=c)
    BASE, SHADE, LIGHT, GLOW = (46, 50, 74, 255), (30, 33, 50, 255), (78, 84, 114, 255), (214, 128, 60, 255)
    P([(2, 9), (5, 0), (9, 8)], SHADE)                 # 後面那隻耳朵
    E(9, 11, 8, 7, BASE)                               # 頭
    E(17, 14, 5.5, 4, BASE)                            # 嘴部
    P([(5, 7), (8, -2), (12, 6)], BASE)                # 前面的耳朵
    P([(7, 5), (8, 1), (10, 5)], (120, 70, 90, 255))   # 耳朵內側
    E(9, 15, 7, 3, SHADE); E(17, 16.5, 4.5, 1.8, SHADE)  # 下巴陰影
    E(8, 7, 5, 2, LIGHT)                               # 額頭受光
    d.line([(x + 4 * s, y + 5 * s), (x + 13 * s, y + 4 * s)], fill=GLOW, width=1)   # 火光照到的上緣
    a2 = np.array(lay)
    a2[int(y + 10 * s), int(x + 13 * s):int(x + 15 * s)] = (230, 240, 90, 255)     # 眼睛
    a2[int(y + 10 * s), int(x + 14 * s)] = (20, 22, 30, 255)                      # 瞳孔
    a2[int(y + 12 * s), int(x + 21 * s)] = (20, 22, 30, 255)                      # 鼻子
    a2[int(y + 13 * s), int(x + 21 * s)] = (20, 22, 30, 255)
    for k in range(5):                                                           # 嘴巴
        a2[int(y + 16 * s), int(x + (16 + k) * s)] = (20, 22, 30, 255)
    on = a2[..., 3] > 0
    a[on] = a2[on]; mask |= on
    return a, mask


def draw_shapes(a, mask, polys=(), fill_holes=(), fill_color=(40, 44, 66)):
    """補畫被棋盤格吃掉的身體：polys 是多邊形（點列、顏色），fill_holes 把框內只剩外框的空心部位填滿。"""
    from PIL import ImageDraw
    H, W = mask.shape
    for x0, y0, x1, y1 in fill_holes:
        sub = mask[y0:y1, x0:x1]
        filled = ndimage.binary_fill_holes(ndimage.binary_closing(sub, np.ones((3, 3)), iterations=2))
        new = filled & ~sub
        a[y0:y1, x0:x1][new] = (*fill_color, 255)
        mask[y0:y1, x0:x1] |= new
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    for pts, col in polys:
        d.polygon([tuple(p) for p in pts], fill=tuple(col) + ((255,) if len(col) == 3 else ()))
    a2 = np.array(lay); on = a2[..., 3] > 0
    a[on] = a2[on]; mask |= on
    return a, mask


def shift_hue(img, lo, hi, by, darken=1.0, min_sat=40):
    """把某段色相（0–360 度）整段轉到別的顏色，例如粉紅轉成紫紅；金髮、膚色不在範圍內就不動。"""
    hsv = np.array(img.convert("HSV")).astype(int)
    h = hsv[..., 0] * 360 // 256
    sel = ((h >= lo) | (h < hi)) if lo > hi else ((h >= lo) & (h < hi))
    sel &= hsv[..., 1] >= min_sat
    hsv[..., 0] = np.where(sel, ((h + by) % 360) * 256 // 360, hsv[..., 0])
    hsv[..., 2] = np.where(sel, (hsv[..., 2] * darken).clip(0, 255), hsv[..., 2])
    return Image.fromarray(hsv.astype(np.uint8), "HSV").convert("RGB")


def polish(path, colors=96, sat=1.12, contrast=1.06, holes=False, hue=None, debris=False, aura=None, min_bit=8, tint=None, smooth=None, outside=None, recolor=None, peel=8, blobs=False, patch=None, flip=False, erase=None, fire=None, dyes=None, paint=None, head=None, shapes=None):
    im = Image.open(path).convert("RGBA")
    a = np.array(im)
    mask = a[..., 3] > 0
    soft = []                                      # 抹平後要半透明的區域
    if smooth:
        for sm in (smooth if isinstance(smooth, list) else [smooth]):
            a, sel, al = smooth_tint(a, mask, **sm)
            if al < 255:
                soft.append((sel, al))
    if aura:
        mask = drop_aura(a, mask, **aura)
    if tint:
        mask = drop_tint(a, mask, **tint)
    if outside:
        mask = drop_outside(a, mask, **outside)
    if peel:                                       # 劍刃、鎧甲是淺灰色的角色要少剝或不剝
        mask = peel_grey(a, mask, passes=peel)
    if holes:
        mask = drop_grey_holes(a, mask)
    if debris:
        mask = drop_debris(a, mask)
    if blobs:
        mask = drop_grey_blobs(a, mask)
    if fire:                                       # 原圖的火焰是半透明、跟棋盤格混在一起修不回來 → 清掉重畫像素火焰
        x0, y0, x1, y1 = fire["box"]; base = fire["base"]
        rgb = a[..., :3].astype(int)
        box = np.zeros_like(mask); box[y0:y1, x0:x1] = True
        mask &= ~(box & (rgb.max(-1) > fire.get("keep_dark", 105)))   # 只留暗色的身體
        top = np.zeros_like(mask); top[y0:base - fire.get("body_rows", 6), x0:x1] = True
        mask &= ~top                               # 背上方的殘線、灰格全部清掉
        # 一條一條畫火舌：底部寬、往上收細、尖端往後彎；顏色由中心往外：白黃 → 黃 → 橘 → 紅
        lean = fire.get("lean", 0.3)
        heat = np.zeros(mask.shape)                # 0~1，越大越靠火焰中心
        for px, ph, pw in fire["tongues"]:
            for d in range(int(ph) + 1):
                f = d / ph
                half = pw * (1 - f) ** 0.75 + (0.6 if f < 1 else 0)
                cx = px - lean * ph * f ** 1.6     # 越往上越往後彎
                y = base - d
                for x in range(int(cx - half - 1), int(cx + half + 2)):
                    if not (x0 <= x < x1 and y0 <= y <= base):
                        continue
                    r = abs(x - cx) / max(half, 0.5)
                    if r > 1:
                        continue
                    heat[y, x] = max(heat[y, x], (1 - r) * (1 - 0.7 * f))
        rgb = a[..., :3].astype(int)
        cols = [(200, 50, 26), (255, 122, 31), (255, 196, 58), (255, 243, 176)]
        for y, x in zip(*np.nonzero(heat > 0)):
            if mask[y, x] and rgb[y, x].max() <= fire.get("keep_dark", 105) and base - y < 3:
                continue                           # 背上那一排保留原本的身體
            h = heat[y, x]
            c = cols[3] if h > .62 else cols[2] if h > .4 else cols[1] if h > .18 else cols[0]
            a[y, x, :3] = c; a[y, x, 3] = 255; mask[y, x] = True
    if erase:                                      # 指定小範圍內的灰色棋盤格方塊清掉（武器、盔甲的顏色不是灰的，不受影響）
        rgb = a[..., :3].astype(int)
        grey = ((rgb.max(-1) - rgb.min(-1)) < 30) & (rgb.max(-1) > 100)
        for x0, y0, x1, y1 in erase:
            box = np.zeros_like(mask); box[y0:y1, x0:x1] = True
            mask &= ~(box & grey)
    if shapes:                                     # 補畫被棋盤格吃掉的腳
        a, mask = draw_shapes(a, mask, **shapes)
    if head:                                       # 重畫被棋盤格吃掉的頭
        a, mask = draw_panther_head(a, mask, **head)
    for pt in patch or []:                         # 補畫被去背吃掉的部位，例如白色帽沿
        cx, cy, rx, ry = pt["ellipse"]
        yy, xx = np.mgrid[0:mask.shape[0], 0:mask.shape[1]]
        inside = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 <= 1
        fill = inside & ~mask
        if pt.get("overwrite"):                    # 範圍內原本的雜點也蓋掉，只保留 keep 框
            fill = inside.copy()
            for x0, y0, x1, y1 in pt.get("keep", ()):
                fill[y0:y1, x0:x1] = False
        col = np.where((yy >= cy)[..., None], np.array(pt.get("shade", pt["color"])), np.array(pt["color"]))
        a[fill, :3] = col[fill]
        a[fill, 3] = 255
        mask = mask | fill
    lab, n = ndimage.label(mask)
    if n:
        sizes = ndimage.sum(mask, lab, range(1, n + 1))
        for i, s in enumerate(sizes, 1):
            if s < min_bit:
                mask[lab == i] = False
        lab, n = ndimage.label(mask)
    sizes = ndimage.sum(mask, lab, range(1, n + 1)) if n else []
    big = max(sizes) if n else 0
    body = np.zeros_like(mask)
    for i, s in enumerate(sizes, 1):
        if s >= big * 0.12:
            body |= lab == i
    img = Image.fromarray(a[..., :3], "RGB").filter(ImageFilter.UnsharpMask(radius=1.0, percent=60, threshold=2))
    img = ImageEnhance.Contrast(ImageEnhance.Color(img).enhance(sat)).enhance(contrast)
    for hs in hue or []:
        img = shift_hue(img, *hs)
    if recolor:
        img = colorize(img, **recolor)
    for d in dyes or []:
        img = dye(img, **d)
    arr = np.array(img)
    fill = arr[mask]
    arr[~mask] = np.median(fill, axis=0).astype(np.uint8) if len(fill) else 0
    q = np.array(Image.fromarray(arr).quantize(colors=colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).convert("RGB"))
    alpha = np.where(mask, 255, 0).astype(np.uint8)
    glow = np.zeros_like(mask)
    for sel, al in soft:
        alpha[sel & mask] = al
        body &= ~sel                               # 半透明的光不加墨線
        glow |= sel & mask
    out = np.dstack([q, alpha])
    H, W = mask.shape
    pad = np.zeros((H + 2, W + 2, 4), np.uint8)
    pad[1:-1, 1:-1] = out
    b2 = np.zeros((H + 2, W + 2), bool); b2[1:-1, 1:-1] = body
    m2 = np.zeros((H + 2, W + 2), bool); m2[1:-1, 1:-1] = mask
    edge = ndimage.binary_dilation(b2, CROSS) & ~m2
    pad[edge] = (*INK, 255)
    if glow.any():                                 # 人和柔光的交界也描一圈，人才不會融進光裡
        g2 = np.zeros((H + 2, W + 2), bool); g2[1:-1, 1:-1] = glow
        pad[ndimage.binary_dilation(b2, CROSS) & g2] = (*INK, 255)
    for x, y, hexc in paint or []:                 # 逐格手繪（座標是輸出圖，含外圈描邊）：例如重刻臉部表情
        pad[y, x] = (int(hexc[1:3], 16), int(hexc[3:5], 16), int(hexc[5:7], 16), 255)
    out_im = Image.fromarray(pad)
    if flip:                                       # 面向跟其他角色相反的，左右翻轉
        out_im = out_im.transpose(Image.FLIP_LEFT_RIGHT)
    return out_im


# 每個種族可以個別調整：sat 彩度、contrast 對比、colors 顏色數
TUNE = {
    # 精靈使：第 3、4 階段的精靈旁邊夾著棋盤格（保護人和精靈，範圍外的暗灰格挖掉）；
    # 第 5 階段的光芒和棋盤格交錯太密 → 換新外觀：抹平成半透明的金白柔光，翅膀和光環的亮線保留
    "spirit": {"sat": 1.15, "contrast": 1.08, "debris": True, "min_bit": 24, "holes": True, "stages": {
        2: {"holes": False, "peel": 1, "blobs": True, "min_bit": 30},   # 長矛的矛尖是淺灰色
        3: {"tint": {"max_sat": 80, "vmin": 40, "vmax": 215, "protect": [(38, 35, 86, 162), (0, 28, 22, 105), (98, 28, 128, 74)]}},
        4: {"tint": {"hue": (0, 70), "max_sat": 95, "vmin": 40, "vmax": 205, "protect": [(52, 28, 122, 155), (30, 18, 62, 150)]}},
        5: {"holes": False, "smooth": {"protect": [(86, 44, 104, 70), (66, 72, 120, 160)], "max_sat": 95, "vmax": 224, "sigma": 3,
                                       "glow": (255, 236, 190), "mix": 0.55, "alpha": 85}}}},
    # 死靈法師：第 3 階段紫水晶裡的棋盤格、第 5 階段紫色煙霧裡的棋盤格 → 抹平成半透明紫色靈氣（白色幽靈保留）
    "necromancer": {"sat": 1.1, "contrast": 1.1, "debris": True, "min_bit": 24, "holes": True, "stages": {
        # 第 1、2 階段兜帽的灰紫色部分當初被當成背景去掉了，依輪廓補回來
        1: {"patch": [{"ellipse": (40, 15, 10, 8), "color": (62, 56, 70), "shade": (46, 41, 54)}]},
        2: {"patch": [{"ellipse": (57, 14, 12, 13), "color": (56, 52, 62), "shade": (42, 38, 46)}]},
        3: {"smooth": [{"hue": (225, 320), "max_sat": 200, "vmin": 50, "vmax": 225, "boxes": [(98, 2, 131, 48)], "sigma": 2,
                        "glow": (150, 90, 230), "mix": 0.3, "alpha": 190},
                       {"max_sat": 45, "vmin": 80, "vmax": 220, "boxes": [(98, 2, 131, 48)], "sigma": 2,
                        "glow": (150, 90, 230), "mix": 0.5, "alpha": 150}]},
        5: {"holes": False, "smooth": [
            {"hue": (225, 320), "min_sat": 38, "vmin": 35, "vmax": 228, "sigma": 4, "glow": (140, 85, 220), "mix": 0.4, "alpha": 150},
            {"max_sat": 45, "vmin": 80, "vmax": 215, "protect": [(62, 20, 132, 173), (28, 5, 58, 173), (125, 88, 196, 173)],
             "sigma": 3, "glow": (150, 90, 230), "mix": 0.5, "alpha": 130}]}}},
    # 魔像：第 5 階段綠色光芒裡的棋盤格 → 身體描邊清楚，直接挖乾淨（保護鬍子），光芒改用程式畫
    "golem": {"sat": 1.15, "contrast": 1.08, "debris": True, "min_bit": 24, "holes": True, "stages": {
        # 第 4 階段手臂、腿上的藍灰石頭會被當成破洞挖掉
        4: {"holes": False, "debris": False, "peel": 2, "blobs": True, "min_bit": 30},
        5: {"tint": {"hue": (80, 190), "max_sat": 95, "vmin": 85, "vmax": 240, "protect": [(68, 50, 102, 100)]}}}},
    # 惡魔：第 3 階段整片紅色棋盤格蓋在身上、修不回來 → 換新外觀：用第 4 階段的騎士，黑甲染成暗紅甲（地獄領主）
    "demon": {"sat": 1.12, "contrast": 1.1, "debris": True, "min_bit": 24, "holes": True, "stages": {
        # 斧刃、三叉戟、盾牌邊緣是淺灰色：只剝 1 層、不挖灰色破洞，旁邊的灰色方塊另外清
        1: {"debris": False, "holes": False, "peel": 1, "blobs": True, "min_bit": 30, "erase": [(63, 35, 84, 59)]},
        3: {"source": 4, "erase": [(37, 67, 51, 99)], "contrast": 1.12, "recolor": {"hue": 354, "sat": 165, "max_sat": 70, "darken": 0.82, "max_val": 150},
            "debris": False, "holes": False, "peel": 1, "blobs": True, "min_bit": 30},
        4: {"debris": False, "holes": False, "peel": 1, "blobs": True, "min_bit": 30, "erase": [(37, 67, 51, 99)]},
        5: {"flip": True}}},   # 惡魔使節原圖面朝左，翻成跟其他角色一樣面朝右
    # 獸人、哥布林、聖騎士：劍、斧、鎧甲是淺灰色，不能挖灰色破洞也不能多剝 → 只剝 1 層，飄在旁邊的灰色方塊另外清
    "orc": {"sat": 1.12, "contrast": 1.08, "min_bit": 30, "peel": 1, "blobs": True},
    "goblin": {"sat": 1.12, "contrast": 1.08, "min_bit": 30, "peel": 1, "blobs": True},
    # 劍尖又細又亮，剝灰邊會被剝掉 → 第 2、4 階段不剝
    "paladin": {"sat": 1.12, "contrast": 1.08, "min_bit": 30, "peel": 1, "blobs": True, "stages": {
        2: {"peel": 0}, 4: {"peel": 0}, 5: {"erase": [(13, 63, 27, 78)]}}},
    # 天海神龍：雲是灰白色，只剝 2 層灰邊；火龍：沒有灰色部位，照一般方式剝
    "sea_dragon": {"sat": 1.15, "contrast": 1.08, "min_bit": 30, "peel": 2, "blobs": True},
    "flame_dragon": {"sat": 1.15, "contrast": 1.08, "min_bit": 30, "blobs": True},
    # 和服的紅、紫、金更華麗。第 5 階段換新外觀：改用第 4 階段的造型（衣服露出程度跟第 4 階段一樣），
    # 紫紅尾巴、黑紫和服、白髮，跟第 4 階段區分
    "fox_spirit": {"sat": 1.25, "contrast": 1.08, "stages": {
        5: {"source": 4, "dyes": [
            # 衣服 → 黑紫色（只染身體中間那一塊）
            {"lo": 300, "hi": 8, "to": 272, "set_sat": 75, "min_val": 20, "max_val": 170, "min_sat": 30,
             "protect": [(0, 0, 62, 150), (112, 0, 161, 150)], "vmap": (40, 170, 22, 105)},
            # 尾巴的輪廓、陰影 → 深紫
            {"lo": 300, "hi": 8, "to": 284, "set_sat": 160, "min_val": 10, "max_val": 170, "min_sat": 30,
             "protect": [(62, 0, 112, 150)], "vmap": (20, 170, 30, 95)},
            # 粉紅尾巴 → 紫紅，暗部更暗、尖端更亮（頭髮保留白色）
            {"lo": 312, "hi": 360, "to": 288, "set_sat": 150, "min_val": 150, "max_val": 255, "min_sat": 0,
             "protect": [(70, 0, 104, 62)], "vmap": (150, 255, 60, 215)},
            # 頭髮 → 更白：只在頭部範圍，把淡粉紅的頭髮去掉粉色、稍微提亮（臉、頸部、胸口另外排除）
            {"lo": 300, "hi": 360, "to": 280, "set_sat": 14, "min_val": 150, "max_val": 256, "min_sat": 0,
             "protect": [(0, 0, 161, 0), (0, 56, 161, 150), (0, 0, 66, 70), (108, 0, 161, 70),
                         (80, 17, 96, 38), (78, 38, 101, 52), (66, 44, 80, 56)], "vmap": (150, 255, 190, 252)},   # 臉、頸部、胸口不染
            # 尾巴上的白色亮點 → 淡紫高光
            {"lo": 0, "hi": 360, "to": 300, "set_sat": 60, "min_val": 225, "max_val": 256, "min_sat": 0,
             "protect": [(62, 0, 112, 150)], "vmap": (225, 255, 215, 245)}]
}}},
    # 魅魔：跟九尾狐的粉紅分開 → 粉紅轉成深紫紅、整體暗一點；翅膀和魔力圈裡夾著背景棋盤格
    "succubus": {"sat": 1.2, "contrast": 1.12, "holes": True, "hue": [(296, 8, -30, 0.84)]},
    # 馴獸師：原圖滿是棋盤格細線殘渣；第 5 階段背後的紫色星空混了棋盤格，整片挖掉改用程式畫光暈
    # 第 2 階段：白色帽沿當初被當成背景去掉了，依輪廓補畫回來
    "beast_tamer": {"sat": 1.15, "contrast": 1.08, "debris": True, "min_bit": 24,
                    "stages": {3: {"erase": [(138, 84, 174, 122)], "shapes": {"fill_holes": [(110, 132, 140, 163)], "polys": [
                            ([(139, 110), (157, 110), (156, 118), (151, 128), (147, 138), (141, 137), (138, 124)], (40, 44, 66)),   # 胸口：頭接到斜伸的前腳
                            ([(146, 114), (152, 114), (148, 126), (145, 133), (143, 132), (144, 124)], (66, 72, 100))]},           # 胸口受光                          # 腳掌
                         "head": {"x": 139, "y": 92, "s": 1.45}, "fire": {"box": (94, 48, 160, 97), "base": 95, "tongues": [(103, 16, 4), (112, 27, 6), (122, 35, 7), (131, 25, 6), (139, 29, 6), (147, 18, 5), (153, 11, 3)], "lean": 0.35}},
                               2: {"patch": [{"ellipse": (70, 21, 18, 6.5), "color": (226, 220, 204), "shade": (176, 166, 148),
                                              "overwrite": True, "keep": [(64, 13, 77, 27)]}]},
                               5: {"aura": {"hue": (150, 300), "boxes": [(0, 45, 51, 122), (51, 34, 57, 94), (118, 12, 200, 62), (122, 62, 192, 74), (88, 14, 118, 30)]}}}},
}


# ───────── 指令列：python tools/pixel_polish.py fox_spirit [golem …] ─────────
if __name__ == "__main__":
    import json, shutil, sys
    from pathlib import Path

    root = Path(__file__).resolve().parent.parent
    chars = root / "web" / "characters"
    orig = root / "tools" / "characters_orig"
    manifest = json.loads((chars / "manifest.json").read_text(encoding="utf-8"))
    for sp in sys.argv[1:]:
        (orig / sp).mkdir(parents=True, exist_ok=True)
        entry = next(s for s in manifest["species"] if s["id"] == sp)
        for i, st in enumerate(entry["stages"], 1):
            src_png = orig / sp / f"{i}.png"
            if not src_png.exists():                       # 第一次：先把原圖收好，之後都從原圖重做
                shutil.copy2(chars / sp / f"{i}.png", src_png)
            tune = dict(TUNE.get(sp, {}))
            tune.update(tune.pop("stages", {}).get(i, {}))   # 個別階段的設定
            if "source" in tune:                             # 換新外觀：借用別的階段的原圖（再染色）
                src_png = orig / sp / f"{tune.pop('source')}.png"
            out = polish(src_png, **tune)
            out.save(chars / sp / f"{i}.png", optimize=True)
            st["w"], st["h"] = out.width, out.height
        print(f"{sp}: 完成 {len(entry['stages'])} 張")
    (chars / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
