import json,statistics as st
from collections import defaultdict
R=json.load(open('analysis/stats.json'))
g=defaultdict(list)
for r in R: g[r['shape']].append(r)
print(f"{'shape':8} {'n':>5} {'cells':>5} {'par mean±sd':>12} {'local%':>6} {'open':>5} {'trial%':>6} {'search%':>7} {'unique%':>7} {'tee':>4} {'cross':>5} {'kills':>5}")
for sh,L in g.items():
    m=lambda k:st.mean(r.get(k,0) for r in L)
    pc=lambda f:100*sum(1 for r in L if f(r))/len(L)
    print(f"{sh:8} {len(L):5} {m('cells'):5.0f} {m('par'):6.1f}±{st.pstdev([r['par'] for r in L]):4.1f} {pc(lambda r:r['open_after_local']==0):6.0f} {m('open_after_local'):5.1f} {pc(lambda r:r['open_after_trials']==0):6.0f} {pc(lambda r:r['search_nodes']>1):7.1f} {pc(lambda r:r['solutions']==1):7.0f} {m('tee'):4.1f} {m('cross'):5.2f} {m('trial_kills'):5.1f}")
print('solutions==0 (should never happen):',sum(r['solutions']==0 for r in R),'of',len(R))
