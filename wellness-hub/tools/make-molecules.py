#!/usr/bin/env python3
"""Draws every compound's flat skeletal structure and marks what differs from testosterone.

Writes ../molecules.js. Needs RDKit (pip install rdkit). Run: python3 make-molecules.py
Steroids are laid out on testosterone's own coordinates so the four rings always sit in the
same place; atoms and bonds that testosterone does not have are emitted in a separate "edit" path.
"""
import json, math, os, sys
from rdkit import Chem
from rdkit.Chem import AllChem, rdFMCS, rdMolDescriptors
from rdkit.Geometry import Point3D

TEST = 'C[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)CC[C@]34C)[C@@H]1CC[C@@H]2O'
MOLS = {  # id: (SMILES, molecular formula used as a check)
  'testosterone': (TEST, 'C19H28O2'),
  'boldenone': ('C[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)C=C[C@]34C)[C@@H]1CC[C@@H]2O', 'C19H26O2'),
  'methandrostenolone': ('C[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)C=C[C@]34C)[C@@H]1CC[C@]2(C)O', 'C20H28O2'),
  'fluoxymesterone': ('C[C@]12C[C@H](O)[C@@]3(F)[C@@H](CCC4=CC(=O)CC[C@]34C)[C@@H]1CC[C@]2(C)O', 'C20H29FO3'),
  'drostanolone': ('C[C@@H]1C[C@@]2(C)[C@@H](CC[C@@H]3[C@@H]2CC[C@]2(C)[C@@H](O)CC[C@@H]32)CC1=O', 'C20H32O2'),
  'methenolone': ('CC1=CC(=O)C[C@@H]2CC[C@H]3[C@@H]4CC[C@H](O)[C@@]4(C)CC[C@@H]3[C@@]12C', 'C20H30O2'),
  'oxandrolone': ('C[C@]12CC[C@H]3[C@@H](CC[C@H]4CC(=O)OC[C@]34C)[C@@H]1CC[C@]2(C)O', 'C19H30O3'),
  'stanozolol': ('C[C@]12CC[C@H]3[C@@H](CC[C@H]4Cc5[nH]ncc5C[C@]34C)[C@@H]1CC[C@]2(C)O', 'C21H32N2O'),
  'oxymetholone': ('C[C@]12CC[C@H]3[C@@H](CC[C@H]4CC(=O)/C(=C\\O)C[C@]34C)[C@@H]1CC[C@]2(C)O', 'C21H32O3'),
  'dht': ('C[C@]12CC[C@H]3[C@@H](CC[C@H]4CC(=O)CC[C@]34C)[C@@H]1CC[C@@H]2O', 'C19H30O2'),
  'nandrolone': ('C[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)CC[C@@H]43)[C@@H]1CC[C@@H]2O', 'C18H26O2'),
  'trenbolone': ('C[C@]12C=CC3=C4CCC(=O)C=C4CC[C@H]3[C@@H]1CC[C@@H]2O', 'C18H22O2'),
  'rad-140': ('Cc1c(N[C@@H](c2nnc(-c3ccc(C#N)cc3)o2)[C@H](C)O)ccc(C#N)c1Cl', 'C20H16ClN5O2'),
  'lgd-4033': ('O[C@H]([C@H]1CCCN1c1ccc(C#N)c(c1)C(F)(F)F)C(F)(F)F', 'C14H12F6N2O'),
  'anastrozole': ('CC(C)(C#N)c1cc(Cn2cncn2)cc(c1)C(C)(C)C#N', 'C17H19N5'),
  'enclomiphene': ('CCN(CC)CCOc1ccc(cc1)/C(=C(/Cl)c1ccccc1)c1ccccc1', 'C26H28ClNO'),
  'methyltestosterone': ('C[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)CC[C@]34C)[C@@H]1CC[C@]2(C)O', 'C20H30O2'),  # not in the library: shows the C17 methyl alone
  'nac': ('CC(=O)N[C@@H](CS)C(=O)O', 'C5H9NO3S'),
  'glutathione': ('N[C@@H](CCC(=O)N[C@@H](CS)C(=O)NCC(=O)O)C(=O)O', 'C10H17N3O6S'),
  'melatonin': ('COc1ccc2[nH]cc(CCNC(C)=O)c2c1', 'C13H16N2O2'),
  'glycine': ('NCC(=O)O', 'C2H5NO2'),
  'finasteride': ('CC(C)(C)NC(=O)[C@H]1CC[C@H]2[C@@H]3CC[C@H]4NC(=O)C=C[C@]4(C)[C@H]3CC[C@]12C', 'C23H36N2O2'),
  'minoxidil': ('Nc1cc(nc(N)[n+]1[O-])N1CCCCC1', 'C9H15N5O'),
  'tadalafil': ('CN1CC(=O)N2[C@H](Cc3c([nH]c4ccccc34)[C@H]2c2ccc3OCOc3c2)C1=O', 'C22H19N3O4'),
}
STEROIDS = ['testosterone','methyltestosterone','boldenone','methandrostenolone','fluoxymesterone','drostanolone','methenolone',
            'oxandrolone','stanozolol','oxymetholone','dht','nandrolone','trenbolone','finasteride']
SCALE = 24.0

def template():
    """Testosterone in the textbook orientation: ring A lower left, C17-OH upper right."""
    m = Chem.MolFromSmiles(TEST); AllChem.Compute2DCoords(m); c = m.GetConformer()
    o3 = m.GetSubstructMatch(Chem.MolFromSmarts('O=C'))[0]; o17 = m.GetSubstructMatch(Chem.MolFromSmarts('[OX2H]'))[0]
    p = [(c.GetAtomPosition(i).x, c.GetAtomPosition(i).y) for i in range(m.GetNumAtoms())]
    def put(pts):
        for i, (x, y) in enumerate(pts): c.SetAtomPosition(i, Point3D(x, y, 0))
    # ring A flat-topped: use the C5-C10 bond (shared by rings A and B) as vertical
    c5c10 = m.GetSubstructMatch(Chem.MolFromSmarts('O=CC=C[CX4]([CH3])'))  # O,C3,C4,C5,C10,C19
    a, b = c5c10[3], c5c10[4]
    ang = math.pi/2 - math.atan2(p[b][1]-p[a][1], p[b][0]-p[a][0])
    rot = [(x*math.cos(ang)-y*math.sin(ang), x*math.sin(ang)+y*math.cos(ang)) for x, y in p]
    if rot[o17][0] < rot[o3][0]: rot = [(-x, y) for x, y in rot]
    put(rot); return m

def match(tpl, mol):
    """Maps each atom of mol to the testosterone atom in the same place."""
    r = rdFMCS.FindMCS([tpl, mol], bondCompare=rdFMCS.BondCompare.CompareAny, atomCompare=rdFMCS.AtomCompare.CompareAny, ringMatchesRingOnly=True, completeRingsOnly=True)
    patt = Chem.MolFromSmarts(r.smartsString); best = None
    for mt in tpl.GetSubstructMatches(patt, uniquify=False, maxMatches=5000):
        for mm in mol.GetSubstructMatches(patt, uniquify=False, maxMatches=5000):
            s = sum(tpl.GetAtomWithIdx(a).GetSymbol() == mol.GetAtomWithIdx(b).GetSymbol() for a, b in zip(mt, mm))
            m2t = dict(zip(mm, mt))
            s += sum(1 for b in mol.GetBonds() if b.GetBeginAtomIdx() in m2t and b.GetEndAtomIdx() in m2t and (tb := tpl.GetBondBetweenAtoms(m2t[b.GetBeginAtomIdx()], m2t[b.GetEndAtomIdx()])) and tb.GetBondType() == b.GetBondType())
            if best is None or s > best[0]: best = (s, m2t)
    return best[1]

def fmt(v): return ('%.1f' % v).rstrip('0').rstrip('.')

FRAME = [-186, -110, 338, 200]  # one frame for every steroid, so the rings line up from tile to tile

def draw(mol, new_atoms, new_bonds, ghost=None, frame=None):
    conf = mol.GetConformer(); P = {a.GetIdx(): (conf.GetAtomPosition(a.GetIdx()).x*SCALE, -conf.GetAtomPosition(a.GetIdx()).y*SCALE) for a in mol.GetAtoms()}
    label = {}
    for a in mol.GetAtoms():
        s = a.GetSymbol()
        if s == 'C': continue
        h = a.GetTotalNumHs()
        label[a.GetIdx()] = s + ('H' if h else '') + ({2: '\u2082', 3: '\u2083'}.get(h, '')) + ({1: '\u207a', -1: '\u207b'}.get(a.GetFormalCharge(), ''))
    base, edit = [], []
    ri = mol.GetRingInfo()
    for b in mol.GetBonds():
        i, j = b.GetBeginAtomIdx(), b.GetEndAtomIdx(); (x1, y1), (x2, y2) = P[i], P[j]
        L = math.hypot(x2-x1, y2-y1) or 1; ux, uy = (x2-x1)/L, (y2-y1)/L
        s = 8.5 if i in label else 0; e = 8.5 if j in label else 0
        X1, Y1, X2, Y2 = x1+ux*s, y1+uy*s, x2-ux*e, y2-uy*e
        out = edit if b.GetIdx() in new_bonds else base
        seg = lambda a, b_, c, d: out.append('M%s %sL%s %s' % tuple(map(fmt, (a, b_, c, d))))
        t = b.GetBondTypeAsDouble() if not mol.HasSubstructMatch(Chem.MolFromSmarts('[!*]')) else 1
        nx, ny = -uy, ux
        if t == 3:
            seg(X1, Y1, X2, Y2)
            for q in (-4.4, 4.4): seg(X1+nx*q, Y1+ny*q, X2+nx*q, Y2+ny*q)
        elif t == 2:
            rings = [r for r in ri.AtomRings() if i in r and j in r]
            if rings:  # second line inside the smallest ring
                r = min(rings, key=len); cx = sum(P[k][0] for k in r)/len(r); cy = sum(P[k][1] for k in r)/len(r)
                q = 5 if (cx-(x1+x2)/2)*nx+(cy-(y1+y2)/2)*ny > 0 else -5
                seg(X1, Y1, X2, Y2); k1 = 4 if not s else 1; k2 = 4 if not e else 1
                seg(X1+nx*q+ux*k1, Y1+ny*q+uy*k1, X2+nx*q-ux*k2, Y2+ny*q-uy*k2)
            else:
                for q in (-2.6, 2.6): seg(X1+nx*q, Y1+ny*q, X2+nx*q, Y2+ny*q)
        else: seg(X1, Y1, X2, Y2)
    labels = []
    for i, t in label.items():  # keep the heavy atom on its vertex and put the hydrogens on the open side
        nb = [P[n.GetIdx()][0]-P[i][0] for n in mol.GetAtomWithIdx(i).GetNeighbors()]; left = sum(nb)/len(nb) > 2 and 'H' in t
        if left: t = t[t.index('H'):] + t[:t.index('H')]
        labels.append([fmt(P[i][0]), fmt(P[i][1]), t, 1 if i in new_atoms else 0, 1 if left else 0])
    xs = [p[0] for p in P.values()] + ([ghost[0], ghost[2]] if ghost else []); ys = [p[1] for p in P.values()] + ([ghost[1], ghost[3]] if ghost else [])
    pad = 15
    vb = [min(xs)-pad, min(ys)-pad, max(xs)-min(xs)+2*pad, max(ys)-min(ys)+2*pad]
    if frame: vb = frame
    elif vb[2] < 270:  # small molecules keep the same bond length as the steroids
        vb = [vb[0]-(270-vb[2])/2, vb[1], 270, vb[3]]
    o = {'v': ' '.join(fmt(v) for v in vb), 'b': ''.join(base)}
    if edit: o['e'] = ''.join(edit)
    if labels: o['t'] = [[float(x), float(y), t, n, l] for x, y, t, n, l in labels]
    if ghost: o['g'] = 'M%s %sL%s %s' % tuple(map(fmt, ghost))
    return o

def main():
    tpl = template(); tc = tpl.GetConformer(); out = {}; sites = {}
    m = tpl.GetSubstructMatch(Chem.MolFromSmarts('O=CC=C[CX4]([CH3])')); c10, c19 = m[4], m[5]
    g = [tc.GetAtomPosition(i) for i in (c10, c19)]; ghost19 = [g[0].x*SCALE, -g[0].y*SCALE, g[1].x*SCALE, -g[1].y*SCALE]
    # numbered positions used by the hero (testosterone coordinates)
    ring_a = tpl.GetSubstructMatch(Chem.MolFromSmarts('O=C1C=C2CCC3C4CCC(O)C4(C)CCC3C2(C)CC1'))
    names = ['O3','C3','C4','C5','C6','C7','C8','C14','C15','C16','C17','O17','C13','C18','C12','C11','C9','C10','C19','C1','C2']
    assert len(ring_a) == len(names) == tpl.GetNumAtoms()
    for n, i in zip(names, ring_a): q = tc.GetAtomPosition(i); sites[n] = [round(q.x*SCALE, 1), round(-q.y*SCALE, 1)]
    for k, (smi, formula) in MOLS.items():
        mol = Chem.MolFromSmiles(smi); f = rdMolDescriptors.CalcMolFormula(mol)
        assert f == formula, (k, f, formula)
        inchikey = Chem.MolToInchiKey(mol); new_a, new_b, ghost = set(), set(), None
        if k in STEROIDS:
            m2t = match(tpl, mol)
            AllChem.Compute2DCoords(mol, coordMap={a: Chem.rdGeometry.Point2D(tc.GetAtomPosition(t).x, tc.GetAtomPosition(t).y) for a, t in m2t.items()})
            for a in mol.GetAtoms():
                i = a.GetIdx()
                if i not in m2t or tpl.GetAtomWithIdx(m2t[i]).GetSymbol() != a.GetSymbol(): new_a.add(i)
            Chem.Kekulize(mol, clearAromaticFlags=True)
            for b in mol.GetBonds():
                i, j = b.GetBeginAtomIdx(), b.GetEndAtomIdx()
                tb = tpl.GetBondBetweenAtoms(m2t[i], m2t[j]) if i in m2t and j in m2t else None
                if tb is None or tb.GetBondType() != b.GetBondType() or i in new_a or j in new_a: new_b.add(b.GetIdx())
            if c19 not in m2t.values(): ghost = ghost19
        else:
            AllChem.Compute2DCoords(mol); AllChem.StraightenDepiction(mol) if hasattr(AllChem, 'StraightenDepiction') else None
            Chem.Kekulize(mol, clearAromaticFlags=True)
        out[k] = draw(mol, new_a, new_b, ghost, FRAME if k in STEROIDS and k != 'finasteride' else None)
        if '--report' in sys.argv: print(k, f, inchikey)
    here = os.path.dirname(os.path.abspath(__file__))
    with open(os.path.join(here, '..', 'molecules.js'), 'w') as fh:
        fh.write('// Generated by tools/make-molecules.py. Do not edit by hand.\n'
                 '// v viewBox, b bonds shared with testosterone, e bonds it does not have, t atom labels [x, y, text, isEdit, readsLeft], g the missing carbon-19 methyl.\n'
                 'export const SITES = ' + json.dumps(sites, separators=(',', ':')) + ';\nexport const MOLECULES = {\n' +
                 ',\n'.join('  %s: %s' % (json.dumps(k), json.dumps(v, ensure_ascii=False, separators=(',', ':'))) for k, v in out.items()) + '\n};\n')

if __name__ == '__main__': main()
