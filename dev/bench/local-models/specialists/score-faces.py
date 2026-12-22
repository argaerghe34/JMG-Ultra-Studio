# python3 -I score-faces.py faces-truth.json vision.json [vision-degraded.json] > results/vision.json   (scores Apple Vision against what I saw)
import json, sys, statistics as st
truth = json.load(open(sys.argv[1]))['photos']; got = json.load(open(sys.argv[2])); out = {'faces': {}, 'photos': {}}
def match(t, boxes):
    # every true face takes the box that contains it (a fifth of slack each side), nearest first
    pairs = []
    for i, f in enumerate(t['faces']):
        for j, b in enumerate(boxes):
            x, y, w, h = b
            if x - w * .2 <= f['x'] <= x + w * 1.2 and y - h * .2 <= f['y'] <= y + h * 1.2: pairs.append((abs(f['x'] - x - w / 2) + abs(f['y'] - y - h / 2), i, j))
    I, J = {}, {}
    for d, i, j in sorted(pairs):
        if i not in I and j not in J: I[i] = j; J[j] = i
    return I, J
for req in ('faces', 'landmarks', 'quality'):
    clear = found = hard = hardfound = false = right = 0; missed = []; bad = []; rows = {}
    for f, t in truth.items():
        boxes = [o['box'] for o in got[f][req]]; I, J = match(t, boxes)
        c = [i for i, x in enumerate(t['faces']) if x['kind'] == 'clear']; h = [i for i, x in enumerate(t['faces']) if x['kind'] == 'hard']
        clear += len(c); hard += len(h); found += sum(i in I for i in c); hardfound += sum(i in I for i in h); fp = [b for j, b in enumerate(boxes) if j not in J]; false += len(fp)
        missed += [(f, t['faces'][i]['x'], t['faces'][i]['y']) for i in c if i not in I]; bad += [(f, b) for b in fp]
        ok = len(c) <= len(boxes) <= len(c) + len(h); right += ok
        if boxes or c: rows[f] = {'clear': len(c), 'hard': len(h), 'found': len(boxes)}
    out['faces'][req] = {'clear': clear, 'found': found, 'hard': hard, 'hardFound': hardfound, 'false': false, 'photosWithRightCount': right, 'of': len(truth), 'missed': missed, 'falseBoxes': bad, 'photos': rows,
      'smallestFoundPx': min([o['box'][3] * truth[f]['h'] for f in truth for o in got[f][req]] or [0])}
out['ms'] = {r: {'medianAfterFirstPass': st.median(m for f in got for m in got[f]['ms'][r][1:]), 'firstPhotoFirstPass': next(iter(got.values()))['ms'][r][0], 'worstAfterFirstPass': max(m for f in got for m in got[f]['ms'][r][1:])} for r in next(iter(got.values()))['ms']}
s = {f: got[f]['aesthetics']['score'] for f in got}; keep = [s[f] for f in truth if truth[f]['keep']]; drop = [s[f] for f in truth if truth[f]['drop']]
out['aesthetics'] = {'keepAboveDrop': sum((k > d) + .5 * (k == d) for k in keep for d in drop) / len(keep) / len(drop), 'pairs': len(keep) * len(drop), 'order': [[f, round(v, 3), 'keep' if truth[f]['keep'] else 'drop' if truth[f]['drop'] else '', 'utility' if got[f]['aesthetics']['utility'] else ''] for f, v in sorted(s.items(), key=lambda x: -x[1])]}
out['text'] = {f: got[f]['text'] for f in got if got[f]['text']}
if len(sys.argv) > 3:
    d = json.load(open(sys.argv[3])); D = {}
    for k in ('blur', 'dark', 'noise'):
        a = [(d[f]['aesthetics']['score'], d[f.replace('-a.', '-' + k + '.')]['aesthetics']['score']) for f in d if '-a.' in f]
        q = []
        for f in d:
            if '-a.' not in f: continue
            for o in d[f]['quality']:
                m = [p for p in d[f.replace('-a.', '-' + k + '.')]['quality'] if abs(p['box'][0] - o['box'][0]) < o['box'][2] / 2 and abs(p['box'][1] - o['box'][1]) < o['box'][3] / 2]
                if m: q.append((o['q'], m[0]['q']))
        n = lambda suf: sum(len(d[f]['faces']) for f in d if suf in f)
        D[k] = {'photosScoredLower': sum(x > y for x, y in a), 'of': len(a), 'meanScoreBefore': round(st.mean(x for x, _ in a), 3), 'meanScoreAfter': round(st.mean(y for _, y in a), 3),
                'faceQualityLower': sum(x > y for x, y in q), 'facesCompared': len(q), 'meanFaceQualityBefore': round(st.mean([x for x, _ in q] or [0]), 3), 'meanFaceQualityAfter': round(st.mean([y for _, y in q] or [0]), 3), 'facesFoundBefore': n('-a.'), 'facesFoundAfter': n('-' + k + '.')}
    out['degraded'] = D
json.dump(out, sys.stdout, indent=1)
