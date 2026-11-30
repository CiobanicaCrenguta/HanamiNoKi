import sys,json,random,time
sys.path.insert(0,'analysis')
from puzzles import *
random.seed(5)
rows=[]
t0=time.time()
for sh in SHAPES:
    for i in range(int(sys.argv[1])):
        seed=random.getrandbits(32); p=generate(SHAPES[sh],seed); rotn,need,par=scramble(p,'zen')
        tc=Counter()
        for c in p['cells']:
            m=p['mask'][c]; k=bin(m).count('1'); tc[{1:'end',2:'straight' if m in (5,10) else 'corner',3:'tee',4:'cross'}[k]]+=1
        s=solve(p)
        rows.append(dict(shape=sh,seed=seed,cells=len(p['cells']),par=par,**tc,**s))
print('secs',round(time.time()-t0,1),file=sys.stderr)
json.dump(rows,open('analysis/stats.json','w'))
