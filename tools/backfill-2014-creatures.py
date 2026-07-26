#!/usr/bin/env python3
"""One-off ingest: pull 2014-SRD staples absent from the 2024 bundle, transform them
to the bundle's normalized schema, and append. Attacks are parsed from 2014 prose
(`Melee Weapon Attack: +N to hit ... Hit: X (dice) type damage`) into the bundle's
structured attacks[] shape, so the runtime creatures.ts parser needs no change."""
import json, re, sys, urllib.request

BUNDLE = 'src/data/srd2024_creatures.json'
CACHE2014 = 'tools/.cache/srd2014_full.json'

# Genuinely-missing staples (renamed-in-2024 dupes and cross-spellings excluded).
BACKFILL = [
    'Acolyte', 'Androsphinx', 'Azer', 'Centaur', 'Cult Fanatic',
    'Deep Gnome (Svirfneblin)', 'Donkey', 'Drow', 'Duergar', 'Flying Sword',
    'Giant Sea Horse', 'Gynosphinx', 'Half-Red Dragon Veteran', 'Lizardfolk',
    'Merfolk', 'Orc', 'Quipper', 'Rug of Smothering', 'Succubus/Incubus',
    'Swarm of Beetles', 'Swarm of Centipedes', 'Swarm of Poisonous Snakes',
    'Swarm of Quippers', 'Swarm of Spiders', 'Swarm of Wasps', 'Thug',
    'Tribal Warrior', 'Veteran',
]

def fetch_2014_full():
    url = 'https://api.open5e.com/v2/creatures/?document__key=srd-2014&limit=400'
    req = urllib.request.Request(url, headers={'User-Agent': 'gimble-ingest'})
    with urllib.request.urlopen(req) as r:
        return json.load(r)['results']

# --- attack prose parser (2014 format) ---
PRE = re.compile(r'^(Melee or Ranged|Melee|Ranged) Weapon Attack:\s*\+?(-?\d+)\s*to hit', re.I)
REACH = re.compile(r'reach\s+(\d+)\s*ft', re.I)
RANGE = re.compile(r'range\s+(\d+)(?:/\d+)?\s*ft', re.I)
DICE = re.compile(r'Hit:.*?\((\d+d\d+)(?:\s*\+\s*(\d+))?\)\s*([A-Za-z]+)\s+damage', re.I)
FLAT = re.compile(r'Hit:\s*(\d+)\s+([A-Za-z]+)\s+damage', re.I)

def title(s): return s[:1].upper() + s[1:] if s else s

def parse_attack(action):
    desc = (action.get('desc') or '').strip()
    m = PRE.match(desc)
    if not m:
        return None
    kind = m.group(1).lower()
    to_hit = int(m.group(2))
    is_melee = 'melee' in kind
    is_ranged = 'ranged' in kind
    reach = int(REACH.search(desc).group(1)) if (is_melee and REACH.search(desc)) else None
    rng = int(RANGE.search(desc).group(1)) if (is_ranged and RANGE.search(desc)) else None
    dm = DICE.search(desc)
    fm = None if dm else FLAT.search(desc)
    dice = dm.group(1).upper() if dm else None
    dmg_bonus = int(dm.group(2) or 0) if dm else (int(fm.group(1)) if fm else None)
    dmg_type = title(dm.group(3).lower()) if dm else (title(fm.group(2).lower()) if fm else None)
    # Re-phrase the desc into the 2024 style the runtime parser also accepts, so any
    # future reliance on desc is consistent. Keep it faithful.
    return {
        'action': action['name'],
        'attack_type': 'WEAPON',
        'to_hit': to_hit,
        'reach': reach,
        'range': rng,
        'long_range': None,
        'dice': dice,
        'dmg_bonus': dmg_bonus,
        'dmg_type': dmg_type,
        'desc': desc,
    }

def transform(c):
    ri = c.get('resistances_and_immunities', {}) or {}
    actions = c.get('actions') or []
    attacks, nonattack = [], []
    for a in actions:
        parsed = parse_attack(a)
        if parsed:
            attacks.append(parsed)
        else:
            nonattack.append({'name': a['name'], 'type': 'ACTION', 'desc': (a.get('desc') or '').strip()})
    ab = c.get('ability_scores') or {}
    return {
        'key': c['key'],
        'name': c['name'],
        'cr': c.get('challenge_rating'),
        'ac': c.get('armor_class'),
        'ac_detail': c.get('armor_detail') or '',
        'hp': c.get('hit_points'),
        'hit_dice': c.get('hit_dice'),
        'passive_perception': c.get('passive_perception'),
        'initiative_bonus': c.get('initiative_bonus') or 0,
        'abilities': ab,
        'saves': c.get('saving_throws_all') or {},   # per-ability modifiers (incl. prof)
        'skills': c.get('skill_bonuses') or {},
        'size': c.get('size'),
        'type': c.get('type'),
        'attacks': attacks,
        'nonattack_actions': nonattack,
        'damage_resistances': ri.get('damage_resistances_display') or '',
        'damage_immunities': ri.get('damage_immunities_display') or '',
        'damage_vulnerabilities': ri.get('damage_vulnerabilities_display') or '',
        'condition_immunities': ri.get('condition_immunities_display') or '',
        'source_edition': '2014',  # provenance tag; 2024 records omit it
    }

def main():
    try:
        results = json.load(open(CACHE2014))
    except FileNotFoundError:
        results = fetch_2014_full()
        json.dump(results, open(CACHE2014, 'w'))
    by_name = {c['name']: c for c in results}
    missing = [n for n in BACKFILL if n not in by_name]
    if missing:
        print('WARN: not found in 2014 API:', missing, file=sys.stderr)
    new = [transform(by_name[n]) for n in BACKFILL if n in by_name]

    bundle = json.load(open(BUNDLE))
    existing = {c['name'] for c in bundle['creatures']}
    to_add = [c for c in new if c['name'] not in existing]
    # Append (do NOT re-sort) so existing records stay byte-identical → minimal diff.
    # creatureNames() sorts for display at runtime, so file order is cosmetic.
    bundle['creatures'].extend(to_add)
    bundle['count'] = len(bundle['creatures'])
    # note the mixed provenance in metadata
    bundle['source'] = 'open5e v2 (srd-2024 + srd-2014 backfill)'
    bundle['document'] = 'srd-2024 primary; srd-2014 for staples absent from 2024'
    # match the original bundle's formatting: 1-space indent, \u-escaped (ensure_ascii).
    with open(BUNDLE, 'w') as f:
        json.dump(bundle, f, indent=1)
    print(f'added {len(to_add)} creatures; bundle now {bundle["count"]}')
    for c in to_add:
        atk = ', '.join(a['action'] for a in c['attacks']) or '(prose/none)'
        print(f'  {c["name"]:28} AC{c["ac"]} HP{c["hp"]} :: {atk}')

if __name__ == '__main__':
    main()
