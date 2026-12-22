# python3 -I score-tiles.py faces-truth.json vision.json tiles.json   (whole photo against whole photo plus its four crops from tiles.sh)
import json, sys
t = json.load(open(sys.argv[1]))['photos']; whole = json.load(open(sys.argv[2])); d = json.load(open(sys.argv[3])); tot = {'clear': 0, 'whole': 0, 'withTiles': 0, 'hard': 0, 'hardWithTiles': 0, 'falseWithTiles': 0, 'rightCountOnPhotosWithFaces': 0, 'photosWithFaces': 0}; left = []; bad = []
for f, T in t.items():
    boxes = [o['box'] for o in whole[f]['faces']]; n = f[:-4]
    for x in ('0', '0.4'):
        for y in ('0', '0.4'):
            for o in d['%s-%s-%s.jpg' % (n, x, y)]['faces']:
                b = o['box']; boxes.append([float(x) + b[0] * .6, float(y) + b[1] * .6, b[2] * .6, b[3] * .6])
    keep = []   # one box per face: drop any whose middle is inside a bigger one already kept
    for b in sorted(boxes, key=lambda b: -b[2] * b[3]):
        cx, cy = b[0] + b[2] / 2, b[1] + b[3] / 2
        if not any(k[0] <= cx <= k[0] + k[2] and k[1] <= cy <= k[1] + k[3] for k in keep): keep.append(b)
    hit = set()
    for X, Y, w, h in keep:
        m = [i for i, p in enumerate(T['faces']) if i not in hit and X - .2 * w <= p['x'] <= X + 1.2 * w and Y - .2 * h <= p['y'] <= Y + 1.2 * h]
        if m: hit.add(min(m, key=lambda i: abs(T['faces'][i]['x'] - X - w / 2) + abs(T['faces'][i]['y'] - Y - h / 2)))
        else: bad.append([f, [round(v, 3) for v in (X, Y, w, h)]])
    c = {i for i, p in enumerate(T['faces']) if p['kind'] == 'clear'}; h = {i for i in range(len(T['faces']))} - c
    tot['clear'] += len(c); tot['withTiles'] += len(c & hit); tot['hard'] += len(h); tot['hardWithTiles'] += len(h & hit); tot['whole'] += len(whole[f]['faces'])
    if c: tot['photosWithFaces'] += 1; tot['rightCountOnPhotosWithFaces'] += len(c) <= len(keep) <= len(c) + len(h)
    left += [[f, T['faces'][i]['x'], T['faces'][i]['y']] for i in c - hit]
tot['falseWithTiles'] = len(bad); print(json.dumps({**tot, 'missed': left, 'false': bad}, indent=1))
