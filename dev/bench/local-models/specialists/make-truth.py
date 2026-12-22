# The faces I saw in the 40 COCO photos, written down BEFORE Apple Vision ran. Points are face centres on a copy
# scaled to 780 px on its long side; kept here as fractions of the photo. c = a face you can plainly see (front to
# full profile), h = tiny, blurred, mostly hidden or turned away (reported apart, never counted as a miss or a false face).
import json, subprocess, sys, os
P = {
 '139': 'h530,200 h479,222', '785': 'c452,88', '872': 'c270,232 c432,175',
 '885': 'c452,264 c462,130 c768,50 h290,3 h407,3 h540,3 h30,3 h655,5 h745,5',
 '1000': 'c97,255 c197,210 c292,178 c305,240 c382,155 c460,182 c467,218 c518,182 c557,170 c533,238 c587,300 c695,292',
 '1268': 'h690,185 h8,270 h57,270', '1296': 'c280,260 h450,140', '1353': 'c290,262 c395,285 c305,350 h187,385 h385,390',
 '1490': 'h583,155', '1503': 'h760,50', '1584': 'h268,410 h400,445 h395,215 h110,487 h155,495', '2006': 'c413,245 h40,320 h20,75',
 '2153': 'h490,268', '2261': 'c385,265',
 '2299': ' '.join('c%d,%d' % (x * 780 / 1600, y * 780 / 1600) for x, y in [
   (268,175),(447,165),(610,150),(753,140),(918,145),(1062,155),(1182,150),(1320,170),
   (100,360),(218,320),(390,320),(540,325),(668,320),(815,275),(962,315),(1090,325),(1240,330),(1375,310),(1497,350),
   (78,465),(185,470),(303,500),(415,460),(530,465),(655,435),(762,460),(865,460),(990,445),(1097,470),(1198,480),(1325,470),(1443,480),
   (347,680),(565,690),(760,680),(945,690),(1130,680),(1332,695)]),
 '2473': 'h378,125 h55,410 h157,422 h563,352', '2532': 'h294,383',
 '2685': 'c80,298 c360,150 c420,130 c513,50 h235,215 h250,165', '3156': 'c320,140', '3255': 'h295,395 h325,390 h345,393 h367,388',
}
# My picture-quality ordering, also written before the scores: + = I would keep it, - = I would drop it (dull, blurred, grainy, badly lit).
GOOD = '785 872 885 1296 1425 1761 2149 2157 2261 2473 2532 3156 3255'.split()
POOR = '724 802 1353 1503 1532 1675 2587 2592'.split()
d = sys.argv[1]; out = {}
for f in sorted(os.listdir(d)):
    k = str(int(f[:-4])); w, h = map(int, subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', os.path.join(d, f)]).decode().strip().split(','))
    m = max(w, h) / 780; faces = [{'kind': 'clear' if p[0] == 'c' else 'hard', 'x': round(float(p[1:].split(',')[0]) * m / w, 4), 'y': round(float(p[1:].split(',')[1]) * m / h, 4)} for p in P.get(k, '').split()]
    out[f] = {'w': w, 'h': h, 'faces': faces, 'keep': k in GOOD, 'drop': k in POOR}
json.dump({'about': 'Faces and quality seen by eye before the test; see make-truth.py', 'photos': out}, open(sys.argv[2], 'w'), indent=0)
print(sum(len([x for x in v['faces'] if x['kind'] == 'clear']) for v in out.values()), 'clear;', sum(len([x for x in v['faces'] if x['kind'] == 'hard']) for v in out.values()), 'hard;', sum(1 for v in out.values() if not v['faces']), 'photos with none')
