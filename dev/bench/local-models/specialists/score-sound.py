# python3 -I score-sound.py <folder with esc.json concert.json music.json [events-*.json, cremad.json, talk.json]> samples.json [window seconds] > results/sound.json
import json, os, re, struct, sys
WIN = float(sys.argv[3]) if len(sys.argv) > 3 else 3.0   # seconds a window looks at
D, samples = sys.argv[1], json.load(open(sys.argv[2])); J = lambda f: json.load(open(os.path.join(D, f)))
def when(t):   # a CMTimeRange as macOS prints raw bytes: start value, its timescale
    h = re.search(r'0x([0-9a-f]{8}) ([0-9a-f]{8}) ([0-9a-f]{8})', t); b = bytes.fromhex(''.join(h.groups())); return struct.unpack('<q', b[:8])[0] / struct.unpack('<i', b[8:12])[0]
G = {'dog': 'dog dog_bark dog_howl dog_bow_wow dog_growl dog_whimper', 'rain': 'rain raindrop thunderstorm water', 'wind': 'wind wind_noise_microphone wind_rustling_leaves', 'crying baby': 'baby_crying crying_sobbing',
     'clapping': 'clapping applause', 'breathing': 'breathing sigh gasp snoring', 'coughing': 'cough', 'footsteps': 'person_walking person_running person_shuffling', 'laughing': 'laughter baby_laughter giggling snicker belly_laugh chuckle_chortle',
     'door knock': 'knock door tap', 'siren': 'siren police_siren ambulance_siren fire_engine_siren emergency_vehicle civil_defense_siren', 'engine': 'engine engine_idling engine_starting engine_knocking engine_accelerating_revving truck motorcycle bus lawn_mower'}
G = {k: set(v.split()) for k, v in G.items()}; hi = lambda row, g: max([row.get(n, 0) for n in g] or [0]); out = {}
esc, lab = J('esc.json'), {f['file']: f['label'] for f in samples['files']}; per = {}
for f, r in esc.items():
    top = {k: max([hi(w[1], g) for w in r['rows']] or [0]) for k, g in G.items()}; best = max(((n, c) for w in r['rows'] for n, c in w[1].items()), key=lambda x: x[1], default=('', 0)); want = lab[f]
    p = per.setdefault(want, {'clips': 0, 'loudestLabelRight': 0, 'found50': 0, 'found30': 0, 'falseOnOthers50': 0, 'heardAs': []}); p['clips'] += 1; p['loudestLabelRight'] += best[0] in G[want]; p['found50'] += top[want] >= .5; p['found30'] += top[want] >= .3; p['heardAs'].append([best[0], best[1], round(top[want], 2)])
for f, r in esc.items():
    for k, g in G.items():
        if k != lab[f] and max([hi(w[1], g) for w in r['rows']] or [0]) >= .5: per[k]['falseOnOthers50'] += 1; per[k].setdefault('falseFiles', []).append(lab[f])
out['esc50'] = per; out['esc50ms'] = sum(r['ms'] for r in esc.values()); out['esc50firstMs'] = next(iter(esc.values()))['ms']
def spans(rows, g, thr, W=WIN):    # each window speaks for its middle hop
    on = [(when(t), hi(r, g) >= thr) for t, r in rows]; hop = on[1][0] - on[0][0]; res = []
    for t, y in on:
        a, b = t + W / 2 - hop / 2, t + W / 2 + hop / 2
        if t == on[0][0]: a = 0
        if t == on[-1][0]: b = t + W
        if y: res.append([a, b]) if not res or a - res[-1][1] > .01 else res[-1].__setitem__(1, b)
    return [[round(a, 2), round(b, 2)] for a, b in res]
APP = {'applause', 'clapping', 'cheering', 'crowd'}; true = [(0, 15), (75, 83), (170, 176), (271, 291)]
for name, f in (('concert0.9', 'concert.json'), ('concert0.5', 'music.json')):
    if not os.path.exists(os.path.join(D, f)): continue
    r = J(f)['concert_set.wav']; c = {}
    for k, g in (('applause', APP), ('music', {'music', 'singing', 'synthesizer', 'electronic_organ', 'drum_kit', 'drum'}), ('laughing', G['laughing']), ('crying baby', G['crying baby']), ('speech', {'speech'})):
        c[k] = {t: spans(r['rows'], g, t) for t in (.3, .5)}
    inn = lambda t: any(a <= t < b for a, b in true); sec = [i / 10 for i in range(2910)]
    for thr in (.3, .5):
        got = lambda t: any(a <= t < b for a, b in c['applause'][thr]); tp = sum(inn(t) and got(t) for t in sec); c['applauseSeconds%s' % thr] = {'found%': round(100 * tp / sum(map(inn, sec)), 1), 'false s': round(sum(got(t) and not inn(t) for t in sec) / 10, 1)}
    out[name] = {'ms': r['ms'], 'windows': len(r['rows']), **c, 'topByPart': {n: max((x for t, w in r['rows'] if a <= when(t) and when(t) + 3 <= b for x in w.items()), key=lambda x: x[1], default=None) for n, a, b in [('applause1', 0, 15), ('song1', 15, 75), ('applause2', 75, 83), ('talk', 83, 95), ('song2', 95, 170), ('applause3', 170, 176), ('song3', 176, 226), ('song4', 226, 271), ('closing', 271, 291)]}}
for f in ('music_120bpm.wav', 'music_92bpm.wav') if os.path.exists(os.path.join(D, 'music.json')) else ():
    r = J('music.json')[f]; out[f] = {'ms': r['ms'], 'windows': len(r['rows']), 'musicWindows50': sum(w.get('music', 0) >= .5 for _, w in r['rows'])}
for name in ('events', 'show'):
    if not os.path.exists(os.path.join(D, name + '.json')): continue
    T = J(name + '.json')
    for o in ('0.5', '0.9'):
        if not os.path.exists(os.path.join(D, '%s-%s.json' % (name, o))): continue
        r = next(iter(J('%s-%s.json' % (name, o)).values())); e = {'ms': r['ms'], 'windows': len(r['rows'])}
        for k in ('laughing', 'clapping', 'crying baby'):
            for thr in (.3, .5):
                s = spans(r['rows'], G[k], thr); mine = [t for t in T if t['label'] == k]; hit = [[x for x in s if x[0] < t['end'] and x[1] > t['start']] for t in mine]
                off = sorted(abs(h[0][0] - t['start']) for h, t in zip(hit, mine) if h); end = sorted(abs(h[-1][1] - t['end']) for h, t in zip(hit, mine) if h)
                e['%s %s' % (k, thr)] = {'found': sum(map(bool, hit)), 'of': len(mine), 'falseSpans': sum(not any(x[0] < t['end'] and x[1] > t['start'] for t in mine) for x in s), 'startOff': off and round(off[len(off) // 2], 2), 'endOff': end and round(end[len(end) // 2], 2)}
        out[name + o] = e
for f in ('cremad', 'talk'):
    if os.path.exists(os.path.join(D, f + '.json')):
        d = J(f + '.json'); c = {'files': len(d), 'filesWithNoResult': sum(not r['rows'] for r in d.values()), 'windows': sum(len(r['rows']) for r in d.values()), 'ms': sum(r['ms'] for r in d.values())}
        for k, g in {**G, 'speech': {'speech'}, 'music': {'music'}}.items(): c[k + ' >=0.5'] = sum(hi(w, g) >= .5 for r in d.values() for _, w in r['rows'])
        out[f] = c
json.dump(out, sys.stdout, indent=1)
