#!/usr/bin/env python3
"""Transform 5etools bestiary monsters into gimble's normalized customCreatures schema.
Sourced from 5e.tools data (HotB + XMM). Attack markup ({@atkr m}, {@hit N}, {@damage
NdM + B}) is parsed into structured attacks[]; non-attack actions keep cleaned prose."""
import json, re

HOTB = json.load(open('/tmp/claude-1000/-home-matt-Projects-brain/865b4706-8ae0-47bb-b871-e81bedba28e4/scratchpad/hotb.json'))['monster']
XMM = json.load(open('/tmp/claude-1000/-home-matt-Projects-brain/865b4706-8ae0-47bb-b871-e81bedba28e4/scratchpad/xmm.json'))['monster']

WANT = {
    'Lizardfolk Warden': ('HotB', HOTB),
    'Kuo-toa Marauder':  ('HotB', HOTB),
    'Nothic':            ('XMM', XMM),
}
SIZE = {'T':'Tiny','S':'Small','M':'Medium','L':'Large','H':'Huge','G':'Gargantuan'}
ABIL = ['str','dex','con','int','wis','cha']

def mod(score): return (score - 10) // 2

def strip_markup(s):
    # {@damage 1d6 + 2} -> "1d6 + 2"; {@hit 4} -> "+4"; {@dc 13} -> "DC 13";
    # {@atkr m} -> "Melee Attack Roll:"; {@actSave con} -> "Constitution Saving Throw:"
    ABIL_FULL = {'str':'Strength','dex':'Dexterity','con':'Constitution','int':'Intelligence','wis':'Wisdom','cha':'Charisma'}
    s = re.sub(r'\{@atkr m\}', 'Melee Attack Roll:', s)
    s = re.sub(r'\{@atkr r\}', 'Ranged Attack Roll:', s)
    s = re.sub(r'\{@atkr m,r\}', 'Melee or Ranged Attack Roll:', s)
    s = re.sub(r'\{@hit (\d+)\}', r'+\1', s)
    s = re.sub(r'\{@h\}', 'Hit: ', s)
    s = re.sub(r'\{@dc (\d+)\}', r'DC \1', s)
    s = re.sub(r'\{@actSave (\w+)\}', lambda m: f'{ABIL_FULL.get(m.group(1), m.group(1))} Saving Throw:', s)
    s = re.sub(r'\{@actSaveFail\}', 'Failure:', s)
    s = re.sub(r'\{@actSaveSuccess\}', 'Success:', s)
    s = re.sub(r'\{@damage ([^}]+)\}', r'\1', s)
    s = re.sub(r'\{@\w+ ([^|}]+)(\|[^}]+)?\}', r'\1', s)  # generic {@x text|src}
    s = re.sub(r'\s*\{@recharge[^}]*\}', '', s)           # drop {@recharge} / {@recharge 5}
    s = re.sub(r'\{@\w+\}', '', s)                        # any bare {@tag}
    return re.sub(r'\s{2,}', ' ', s).strip()

ATKR = re.compile(r'\{@atkr (m,r|m|r)\}')
HIT = re.compile(r'\{@hit (-?\d+)\}')
REACH = re.compile(r'reach (\d+) ft')
RANGE = re.compile(r'range (\d+)(?:/(\d+))? ft')
# first {@damage ...} clause + the damage-type word that follows it. The type sits
# after the markup and an optional ")" — e.g. "({@damage 1d6 + 2}) Piercing damage".
DMG = re.compile(r'\{@damage (\d+d\d+)(?:\s*\+\s*(\d+))?\}\)?\s*([A-Za-z]+) damage')

def parse_attack(action):
    entry = action['entries'][0]
    am = ATKR.search(entry)
    if not am:
        return None
    kind = am.group(1)
    is_melee = 'm' in kind
    is_ranged = 'r' in kind
    hit = HIT.search(entry)
    to_hit = int(hit.group(1)) if hit else 0
    reach = int(REACH.search(entry).group(1)) if (is_melee and REACH.search(entry)) else None
    rm = RANGE.search(entry)
    rng = int(rm.group(1)) if (is_ranged and rm) else None
    long_range = int(rm.group(2)) if (rm and rm.group(2) and is_ranged) else None
    dm = DMG.search(entry)
    dice = dm.group(1).upper() if dm else None
    dmg_bonus = int(dm.group(2) or 0) if dm else None
    dmg_type = (dm.group(3).capitalize()) if dm else None
    return {
        'action': action['name'],
        'attack_type': 'WEAPON',
        'to_hit': to_hit,
        'reach': reach,
        'range': rng,
        'long_range': long_range,
        'dice': dice,
        'dmg_bonus': dmg_bonus,
        'dmg_type': dmg_type,
        'desc': strip_markup(entry),
    }

def transform(m, srcbook):
    scores = {a: m[a] for a in ABIL}
    # saves: explicit save proficiency if present, else the ability modifier.
    save_over = m.get('save') or {}
    saves = {}
    for a in ABIL:
        if a in save_over:
            saves[a] = int(str(save_over[a]).replace('+',''))
        else:
            saves[a] = mod(scores[a])
    skills = {k: int(str(v).replace('+','')) for k, v in (m.get('skill') or {}).items()}
    attacks, nonattack = [], []
    for act in (m.get('action') or []):
        pa = parse_attack(act)
        if pa:
            attacks.append(pa)
        else:
            nonattack.append({'name': strip_markup(act['name']), 'type': 'ACTION', 'desc': strip_markup(' '.join(act['entries']))})
    for act in (m.get('bonus') or []):
        nonattack.append({'name': strip_markup(act['name']) + ' (Bonus Action)', 'type': 'BONUS', 'desc': strip_markup(' '.join(act['entries']))})
    ac = m['ac'][0] if isinstance(m['ac'], list) else m['ac']
    ac_val = ac.get('ac') if isinstance(ac, dict) else ac
    slug = 'custom_' + m['name'].lower().replace(' ', '-').replace(',', '')
    def join(field):
        v = m.get(field)
        if not v: return ''
        return ', '.join(str(x).lower() for x in v)
    return {
        'key': slug,
        'name': m['name'],
        'cr': {'1/2':0.5,'1/4':0.25,'1/8':0.125}.get(str(m.get('cr')), None) or float(m.get('cr', 0)) if str(m.get('cr','')).replace('.','').isdigit() or '/' in str(m.get('cr','')) else m.get('cr'),
        'ac': ac_val,
        'ac_detail': '',
        'hp': m['hp']['average'],
        'hit_dice': m['hp'].get('formula', ''),
        'passive_perception': m.get('passive'),
        'initiative_bonus': mod(scores['dex']),
        'abilities': {'strength':scores['str'],'dexterity':scores['dex'],'constitution':scores['con'],'intelligence':scores['int'],'wisdom':scores['wis'],'charisma':scores['cha']},
        'saves': saves,
        'skills': skills,
        'size': {'name': SIZE.get(m['size'][0] if isinstance(m['size'],list) else m['size'], 'Medium'), 'key': (SIZE.get(m['size'][0] if isinstance(m['size'],list) else m['size'],'Medium')).lower()},
        'type': {'name': (m['type'] if isinstance(m['type'],str) else m['type'].get('type','')).capitalize(), 'key': (m['type'] if isinstance(m['type'],str) else m['type'].get('type','')).lower()},
        'attacks': attacks,
        'nonattack_actions': nonattack,
        'damage_resistances': join('resist'),
        'damage_immunities': join('immune'),
        'damage_vulnerabilities': join('vulnerable'),
        'condition_immunities': join('conditionImmune'),
        'source_edition': f'5etools:{srcbook}',
    }

out = []
for name, (book, pool) in WANT.items():
    m = next(x for x in pool if x['name'] == name)
    out.append(transform(m, book))

doc = {
    'source': 'hand-rolled custom / adventure-specific creatures',
    'note': 'NOT from an SRD. Adventure-specific / non-SRD creatures (Monster Manual / published books) that are not in any CC-licensed source, so they cannot be bundled from Open5e and live here instead. Same normalized schema as srd2024_creatures.json. Stats transcribed from 5e.tools bestiary data (see source_edition). `saves` are per-ability MODIFIERS. A custom entry overrides an SRD creature of the same name.',
    'license': 'custom (not redistributed)',
    'count': len(out),
    'creatures': out,
}
with open('src/data/customCreatures.json', 'w') as f:
    json.dump(doc, f, indent=1)
print('wrote', len(out), 'creatures')
for c in out:
    print(f"  {c['name']:22} AC{c['ac']} HP{c['hp']} CR{c['cr']} :: {', '.join(a['action'] for a in c['attacks'])}")
    for na in c['nonattack_actions']:
        print(f"      [action] {na['name']}: {na['desc'][:70]}")
