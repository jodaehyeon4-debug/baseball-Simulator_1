"""선수 얼굴·체형 설정(목표 이름과 세기). 실제 인물을 본뜨지 않은 가상의 얼굴들."""
import mh


def both(name, w):
    """좌우 목표를 함께"""
    return [(name.replace('*', 'l'), w), (name.replace('*', 'r'), w)]


# 기본 몸: 단단한 야구 선수 체형(근육 0.88, 살집 0.62)
BASE = dict(muscle=0.88, weight=0.62, height=0.62, proportions=0.8)
RACE = (('asian', 0.86), ('caucasian', 0.14))

COMMON = [
    ('neck/neck-scale-horiz-incr', 0.35), ('neck/neck-scale-depth-incr', 0.3),
    ('torso/torso-muscle-dorsi-incr', 0.25), ('torso/measure-shoulder-dist-incr', 0.25),
    ('nose/nose-scale-horiz-incr', 0.05), ('head/head-scale-horiz-incr', 0.12),
]

FACES = {
    # 0: 각진 턱, 짙은 눈썹뼈
    0: [('head/head-square', 0.35), ('chin/chin-bones-incr', 0.35), ('chin/chin-width-incr', 0.2), ('forehead/forehead-trans-forward', 0.1),
        ('eyebrows/eyebrows-trans-down', 0.25), ('nose/nose-hump-incr', 0.2), ('nose/nose-scale-depth-incr', 0.35), ('mouth/mouth-scale-horiz-incr', 0.25),
        *both('eyes/*-eye-height2-incr', 0.25), *both('eyes/*-eye-scale-incr', 0.15), *both('cheek/*-cheek-bones-incr', 0.3)],
    # 1: 갸름하고 젊은 얼굴
    1: [('head/head-oval', 0.5), ('head/head-scale-horiz-decr', 0.25), ('chin/chin-height-incr', 0.25), ('chin/chin-triangle', 0.25), ('nose/nose-scale-vert-incr', 0.25),
        ('nose/nose-scale-depth-incr', 0.3), ('nose/nose-width2-decr', 0.25), ('mouth/mouth-lowerlip-volume-incr', 0.2),
        *both('eyes/*-eye-height2-incr', 0.4), *both('eyes/*-eye-scale-incr', 0.25), *both('cheek/*-cheek-volume-decr', 0.25)],
    # 2: 둥글고 두툼한 얼굴(장타자·포수)
    2: [('head/head-round', 0.45), ('head/head-fat-incr', 0.35), ('head/head-scale-horiz-incr', 0.2), ('chin/chin-width-incr', 0.4), ('nose/nose-scale-horiz-incr', 0.35),
        ('nose/nose-volume-incr', 0.3), ('mouth/mouth-scale-horiz-incr', 0.35), ('neck/neck-scale-horiz-incr', 0.4),
        *both('eyes/*-eye-height2-decr', 0.1), *both('cheek/*-cheek-volume-incr', 0.35)],
    # 3: 나이 든 얼굴(심판·코치)
    3: [('head/head-rectangular', 0.4), ('head/head-age-incr', 0.5), ('chin/chin-prominent-incr', 0.3), ('nose/nose-scale-depth-incr', 0.4), ('nose/nose-point-down', 0.3),
        ('mouth/mouth-laugh-lines-in', 0.5), ('mouth/mouth-upperlip-height-decr', 0.3), *both('eyes/*-eye-bag-incr', 0.5), *both('eyes/*-eye-eyefold-down', 0.4),
        *both('cheek/*-cheek-volume-decr', 0.35), *both('cheek/*-cheek-bones-incr', 0.35)],
}
AGE = {0: 0.10, 1: 0.0, 2: 0.08, 3: 0.55}


def targets(face=0, **over):
    b = {**BASE, **over}
    t = mh.macro(race=RACE, age=b.pop('age', AGE[face] if face != 3 else 0.3), **b)
    return t + COMMON + FACES[face]
