# Builds src/figure/{female,male}.bin and meta.json: adult, clothed figures in a relaxed pose.
# Source: the CC0 MakeHuman (MPFB) data inside the `anny` 0.6.2 package. See docs/FIGURES.md.
# Run: python3 scripts/figures/build.py <unpacked anny wheel>
import numpy as np, json, gzip, os, sys
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../src/figure/');META={}
D=sys.argv[1]+'/anny/data/mpfb2'; T=D+'/targets/macrodetails/'
V=[];F={};g=None
for l in open(D+'/3dobjs/base.obj'):
    if l.startswith('v '):V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '):g=l.split()[1]
    elif l.startswith('f '):F.setdefault(g,[]).append([int(x.split('/')[0])-1 for x in l.split()[1:]])
V=np.array(V);N=len(V)
def target(n):
    d=np.zeros((N,3))
    for l in gzip.open(T+n+'.target.gz','rt'):
        p=l.split()
        if len(p)==4 and p[0][0]!='#':d[int(p[0])]=[float(x) for x in p[1:]]
    return d
def tri(x):lo=max(0,1-2*x);hi=max(0,2*x-1);return dict(min=lo,max=hi,average=1-lo-hi)
rig=json.load(open(D+'/rigs/standard/rig.default.json'));rig=rig.get('bones',rig)
wj=json.load(open(D+'/rigs/standard/weights.default.json'))['weights']
W={b:np.zeros(N) for b in wj}
for b,x in wj.items():
    for i,w in x:W[b][i]=w
tot=sum(W.values());tot[tot==0]=1
cubes={k:sorted({i for f in v for i in f}) for k,v in F.items() if k.startswith('joint')}
def joint(P,n):return P[cubes[n]].mean(0)
kids={}
for b,x in rig.items():kids.setdefault(x.get('parent') or '',[]).append(b)
def under(b):return [b]+[y for k in kids.get(b,[]) for y in under(k)]
def pose(P):
    P=P.copy()
    for s,sg in (('L',-1),('R',1)):
        c='l' if s=='L' else 'r'
        for b,deg in (('upperarm01.'+s,25),('lowerarm01.'+s,5),('upperleg01.'+s,4.6),('foot.'+s,-3.8)):
            j=joint(P,f'joint-{c}-'+{'upperarm01':'shoulder','lowerarm01':'elbow','upperleg01':'upper-leg','foot':'ankle'}[b[:-2]])
            w=(sum(W[k] for k in under(b))/tot)[:,None]
            # Blend the angle, not the positions, so the shoulder keeps its volume.
            a=np.radians(deg*sg)*w[:,0];q=P-j;cs,sn=np.cos(a),np.sin(a)
            P=np.stack([q[:,0]*cs-q[:,1]*sn,q[:,0]*sn+q[:,1]*cs,q[:,2]],1)+j
    return P
def smooth(P,idx,nb,n):
    P=P.copy()
    for _ in range(n):P[idx]=.5*P[idx]+.5*np.array([P[nb[i]].mean(0) for i in idx])
    return P
GOALS={'balanced':(.42,.6),'lean':(.72,.52),'athletic':(.88,.68),'muscular':(1,.79),'bulky':(.92,.98)}
CUP=.5  # A moderate, natural adult bust for the female figure, the same setting in every direction.
def shape(sex,m,w):
    P=V.copy()
    for r in('african','asian','caucasian'):P+=target(f'{r}-{sex}-young')/3
    for mk,mv in tri(m).items():
        for wk,wv in tri(w).items():
            if mv*wv>0:P+=mv*wv*target(f'universal-{sex}-young-{mk}muscle-{wk}weight')
            if mv*wv>0 and sex=='female':P+=CUP*mv*wv*target(f'../breast/female-young-{mk}muscle-{wk}weight-maxcup-averagefirmness')
    return pose(P)
def normals(P,t):
    n=np.zeros_like(P);fn=np.cross(P[t[:,1]]-P[t[:,0]],P[t[:,2]]-P[t[:,0]])
    for k in range(3):np.add.at(n,t[:,k],fn)
    return n/np.maximum(np.linalg.norm(n,axis=1),1e-9)[:,None]
tris=lambda fs:np.array([t for f in fs for t in ([f[0],f[1],f[2]],[f[0],f[2],f[3]])])
def ringnb(fs):
    e={}
    for f in fs:
        for a,b in zip(f,f[1:]+f[:1]):e.setdefault(a,set()).add(b);e.setdefault(b,set()).add(a)
    return {k:list(v) for k,v in e.items()}
NBB=ringnb(F['body']);NBT=ringnb(F['helper-tights'])
FEM=shape('female',.42,.6);BV=np.array(sorted(NBB));TV=np.array(sorted(NBT));PLAIN={'female':[],'male':[]}
shy=joint(FEM,'joint-l-shoulder')[1]
for side in(1,-1):
    c=BV[(FEM[BV,0]*side>.3)&(FEM[BV,0]*side<1.6)&(FEM[BV,1]<shy-.8)&(FEM[BV,1]>shy-3)];apex=FEM[c[FEM[c,2].argmax()]]
    for sex,rb,rt,n in(('female',.3,.42,16),('male',.42,.55,60)):
        PLAIN[sex]+=[(vs[np.linalg.norm(FEM[vs]-apex,axis=1)<r],nb,n) for vs,nb,r in((BV,NBB,rb),(TV,NBT,rt))]
def plain(P,sex):
    for idx,nb,n in PLAIN[sex]:P=smooth(P,idx,nb,n)
    return P
armW=sum(W[b] for s in'LR' for b in under('upperarm01.'+s))/tot
for sex in('female','male'):
    S={k:plain(shape(sex,*v),sex) for k,v in GOALS.items()}
    B=S['balanced'];J=lambda n:joint(B,n)
    hip=J('joint-l-upper-leg')[1]
    knee=J('joint-l-knee')[1];sh=J('joint-l-shoulder')[1];neck=J('joint-neck')[1]
    # Clothing: the helper body suit without arms. The app cuts hems and straps with smooth curves.
    cloth=[f for f in F['helper-tights'] if armW[f].mean()<.75 and B[f].mean(0)[1]>knee-.2]
    ci=sorted({i for f in cloth for i in f});nb={i:set() for i in ci}
    for f in cloth:
        for a,b in zip(f,f[1:]+f[:1]):nb[a].add(b);nb[b].add(a)
    nb={k:list(v) for k,v in nb.items()}
    body=F['body']+F['helper-l-eye']+F['helper-r-eye'];bi=sorted({i for f in body for i in f})
    use=bi+ci;mp={o:n for n,o in enumerate(use)};nbv=len(bi)
    BT=np.vectorize(mp.get)(tris(body)).astype(np.uint16);CT=np.vectorize(mp.get)(tris(cloth)).astype(np.uint16)
    sx_=abs(J('joint-l-shoulder')[0]);R0=B[bi];ax=np.abs(R0[:,0]);yy=R0[:,1];hem=knee+(hip-knee)*.48
    fz=J('joint-l-shoulder')[2]-.12
    drop=np.where(R0[:,2]>fz,.55,-.05);nl=sh-drop+(ax/(sx_*.43))**4*.9
    up=np.clip((yy-(sh-1.05))/1.45,0,1);edge=np.where(yy>sh-1.05,(sx_+.2)*(1-np.sqrt(up))+sx_*.66*np.sqrt(up),99)
    inside=np.minimum(np.minimum(yy-hem,nl-yy),edge-ax);sel=(inside>-.05)&(armW[bi]<.6);cov=np.array(bi)[sel];fade=np.clip((inside[sel]+.05)/.12,0,1)
    out={};bt_=tris(F['body'])
    for k,P in S.items():
        Q=smooth(P,np.array(ci),nb,3);n=normals(Q,tris(cloth));Q[ci]+=n[ci]*.11
        cn=normals(Q,tris(cloth));cq=Q[ci];cnn=cn[ci];Q[bi]=P[bi]
        for _ in range(3):
            q=Q[cov];near=np.concatenate([((q[i:i+400,None]-cq[None])**2).sum(2).argmin(1) for i in range(0,len(q),400)])
            d=((q-cq[near])*cnn[near]).sum(1);mv=np.maximum(d+.07,0)*fade;Q[cov]-=mv[:,None]*cnn[near]
        d=((Q[cov]-cq[near])*cnn[near]).sum(1);assert not ((d>-.02)&(fade>=1)).any(),'skin shows through the clothing'
        foot=P[bi][:,1].min();X=Q[use]*.1;X[:,1]-=foot*.1;zm=X[:nbv,2].mean();zoff_=zm if k=='balanced' else zoff_;X[:,2]-=zm;out[k]=X
        h=X[:nbv,1].max();kg=abs(np.einsum('ij,ij->i',P[bt_[:,0]],np.cross(P[bt_[:,1]],P[bt_[:,2]])).sum()/6)*1.01;print(sex,k,'BMI about %.1f'%(kg/h**2))
    # Muscle regions for the highlight.
    P=B;n=normals(P,tris(F['body']));y=P[:,1];x=np.abs(P[:,0]);R=np.zeros(N,np.uint8)
    sx=abs(J('joint-l-shoulder')[0]);torso=(armW<.5)&(y<neck+.1)&(y>hip-.2)
    head=sum(W[b] for b in under('neck01'))/tot;torso&=head<.4
    front=n[:,2]>-.05
    chest=torso&front&(y>sh-2.1)&(y<sh+.1);R[chest]=1
    R[torso&~front&(y>hip+1.2)]=2
    R[torso&front&(y<=sh-2.1)&(y>hip+.3)]=5
    delt=(y>sh-1.0)&(y<sh+.9)&(x>sx*.86)&(x<sx+1.05);R[delt&(head<.2)]=3
    fore=sum(W[b] for s in'LR' for b in under('wrist.'+s))/tot
    R[(armW>.5)&~delt&(fore<.5)]=4
    R[(~front)&(y<hip+1.0)&(y>hip-.95)&(armW<.3)]=6
    legs=sum(W[b] for s in'LR' for b in under('upperleg01.'+s))/tot;feet=sum(W[b] for s in'LR' for b in under('foot.'+s))/tot
    R[(legs>.5)&(feet<.4)&(R!=6)&(y<hip-.1)]=7
    eb={}
    for f in F['body']:
        for a_,b_ in zip(f,f[1:]+f[:1]):eb.setdefault(a_,set()).add(b_);eb.setdefault(b_,set()).add(a_)
    nbv_=len(F_body:=sorted(eb));M=np.zeros((N,7));
    for r in range(7):M[:,r]=(R==r+1)
    A=[np.array(sorted(eb[i])) for i in F_body]
    for _ in range(18):M[F_body]=.4*M[F_body]+.6*np.array([M[a_].mean(0) for a_ in A])
    from_=np.array(F_body);pb=B[from_]
    for i in ci:M[i]=M[from_[((pb-B[i])**2).sum(1).argmin()]]
    reg=np.round(np.clip(M[use],0,1)*15).astype(np.uint8).T
    sc=1e-4;base=np.round(out['balanced']/sc).astype('<i2');blob=base.tobytes()
    for k in list(GOALS)[1:]:blob+=(np.round(out[k]/sc).astype('<i2')-base).T.tobytes()
    ft=B[bi][:,1].min();jy=lambda n:float((J(n)[1]-ft)*.1)
    head_={'verts':len(use),'bodyVerts':nbv,'bodyIndex':int(BT.size),'clothIndex':int(CT.size),'scale':sc,'shapes':list(GOALS),'shoulder':[abs(float(J('joint-l-shoulder')[0]))*.1,jy('joint-l-shoulder')],'frontZ':float(J('joint-l-shoulder')[2]*.1-zoff_-.012),'hip':jy('joint-l-upper-leg'),'knee':jy('joint-l-knee')}
    raw=BT.tobytes()+CT.tobytes()+blob+reg.tobytes()
    open(OUT+sex+'.bin','wb').write(gzip.compress(raw,9,mtime=0))
    META[sex]={k:[round(x,5) for x in v] if k=='shoulder' else round(v,5) if isinstance(v,float) else v for k,v in head_.items()}
json.dump(META,open(OUT+'meta.json','w'),indent=1)
