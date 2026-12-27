#!/usr/bin/env python3
"""Real 3D shapes for render-molecules.py: atoms, bonds and which parts testosterone does not have.

Writes molecules3d.json. Needs RDKit. Steroids are folded in 3D, then laid over testosterone's own
3D shape so the four rings sit in the same place in every picture.
"""
import importlib.util, json, os, sys
import numpy as np
from rdkit import Chem
from rdkit.Chem import AllChem, rdMolAlign, rdMolDescriptors
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('mm', os.path.join(here, 'make-molecules.py')); mm = importlib.util.module_from_spec(spec); spec.loader.exec_module(mm)
GNRH = 'CC(C)C[C@H](NC(=O)CNC(=O)[C@H](Cc1ccc(O)cc1)NC(=O)[C@H](CO)NC(=O)[C@H](Cc1c[nH]c2ccccc12)NC(=O)[C@H](Cc1cnc[nH]1)NC(=O)[C@@H]1CCC(=O)N1)C(=O)N[C@@H](CCCNC(=N)N)C(=O)N1CCC[C@H]1C(=O)NCC(N)=O'
EXTRA = {'gonadorelin': (GNRH, 'C55H75N17O13')}

def fold(mol, seed=7, n=30):
    m = Chem.AddHs(mol); ids = AllChem.EmbedMultipleConfs(m, n, randomSeed=seed); assert len(ids), 'could not fold'
    e = AllChem.MMFFOptimizeMoleculeConfs(m, maxIters=4000)
    return m, sorted(range(len(ids)), key=lambda i: e[i][1])

def pos(m, c): return np.array(m.GetConformer(int(c)).GetPositions())

def main(out):
    tpl = mm.template(); flat = np.array(tpl.GetConformer().GetPositions())[:, :2]
    t3, order = fold(Chem.MolFromSmiles(mm.TEST)); ref = pos(t3, order[0])[:tpl.GetNumAtoms()]
    # Turn testosterone so it is seen the way it is drawn: best fit of the 3D shape to the flat drawing.
    a = ref - ref.mean(0); best = None; f = flat - flat.mean(0)
    for flip in (1, -1):
        target = np.c_[f, np.zeros(len(f))]; w = a * [1, 1, 1]
        for _ in range(60):
            u, s, vt = np.linalg.svd(w.T @ target); d = np.sign(np.linalg.det(u @ vt)); r = u @ np.diag([1, 1, d]) @ vt
            q = a @ r; target = np.c_[f, q[:, 2] * flip if _ == 0 else q[:, 2]]
        err = ((q[:, :2] - f) ** 2).sum()
        if best is None or err < best[0]: best = (err, q)
    ref = best[1]; c19 = next(i for i in tpl.GetSubstructMatch(Chem.MolFromSmarts('O=CC=C[CX4]([CH3])'))[5:]); c10 = tpl.GetSubstructMatch(Chem.MolFromSmarts('O=CC=C[CX4]([CH3])'))[4]
    if ref[c19][2] < 0: print('note: methyls face away', file=sys.stderr)
    data = {}
    for k, (smi, formula) in {**mm.MOLS, **EXTRA}.items():
        mol = Chem.MolFromSmiles(smi); assert rdMolDescriptors.CalcMolFormula(mol) == formula, k
        n = mol.GetNumAtoms(); new_a, new_b, ghost = set(), set(), None
        h, order = fold(mol, n=12 if n > 60 else 30)
        k_ = Chem.Mol(mol); Chem.Kekulize(k_, clearAromaticFlags=True)
        if k in mm.STEROIDS:
            m2t = mm.match(tpl, mol); pairs = [(i, t) for i, t in m2t.items()]
            def lay(c):
                p = pos(h, c); A = p[[i for i, _ in pairs]]; B = ref[[t for _, t in pairs]]; ca, cb = A.mean(0), B.mean(0)
                u, s, vt = np.linalg.svd((A - ca).T @ (B - cb)); d = np.sign(np.linalg.det(u @ vt)); r = u @ np.diag([1, 1, d]) @ vt
                q = (p - ca) @ r + cb; return float((((q[[i for i, _ in pairs]] - B) ** 2).sum(1)).mean() ** .5), q
            rms, P = min((lay(c) for c in order[:12]), key=lambda x: x[0])
            for i in range(n):
                if i not in m2t or tpl.GetAtomWithIdx(m2t[i]).GetSymbol() != mol.GetAtomWithIdx(i).GetSymbol(): new_a.add(i)
            tk = Chem.Mol(tpl); Chem.Kekulize(tk, clearAromaticFlags=True)
            for b in k_.GetBonds():
                i, j = b.GetBeginAtomIdx(), b.GetEndAtomIdx(); tb = tk.GetBondBetweenAtoms(m2t[i], m2t[j]) if i in m2t and j in m2t else None
                if tb is None or tb.GetBondType() != b.GetBondType() or i in new_a or j in new_a: new_b.add(b.GetIdx())
            if c19 not in m2t.values():
                back = {t: i for i, t in m2t.items()}; ghost = [back[c10], (P[back[c10]] + ref[c19] - ref[c10]).round(3).tolist()]
        else:  # widest view: longest axis across, second axis up
            rms = None; best = None
            for c in order[:12]:
                p = pos(h, c); q = p[:n] - p[:n].mean(0); u, s, vt = np.linalg.svd(q, full_matrices=False); vt[2] *= np.sign(np.linalg.det(vt)); score = s[2] / s[0] - (s[0] / 60 if n > 60 else 0)
                if best is None or score < best[0]: best = (score, (p - p[:n].mean(0)) @ vt.T)
            P = best[1]
        atoms = [[a.GetSymbol(), *P[a.GetIdx()].round(3).tolist(), int(a.GetIdx() in new_a)] for a in mol.GetAtoms()]
        bonds = [[b.GetBeginAtomIdx(), b.GetEndAtomIdx(), int(b.GetBondTypeAsDouble()), int(b.GetIdx() in new_b)] for b in k_.GetBonds()]
        for b in h.GetBonds():  # keep hydrogens only on O, N and S, where they matter
            i, j = sorted((b.GetBeginAtomIdx(), b.GetEndAtomIdx()))
            if j >= n and h.GetAtomWithIdx(i).GetSymbol() != 'C': bonds.append([i, len(atoms), 1, int(i in new_a)]); atoms.append(['H', *P[j].round(3).tolist(), int(i in new_a)])
        data[k] = {'atoms': atoms, 'bonds': bonds, 'ghost': ghost, 'steroid': k in mm.STEROIDS and k != 'finasteride'}
        print(k, len(atoms), 'atoms', 'new', len(new_a), len(new_b), 'fit %.2f A' % rms if rms else '')
    json.dump(data, open(out, 'w'))

if __name__ == '__main__': main(sys.argv[1])
