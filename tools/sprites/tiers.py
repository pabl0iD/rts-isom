"""0.57: warianty jednostek od Księstwa („typ#2”, „typ#2@frakcja”) generowane z wpisów manifestu.
Chłopi: farbowane stroje. Wojsko: mocniejsze hełmy z czubem drużyny, duża tarcza zamiast okrągłej."""
import json, copy, sys
MP = 'assets/models/manifest.kaykit.json'
TYPES = ['peasant', 'swordsman', 'spearman', 'archer', 'crossbowman', 'horseman']
FACS = ['azja', 'arabia', 'natura', 'krasnoludy', 'wikingowie']
HAT_UP = {None: 'kapalin', 'kaptur': 'kaptur', 'kasa': 'kabuto', 'lisc': 'wilk', 'turban': 'turban', 'kapalin': 'kapalin', 'rogaty': 'rogaty', 'kabuto': 'kabuto', 'szyszak': 'szyszak', 'wilk': 'wilk'}
MAIL = '#7f8790'
TUNIC = {'Barbarian.glb': ('Barbarian_Body', '#8a5a2a'), 'Rogue.glb': ('Rogue_Body', '#8a5a2a'), 'Rogue_Hooded.glb': ('Rogue_Body', '#8a5a2a')}
GAMBESON = '#b8a98a'

def upgrade(src, typ):
    u = copy.deepcopy(src)
    hide = u.setdefault('hide', [])
    team = u.setdefault('teamMeshes', [])
    if typ == 'peasant':
        part, col = TUNIC.get(u['file'], (None, None))
        if part: u.setdefault('tint', {})[part] = col
        # słomkowy kapelusz (kasa) dla chłopów bez nakrycia głowy: inna sylwetka, nie tylko kolor
        if not u.get('hat'): u['hat'] = {'kind': 'kasa'}
        return u
    hat = u.get('hat')
    knight_helm = u['file'] == 'Knight.glb' and 'Knight_Helmet' not in hide
    if not knight_helm and u['file'] != 'Rogue_Hooded.glb':
        kind = HAT_UP.get(hat['kind'] if hat else None, hat['kind'] if hat else 'kapalin')
        nh = {'kind': kind, 'team': kind not in ('turban', 'lisc', 'kaptur')}
        if hat and hat.get('color') and kind == hat['kind']: nh['color'] = hat['color']
        u['hat'] = nh
    # liberia: od Księstwa tunika (albo zbroja) w barwach drużyny: stała armia, widać ją z daleka
    # (po rundzie 10) pełna liberia tylko dla miecznika i jazdy; włócznik i łucznik w jasnej przeszywanicy (barwa: hełm i płaszcz)
    body = {'Knight.glb': 'Knight_Body', 'Barbarian.glb': 'Barbarian_Body', 'Rogue.glb': 'Rogue_Body', 'Rogue_Hooded.glb': 'Rogue_Body'}.get(u['file'])
    if body and typ in ('swordsman', 'horseman'):
        if u.get('tint'): u['tint'].pop(body, None)
        if body not in team: team.append(body)
    elif body:
        u.setdefault('tint', {})[body] = GAMBESON
    if u['file'] == 'Knight.glb' and 'Round_Shield' not in hide:
        hide.append('Round_Shield')
        if 'Rectangle_Shield' in hide: hide.remove('Rectangle_Shield')
        team.append('Rectangle_Shield')
    if u['file'] == 'Barbarian.glb' and typ in ('spearman', 'horseman', 'swordsman') and 'Barbarian_Round_Shield' in hide:
        hide.remove('Barbarian_Round_Shield'); team.append('Barbarian_Round_Shield')
    if 'TeamHat' not in team: team.append('TeamHat')
    return u

m = json.load(open(MP)); U = m['units']
for k in [k for k in U if '#' in k]: del U[k]
n = 0
for t in TYPES:
    for f in [None] + FACS:
        src = t if f is None else f'{t}@{f}'
        if src not in U: continue
        key = f'{t}#2' if f is None else f'{t}#2@{f}'
        U[key] = upgrade(U[src], t); n += 1
json.dump(m, open(MP, 'w'), indent=2, ensure_ascii=False); open(MP, 'a').write('\n')
import shutil; shutil.copy(MP, 'assets/models/kaykit/manifest.json')
print('wariantów od Księstwa:', n)
