"""Experimental audit of Hutchison (1975), Appendix A, pp. 249–253.

Inputs: selected wt.% fields, both Fe oxides already supplied. No iron split,
input rescaling, or inferred measurements. Exact rational arithmetic on the
supplied decimals is intentional; this is an audit tool, not a production API.
"""
from fractions import Fraction as F


MAJOR = ('SiO2', 'TiO2', 'Al2O3', 'Fe2O3', 'FeO', 'MnO', 'MgO', 'CaO',
         'Na2O', 'K2O', 'P2O5')
OX = {k: F(str(v)) for k, v in {
    'SiO2': 60.08, 'TiO2': 79.90, 'Al2O3': 101.96, 'ZrO2': 123.22,
    'Fe2O3': 159.69, 'MnO': 70.94, 'FeO': 71.85, 'NiO': 74.71, 'MgO': 40.31,
    'BaO': 153.34, 'CaO': 56.08, 'SrO': 103.62, 'Na2O': 61.98, 'Cr2O3': 151.98,
    'K2O': 94.20, 'Cl': 35.45, 'SO3': 80.06, 'P2O5': 141.94, 'F': 19.00,
    'CO2': 44.01, 'S': 32.06, 'SnO2': 150.69,
}.items()}
SALIC = ('Q', 'C', 'Z', 'OR', 'AB', 'AN', 'LC', 'NE', 'KP', 'HL')
MIN = {k: F(str(v)) for k, v in {
    'Q': 60.08, 'C': 101.96, 'Z': 183.30, 'OR': 556.64, 'AB': 524.42,
    'AN': 278.20, 'LC': 436.48, 'NE': 284.10, 'KP': 316.32, 'HL': 58.44,
    'AC': 461.99, 'NS': 122.06, 'KS': 154.28, 'Mg-DI': 216.55, 'Fe-DI': 248.09,
    'WO': 116.16, 'EN': 100.39, 'FS': 131.93, 'FO': 140.70, 'FA': 203.78,
    'CS': 172.24, 'MT': 231.54, 'CM': 223.84, 'IL': 151.75, 'HM': 159.69,
    'TN': 196.06, 'PF': 135.98, 'RU': 79.90, 'AP': 336.21, 'FR': 78.08,
    'PR': 119.98, 'CC': 100.09, 'CT': 150.69, 'Mg-SP': 142.27, 'Fe-SP': 173.81,
}.items()}
PAIRS = {'HY': ('EN', 'FS'), 'OL': ('FO', 'FA'), 'DI': ('Mg-DI', 'Fe-DI'),
         'SP': ('Mg-SP', 'Fe-SP')}


def _selected(values):
    missing = set(MAJOR) - values.keys()
    unknown = values.keys() - OX.keys()
    if missing or unknown:
        raise ValueError(f'missing major fields: {sorted(missing)}; unknown: {sorted(unknown)}')
    wt = {}
    for key, value in values.items():
        try:
            w = F(str(value))
        except (ValueError, ZeroDivisionError) as err:
            raise ValueError(f'{key}: expected a finite wt.% value') from err
        if not 0 <= w <= 100:
            raise ValueError(f'{key}: wt.% outside [0, 100]')
        wt[key] = w
    if wt.get('S') and wt.get('SO3'):
        raise ValueError('A9 uses S OR SO3: specify one positive sulfur basis')
    return wt


def _desilicate(n, d, mg, fe, trace):
    """A24–30. Spend a molecular SiO2 deficit, in the printed order."""
    def spend(rule, capacity):
        nonlocal d
        used = min(d, capacity)
        trace[rule] = {'skipped': d == 0, 'D_in': d, 'released': used, 'D': d - used}
        d -= used
        return used

    def replace(rule, src, dst, release):
        amount = spend(rule, release * n[src]) / release
        n[src] -= amount
        n[dst] += amount
        trace[rule].update({src: n[src], dst: n[dst]})

    x = spend(24, (n['EN'] + n['FS']) / 2)
    n['EN'] -= 2 * mg * x
    n['FS'] -= 2 * fe * x
    n['FO'] = mg * x
    n['FA'] = fe * x
    trace[24].update({k: n[k] for k in ('EN', 'FS', 'FO', 'FA')})
    replace(25, 'TN', 'PF', 1)
    replace(26, 'AB', 'NE', 4)
    replace(27, 'OR', 'LC', 2)
    x = spend(28, n['WO'] / 2)
    n['WO'] -= 2 * x
    n['CS'] = x
    trace[28].update({'WO': n['WO'], 'CS': n['CS']})
    x = spend(29, n['Mg-DI'] + n['Fe-DI'])
    n['Mg-DI'] -= x * mg
    n['Fe-DI'] -= x * fe
    n['CS'] += x / 2
    n['FO'] += x * mg / 2
    n['FA'] += x * fe / 2
    trace[29].update({k: n[k] for k in ('Mg-DI', 'Fe-DI', 'CS', 'FO', 'FA')})
    replace(30, 'LC', 'KP', 2)
    return d  # A30 specifies no further transformation for d > 0.


def _weights(n, d, trace):
    raw = {k: n[k] * MIN[k] for k in n}
    salic = sum(raw[k] for k in SALIC)
    total = sum(raw.values())
    trace[31] = {'SALIC': salic, 'FEMIC': total - salic, 'total': total}
    if not total:
        for i in (32, 33, 34):
            trace[i] = {'skipped': True}
        return {'status': 'empty_norm', 'raw_wt': raw, 'dry_wt': None,
                'reported_wt': None, 'indices': None}
    factor = 100 / total
    dry = {k: v * factor for k, v in raw.items()}
    grouped = dry.copy()
    for group, (a, b) in PAIRS.items():
        grouped[group] = grouped.pop(a) + grouped.pop(b)
    trace[32] = {'factor': factor, 'SALIC': salic * factor, 'FEMIC': (total - salic) * factor}
    di = trace[32]['SALIC'] - dry['AN']
    ci = dry['AN'] + dry['Mg-DI'] + dry['FO'] + F('0.700837') * dry['EN'] + dry['Mg-SP']
    trace[33] = {'differentiation_index': di, 'provisional': bool(d)}
    trace[34] = {'crystallization_index': ci, 'provisional': bool(d)}
    return {'status': 'residual_silica_deficit' if d else 'silica_closed',
            'raw_wt': raw, 'dry_wt': dry, 'reported_wt': None if d else grouped,
            'indices': None if d else {'differentiation_index': di, 'crystallization_index': ci}}


def standard(values):
    """Return an Appendix A audit with numbered trace. See README-fa.md for policies."""
    w = _selected(values)
    selected = {k: v / OX[k] for k, v in w.items()}
    a = dict.fromkeys(OX, F(0))
    a.update(selected)
    n = dict.fromkeys(MIN, F(0))
    t = {1: selected}
    fe = a['FeO'] + a['MnO'] + a['NiO']
    ca = a['CaO'] + a['BaO'] + a['SrO']
    t[2], t[3] = {'FeO_pool': fe}, {'CaO_pool': ca}
    y = n['Z'] = a['ZrO2']
    t[4] = {'Z': n['Z'], 'Y': y}

    n['AP'] = min(a['P2O5'], 3 * ca / 10)
    ca -= 10 * n['AP'] / 3
    t[5] = {'AP': n['AP'], 'CaO_left': ca, 'P2O5_left': a['P2O5'] - n['AP']}
    fluorine = max(F(0), a['F'] - 2 * n['AP'] / 3)
    t[6] = {'F_left': fluorine}
    n['FR'] = min(ca, fluorine / 2)
    ca -= n['FR']
    t[7] = {'FR': n['FR'], 'CaO_left': ca, 'F_left': fluorine - 2 * n['FR']}
    n['HL'] = min(a['Cl'], 2 * a['Na2O'])
    na = a['Na2O'] - n['HL'] / 2
    t[8] = {'HL': n['HL'], 'Na2O_left': na, 'Cl_left': a['Cl'] - n['HL']}
    s = 'SO3' if a['SO3'] or ('SO3' in w and 'S' not in w) else 'S'
    n['PR'] = min(fe, a[s] / 2)
    fe -= n['PR']
    t[9] = {'PR': n['PR'], 'FeO_left': fe, 'basis': s if s in w else None,
            'sulfur_left': a[s] - 2 * n['PR']}
    n['CC'] = min(ca, a['CO2'])
    ca -= n['CC']
    t[10] = {'CC': n['CC'], 'CaO_left': ca, 'CO2_left': a['CO2'] - n['CC']}
    n['CM'] = min(fe, a['Cr2O3'])
    fe -= n['CM']
    t[11] = {'CM': n['CM'], 'FeO_left': fe, 'Cr2O3_left': a['Cr2O3'] - n['CM']}
    excess = {'P2O5': t[5]['P2O5_left'], 'F': t[7]['F_left'], 'Cl': t[8]['Cl_left'],
              s: t[9]['sulfur_left'], 'CO2': t[10]['CO2_left'], 'Cr2O3': t[11]['Cr2O3_left']}
    n['IL'] = min(fe, a['TiO2'])
    ti = a['TiO2'] - n['IL']
    fe -= n['IL']
    t[12] = {'IL': n['IL'], 'FeO_left': fe, 'TiO2_left': ti}
    n['CT'] = a['SnO2']
    t[13] = {'CT': n['CT']}

    al = a['Al2O3']
    n['OR'] = min(a['K2O'], al)
    al -= n['OR']
    n['KS'] = a['K2O'] - n['OR']
    y += 6 * n['OR'] + n['KS']
    t[14] = {'OR': n['OR'], 'KS': n['KS'], 'Al2O3_left': al, 'Y': y}
    n['AB'] = min(na, al)
    al -= n['AB']
    na -= n['AB']
    y += 6 * n['AB']
    t[15] = {'AB': n['AB'], 'Al2O3_left': al, 'Na2O_left': na, 'Y': y}
    n['AC'] = min(na, a['Fe2O3'])
    ferric = a['Fe2O3'] - n['AC']
    n['NS'] = na - n['AC']
    y += 4 * n['AC'] + n['NS']
    t[16] = {'AC': n['AC'], 'NS': n['NS'], 'Fe2O3_left': ferric, 'Y': y}
    n['AN'] = min(ca, al)
    ca -= n['AN']
    n['C'] = al - n['AN']
    y += 2 * n['AN']
    t[17] = {'AN': n['AN'], 'C': n['C'], 'CaO_left': ca, 'Y': y}
    n['TN'] = min(ca, ti)
    ca -= n['TN']
    n['RU'] = ti - n['TN']
    y += n['TN']
    t[18] = {'TN': n['TN'], 'RU': n['RU'], 'CaO_left': ca, 'Y': y}
    n['MT'] = min(ferric, fe)
    n['HM'] = ferric - n['MT']
    fe -= n['MT']
    t[19] = {'MT': n['MT'], 'HM': n['HM'], 'FeO_left': fe}

    pool = a['MgO'] + fe
    pm, pf = (a['MgO'] / pool, fe / pool) if pool else (F(0), F(0))
    t[20] = {'MgFe': pool, 'PrMg': pm, 'PrFe': pf}
    ultrabasic = w['SiO2'] < 45
    sp = min(pool, n['C']) if ultrabasic else F(0)
    n['Mg-SP'], n['Fe-SP'] = sp * pm, sp * pf
    n['C'] -= sp
    pool -= sp
    t[21] = {'skipped': not ultrabasic, 'Mg-SP': n['Mg-SP'], 'Fe-SP': n['Fe-SP'],
             'MgFe': pool, 'C': n['C']}
    di = min(ca, pool)
    n['Mg-DI'], n['Fe-DI'] = di * pm, di * pf
    n['WO'] = ca - di
    n['EN'], n['FS'] = (pool - di) * pm, (pool - di) * pf
    y += 2 * di + n['WO'] + n['EN'] + n['FS']
    t[22] = {k: n[k] for k in ('Mg-DI', 'Fe-DI', 'WO', 'EN', 'FS')}
    t[22]['Y'] = y
    n['Q'] = max(F(0), a['SiO2'] - y)
    d = max(F(0), y - a['SiO2'])
    t[23] = {'SiO2': a['SiO2'], 'Y': y, 'Q': n['Q'], 'D': d}
    d = _desilicate(n, d, pm, pf, t)
    return {
        'selected_wt': w, 'excluded': sorted(OX.keys() - w.keys()), 'trace': t,
        'amounts': n, 'excess_wt': {k: v * OX[k] for k, v in excess.items() if k in w},
        'D_mol': d, 'D_SiO2_wt': d * OX['SiO2'], **_weights(n, d, t),
    }

