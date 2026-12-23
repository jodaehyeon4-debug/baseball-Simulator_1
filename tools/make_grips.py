#!/usr/bin/env python3
"""Blender에서 푼 그립 표(out/grips.json, blender/solve_grips.py가 만듦)를 src/app/grips.js로 옮겨 적는다.
사용: python3 tools/make_grips.py <grips.json 경로>"""
import json, sys, os

src = sys.argv[1] if len(sys.argv) > 1 else 'out/grips.json'
g = json.load(open(src, encoding='utf-8'))
# 킥 체인지업은 투심 그립에서 가운뎃손가락만 너클볼처럼 세운 것이라 두 그립을 합쳐서 만든다(두 그립의 공 자리가 2mm 안에서 같아 손끝이 공에 그대로 닿음)
g = {n: v for k, x in g.items() if k != 'kick' for n, v in ([(k, x), ('kick', {**g['two'], 'q': {**g['two']['q'], **{f'middle{i}': g['knuckle']['q'][f'middle{i}'] for i in (1, 2, 3)}}})] if k == 'change' else [(k, x)])}
NOTE = {
    'four': '포심: 검지·중지 끝마디가 말굽 실밥을 가로질러 걸리고 엄지는 공 아래',
    'two': '투심: 검지·중지를 붙여 좁은 실밥 두 줄 위에 나란히',
    'cutter': '커터: 포심에서 손가락을 공 바깥쪽으로 조금 옮기고 실밥을 비틂',
    'slider': '슬라이더: 공 바깥 1/3을 잡고 중지가 실밥을 따라 걸림',
    'curve': '커브: 깊게 쥐고 중지를 실밥에 댐, 엄지는 반대편',
    'change': '서클 체인지업: 검지와 엄지로 동그라미(OK), 세 손가락이 공 위를 덮음',
    'kick': '킥 체인지업: 투심처럼 잡고 중지만 구부려 손톱 끝을 실밥에 세움',
    'split': '스플리터: 검지·중지를 V자로 벌려 공을 끼움',
    'sweeper': '스위퍼: 슬라이더보다 공 바깥쪽으로 더 치우쳐 잡고 엄지로 아래를 받침',
    'slurve': '슬러브: 커브보다 얕게, 중지를 실밥에 걸고 옆으로 치우침',
    'kcurve': '너클 커브: 검지를 접어 손톱 쪽을 공에 세움, 중지는 실밥',
    'fork': '포크볼: 스플리터보다 더 깊고 넓게 끼움',
    'palm': '팜볼: 손바닥 깊숙이 다섯 손가락으로 감쌈',
    'knuckle': '너클볼: 검지·중지 손톱을 공에 세워 박음',
    'screw': '스크루볼: 커브처럼 잡되 공을 반대쪽으로 치우침',
    'release': '공을 놓은 직후(손가락이 펴짐)', 'relaxed': '힘을 뺀 손', 'fist': '주먹', 'bat': '배트를 쥔 손',
    'glove': '글러브 속 손', 'point': '검지로 가리킴', 'open': '쫙 편 손',
}
out = ['// 손 모양(그립) 표 — 자동 생성: blender/solve_grips.py → tools/make_grips.py. 손으로 고치지 말고 Blender에서 다시 풀 것.',
       '// q = 오른손 손가락 뼈(f_<손가락><마디>.R)의 회전 사원수 [x, y, z, w] (왼손은 거울상: [x, -y, -z, w])',
       '// ball = 손뼈(hand.R) 기준 공 중심 위치(m), ballQ = 손뼈 기준 공 방향(실밥이 손가락 자리에 오도록 계산됨)',
       'export const GRIPS = {']
for k, v in g.items():
    out.append(f'  // {NOTE.get(k, k)}')
    q = ', '.join(f'{n}: [{", ".join(repr(x) for x in val)}]' for n, val in v['q'].items())
    extra = ''
    if 'ball' in v:
        extra = f", ball: [{', '.join(repr(x) for x in v['ball'])}], ballQ: [{', '.join(repr(x) for x in v['ballQ'])}]"
    out.append(f'  {k}: {{ q: {{ {q} }}{extra} }},')
out.append('};')
out.append("export const FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb'];")
out.append('')
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'app', 'grips.js')
open(dst, 'w', encoding='utf-8').write('\n'.join(out))
print('wrote', os.path.normpath(dst), len(g), 'grips')
