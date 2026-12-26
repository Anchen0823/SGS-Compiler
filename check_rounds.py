"""Replay the four compiled samples using hand counts in the six-seat model.
Python 3.10+, standard library. No JS engine is used here.
"""
import csv
import json
from pathlib import Path

FOLDER = Path(__file__).resolve().parent / 'examples' / 'compiled'
ITEMS = ('青釭剑', '仁王盾', '绝影', '赤兔', '木牛流马')


def require(cond, detail):
    if not cond:
        raise ValueError(detail)


def move(src, dst):
    diffs = [k for k in range(5) if src[k] != dst[k]]
    require(len(diffs) == 1, (src, dst))
    k = diffs[0]
    return f'{ITEMS[k]} {src[k]} → {dst[k]}'


def game_round(table, state):
    """One lookup by equipment, using only the two zero predicates when requested.
    Does not inspect the machine's label, route, step index or other history.
    A terminal layout stops execution.
    """
    pc,a,rage=state
    op,ds=table[pc]
    if op=='H':
        raise StopIteration
    # Hand counts at the start of a round, established by the previous round.
    l,s,d,h,b,z=4,2,3,3,5,4
    hp=5
    if op=='A+':
        l+=2
    else:
        l+=1
        s-=1
    l=min(5,l)
    s+=2
    if op=='A-':
        require(a>0,'invalid Wansha')
        a-=1
    # Sima always ends his turn with three cards.
    a+=max(0,s-3)
    s=min(3,s)
    d+=2
    if op=='R+':
        d-=1
        hp-=1
        rage+=1
    d=min(3,d)
    h+=2
    if hp<5:
        h-=1
        hp+=1
    h=min(3,h)
    b=min(hp,b+2)
    if op=='B-':
        require(rage>=2 and rage%2==0,'invalid Wuqian')
        rage-=2
    # Qiaobian skips draw then play. Take a card each from Zhang Liao and Sima.
    z-=1
    z+=2
    l-=1
    s-=1
    z-=1
    require((l,s,d,h,b,z,hp)==(4,2,3,3,5,4,5), 'resource invariant')
    if op=='ZB':
        require(rage%2==0,'half-increment tested')
    k=int((op=='ZA' and a>0) or (op=='ZB' and rage>0))
    return ds[k],a,rage


def read_csv(path):
    with path.open(encoding='utf-8-sig', newline='') as stream:
        return list(csv.reader(stream))[1:]


def check(name, expected_rounds, expected_value):
    p = json.loads((FOLDER / (name+'.json')).read_text(encoding='utf-8'))
    table = {key: (row['op'], row['to']) for key, row in p['rows'].items()}
    policy = read_csv(FOLDER / (name+'.csv'))
    require(len(policy) == len(table) == p['stats']['layouts'], name)
    require(len(set(r[0] for r in policy)) == len(table), name)
    for row in policy:
        pc = row[0]
        op, targets = table[pc]
        require(len(pc) == 5 and set(pc) <= set('123456'), pc)
        require(len(targets) == (0 if op == 'H' else 2 if op in ('ZA','ZB') else 1), pc)
        require(row[1] == p['operations'][op], pc)
        require(targets == [x for x in (row[2], row[4]) if x], pc)
        for i, target in enumerate(targets):
            require(target in table and row[3+2*i] == move(pc, target), pc)
    trace = read_csv(FOLDER / 'sum.trace.csv') if name == 'sum' else None
    setup = p['initial']
    state = (setup['pc'], int(setup['a']), int(setup['rage']))
    for i in range(expected_rounds):
        next_state = game_round(table, state)
        if trace:
            line = trace[i]
            require(line[0] == str(i+1) and line[3:6] == list(map(str, state)), i)
            require(line[9:12] == list(map(str, next_state)), i)
            require(line[8] == move(state[0], next_state[0]), i)
        state = next_state
    pc, a, rage = state
    require(table[pc][0] == 'H', (name, pc))
    if p['mode'] == 'direct':
        require(rage % 2 == 0, rage)
        values = [a, rage//2]
    else:
        require(a > 0 and rage == 0, state)
        n, values = a, []
        for prime in p['primes']:
            exp = 0
            while n % prime == 0:
                exp += 1
                n //= prime
            values.append(exp)
        require(n == 1, n)
    out = p['rows'][pc]['out']
    value = int(out['n']) if 'n' in out else values[out['v']]
    require(value == expected_value, (name, value))
    if trace:
        require(len(trace) == expected_rounds + 1 and trace[-1][0] == '停机', name)
        require(trace[-1][3:6] == list(map(str, state)) and trace[-1][-1] == str(value), name)
    print(name, expected_rounds, state, 'return', value)


if __name__ == '__main__':
    check('sum', 46, 7)
    check('times', 92, 18)
    check('parity', 99, 1)
    check('packed', 160630, 3)
