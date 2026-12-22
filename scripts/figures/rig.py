# Builds src/demo3d/{female,male}.bin and rig.json: the moving figure for the exercise demonstrations.
# Source: the same CC0 MakeHuman (MPFB) data as build.py. See docs/FIGURES.md.
# Run: python3 -I scripts/figures/rig.py <unpacked anny wheel>, then fit.ts.
import numpy as np, json, gzip, os, sys
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../src/demo3d/')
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
def shape(sex,m,w,posed=True):
    P=V.copy()
    for r in('african','asian','caucasian'):P+=target(f'{r}-{sex}-young')/3
    for mk,mv in tri(m).items():
        for wk,wv in tri(w).items():
            if mv*wv>0:P+=mv*wv*target(f'universal-{sex}-young-{mk}muscle-{wk}weight')
            if mv*wv>0 and sex=='female':P+=CUP*mv*wv*target(f'../breast/female-young-{mk}muscle-{wk}weight-maxcup-averagefirmness')
    return pose(P) if posed else P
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
def strat(P,x):
    if x['strategy']=='CUBE':return P[cubes[x['cube_name']]].mean(0)
    if x['strategy']=='MEAN':return P[x['vertex_indices']].mean(0)
    if x['strategy']=='VERTEX':return P[x.get('vertex_index',x.get('vertex_indices',[0])[0] if x.get('vertex_indices') else 0)]
    raise Exception(x)
BONES=['root','spine05','spine04','spine03','spine02','spine01','neck','head']
for s in'LR':
    BONES+=[b+'.'+s for b in ['clavicle','shoulder01','upperarm01','upperarm02','lowerarm01','lowerarm02','wrist']]
    BONES+=[f'finger{f}-{k}.{s}' for f in range(1,6) for k in range(1,4)]
    BONES+=[b+'.'+s for b in ['upperleg01','upperleg02','lowerleg01','lowerleg02','foot','toes']]
BI={b:i for i,b in enumerate(BONES)}
def reduce(b):
    s=b[-2:] if b[-2:] in('.L','.R') else ''
    n=b[:-2] if s else b
    if b in BI:return b
    if n=='pelvis':return 'root'
    if n=='breast':return 'spine02'
    if n.startswith('neck'):return 'neck'
    if n.startswith('metacarpal'):return 'wrist'+s
    if n.startswith('toe'):return 'toes'+s
    return 'head'
WR=np.zeros((N,len(BONES)))
for b,w in W.items():WR[:,BI[reduce(b)]]+=w
ZONES=['quads','hamstrings','glutes','calves','adductors','chest','abs','obliques','lats','upperBack','lowerBack','traps','frontDelts','sideDelts','rearDelts','biceps','brachialis','triceps','forearms']
sst=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def band(x,a,b,s):return sst(a-s,a+s,x)*(1-sst(b-s,b+s,x))
META={}
for sex in('female','male'):
    P0=plain(shape(sex,.88,.68,False),sex)      # rest position of the skeleton
    B=plain(shape(sex,.88,.68),sex)             # arms down: used only to cut the clothes
    J=lambda n:joint(B,n);J0=lambda n:joint(P0,n)
    hip=J('joint-l-upper-leg')[1];knee=J('joint-l-knee')[1];sh=J('joint-l-shoulder')[1]
    cloth=[f for f in F['helper-tights'] if armW[f].mean()<.75 and B[f].mean(0)[1]>knee-.2]
    ci=sorted({i for f in cloth for i in f});nb=ringnb(cloth)
    body=F['body']+F['helper-l-eye']+F['helper-r-eye'];bi=sorted({i for f in body for i in f})
    use=bi+ci;mp={o:n for n,o in enumerate(use)};nbv=len(bi)
    BT=np.vectorize(mp.get)(tris(body)).astype(np.uint16);CT=np.vectorize(mp.get)(tris(cloth)).astype(np.uint16)
    sx_=abs(J('joint-l-shoulder')[0]);R0=B[bi];ax=np.abs(R0[:,0]);yy=R0[:,1];hem=knee+(hip-knee)*.48
    fz=J('joint-l-shoulder')[2]-.12
    drop=np.where(R0[:,2]>fz,.55,-.05);nl=sh-drop+(ax/(sx_*.43))**4*.9
    up=np.clip((yy-(sh-1.05))/1.45,0,1);edge=np.where(yy>sh-1.05,(sx_+.2)*(1-np.sqrt(up))+sx_*.66*np.sqrt(up),99)
    inside=np.minimum(np.minimum(yy-hem,nl-yy),edge-ax);sel=(inside>-.05)&(armW[bi]<.6);cov=np.array(bi)[sel];fade=np.clip((inside[sel]+.05)/.12,0,1)
    def dress(P):
        Q=smooth(P,np.array(ci),nb,3);n=normals(Q,tris(cloth));Q[ci]+=n[ci]*.11
        cn=normals(Q,tris(cloth))[ci];cq=Q[ci];Q[bi]=P[bi]
        for _ in range(3):
            q=Q[cov];near=np.concatenate([((q[i:i+400,None]-cq[None])**2).sum(2).argmin(1) for i in range(0,len(q),400)])
            d=((q-cq[near])*cn[near]).sum(1);Q[cov]-=(np.maximum(d+.07,0)*fade)[:,None]*cn[near]
        return Q
    Q0=dress(P0);QB=dress(B)
    # ---- muscles, painted on the rest position
    n=normals(P0,tris(F['body']));Z={z:np.zeros(N) for z in ZONES}
    ay=P0[:,1];axx=np.abs(P0[:,0]);z=P0[:,2]
    wsum=lambda *bs:sum(W[b] for b in bs)/tot
    for s,sg in(('L',1),('R',-1)):
        c=s.lower();side=(P0[:,0]*sg>0)
        def limb(a,b,front):
            u=b-a;L=np.linalg.norm(u);u=u/L;front=front-u*(front@u);front/=np.linalg.norm(front);lat=np.cross(u,front);lat=lat if lat[0]*sg>0 or abs(lat[0])<.3 and lat[1]>0 else -lat
            q=P0-a;t=q@u/L;q=q-np.outer(q@u,u);return t,np.degrees(np.arctan2(q@lat,q@front)),L
        H,K,A=(J0(f'joint-{c}-{x}') for x in('upper-leg','knee','ankle'))
        S_,E,Wr=(J0(f'joint-{c}-{x}') for x in('shoulder','elbow','hand'))
        legw=sum(W[b] for b in under('upperleg01.'+s))/tot
        t,a,_=limb(H,K,np.array([0,0,1.]));am=np.mod(a,360)
        th=side*(sst(.25,.6,legw))
        Z['quads']+=th*band(a,-52,98,9)*band(t,.1,.97,.05)*(t<1.02)
        Z['hamstrings']+=th*band(am,112,232,9)*band(t,.3,.98,.05)
        Z['adductors']+=side*sst(.15,.45,legw)*band(am,238,304,9)*band(t,.06,.68,.07)
        t2,a2,_=limb(K,A,np.array([0,0,1.]));am2=np.mod(a2,360)
        Z['calves']+=side*sst(.5,.8,sum(W[b] for b in('lowerleg01.'+s,'lowerleg02.'+s))/tot)*band(am2,88,275,10)*band(t2,.04,.62,.07)
        gl=(P0-(H+np.array([sg*.02,.25,-.6])));Z['glutes']+=side*sst(.05,.35,-n[:,2]+.25)*(1-sst(.85,1.1,np.sqrt((gl[:,0]/1.12)**2+(gl[:,1]/1.15)**2)))*(z<H[2]+.35)
        # arm: "front" is the side the forearm bends towards
        fr=np.array([0,0,1.])
        t,a,L=limb(S_,E,fr);aw=sst(.35,.7,sum(W[b] for b in under('upperarm01.'+s))/tot);sw=sst(.12,.45,sum(W[b] for b in under('shoulder01.'+s))/tot)
        cap=side*sw*(1-sst(.38,.5,t+np.abs(a-85)*.0012))*sst(-.42,-.2,t)
        Z['frontDelts']+=cap*band(a,-30,48,9);Z['sideDelts']+=cap*band(a,48,118,9);Z['rearDelts']+=cap*band(np.mod(a,360),118,205,9)
        um=side*aw*(sum(W[b] for b in under('lowerarm01.'+s))/tot<.6)
        low=sst(.4,.52,t+np.cos(np.radians(a-85))*-.03)
        Z['biceps']+=um*band(a,-62,42,8)*band(t,.42,.95,.04)
        Z['brachialis']+=um*band(a,42,84,7)*band(t,.6,.98,.05)
        Z['triceps']+=um*band(np.mod(a,360),92,285,9)*band(t,.3,.93,.06)*(1-np.clip(Z['rearDelts'],0,1))
        t3,a3,_=limb(E,Wr,fr);Z['forearms']+=side*sst(.4,.7,sum(W[b] for b in('lowerarm01.'+s,'lowerarm02.'+s))/tot)*band(t3,.03,.72,.08)
    S_=J0('joint-l-shoulder');H=J0('joint-l-upper-leg');shy=S_[1];hy=H[1];sx=abs(S_[0]);nk=J0('joint-neck')[1]
    neckw=wsum(*under('neck01'));trunk=(1-sst(.3,.6,armW))*(1-sst(.5,.8,neckw));front=sst(-.1,.25,n[:,2]);backm=sst(-.1,.25,-n[:,2]);
    top=shy+.28-axx*.12;bot=shy-1.45+.32*np.clip(axx/1.3-.55,0,1)
    Z['chest']=trunk*front*band(ay,bot,top,.1)*sst(.03,.12,axx)*(1-sst(sx*.93,sx*1.12,axx))*(1-np.clip(Z['frontDelts'],0,1))
    absx=.78
    Z['abs']=trunk*front*(1-sst(absx-.08,absx+.08,axx))*band(ay,hy+.35,shy-1.62,.12)
    rib=shy-2.0-(axx-.8)*.2
    Z['obliques']=trunk*sst(absx-.02,absx+.14,axx)*band(ay,hy+1.0,rib,.14)*sst(-.55,-.3,n[:,2])
    ctr=.16+1.05*np.clip((ay-(hy+1.35))/1.5,0,1)
    Z['lats']=trunk*sst(-.35,.1,-n[:,2]+.12)*band(ay,hy+1.35+np.clip(axx-.3,0,2)*.25,shy-.95,.14)*sst(ctr-.1,ctr+.12,axx)
    Z['upperBack']=trunk*backm*band(ay,shy-1.75,shy+.12,.12)*(1-sst(1.12-.1,1.12+.12,axx+np.clip(shy-.9-ay,0,1)*.55))*sst(.02,.09,axx)
    Z['lowerBack']=trunk*backm*band(ay,hy+.95,shy-2.0,.14)*sst(.03,.1,axx)*(1-sst(.42,.6,axx))
    ty=shy+.12
    Z['traps']=(1-sst(.3,.6,armW))*(1-sst(.75,.95,neckw))*sst(-.35,.05,-n[:,2]+np.clip(n[:,1],0,1)*.6-.05)*band(ay,ty,nk+.75,.12)*(1-sst(1.15,1.4,axx))
    A_=[np.array(NBB[i]) for i in BV];M=np.stack([np.clip(Z[k],0,1) for k in ZONES],1)
    for _ in range(3):M[BV]=.5*M[BV]+.5*np.array([M[a].mean(0) for a in A_])
    pb=P0[BV]
    for i in ci:M[i]=M[BV[((pb-P0[i])**2).sum(1).argmin()]]
    for _ in range(3):M[ci]=.5*M[ci]+.5*np.array([M[nb[i]].mean(0) for i in ci])
    mu=np.round(np.clip(M[use],0,1)*31).astype(np.uint8).T
    print(sex,{k:int((mu[i]>15).sum()) for i,k in enumerate(ZONES)})
    # ---- skin weights: clothing copies the nearest skin, so both bend together
    WW=WR.copy()
    for i in ci:
        near=np.argsort(((pb-P0[i])**2).sum(1))[:6];WW[i]=WR[BV[near]].mean(0)
    for _ in range(4):WW[ci]=.5*WW[ci]+.5*np.array([WW[nb[i]].mean(0) for i in ci])
    for i in bi:
        if WW[i].sum()<.01:WW[i,BI['head']]=1
    w=WW[use];idx=np.argsort(-w,1)[:,:4];ww=np.take_along_axis(w,idx,1);ww/=ww.sum(1,keepdims=True)
    q=np.round(ww*255).astype(int);q[:,0]+=255-q.sum(1)
    k=.1*(1.73/1.59 if sex=='female' else 1);ft=P0[bi][:,1].min();zm=Q0[bi][:,2].mean()
    X=(Q0[use]-[0,ft,zm])*k;rel=(QB[use]-[0,B[bi][:,1].min(),QB[bi][:,2].mean()])*k
    heads=[]
    for b in BONES:
        src={'neck':'neck01','toes.L':'toe2-1.L','toes.R':'toe2-1.R'}.get(b,b)
        heads.append(((strat(P0,rig[src]['head'])-[0,ft,zm])*k).round(5).tolist())
    tip=lambda b:((strat(P0,rig[b]['tail'])-[0,ft,zm])*k).round(5).tolist()
    kb=lambda y:round(float((y-B[bi][:,1].min())*k),5)
    META[sex]={'verts':len(use),'bodyVerts':nbv,'bodyIndex':int(BT.size),'clothIndex':int(CT.size),'scale':1e-4,'bones':BONES,'heads':heads,'tips':{'head':tip('head'),'fingers.L':tip('finger3-3.L'),'toe.L':tip('toe2-3.L')},'zones':ZONES,
      'cut':{'shoulder':[round(float(sx_*k),5),kb(sh)],'frontZ':round(float((J('joint-l-shoulder')[2]-QB[bi][:,2].mean())*k-.012),5),'hip':kb(hip),'knee':kb(knee)}}
    raw=BT.tobytes()+CT.tobytes()+np.round(X/1e-4).astype('<i2').tobytes()+np.round(rel/1e-4).astype('<i2').tobytes()+idx.astype(np.uint8).tobytes()+q.astype(np.uint8).tobytes()+mu.tobytes()
    open(OUT+sex+'.bin','wb').write(gzip.compress(raw,9,mtime=0));print(len(raw)//1024,'KB gz',len(gzip.compress(raw,9))//1024)
json.dump(META,open(OUT+'rig.json','w'),separators=(',',':'))
m=META['male'];h=dict(zip(BONES,m['heads']))
for b in['root','spine05','spine01','neck','head','clavicle.L','shoulder01.L','upperarm01.L','upperarm02.L','lowerarm01.L','wrist.L','finger1-1.L','finger2-1.L','finger3-1.L','finger5-1.L','finger3-2.L','upperleg01.L','lowerleg01.L','foot.L','toes.L']:print(b,h[b])
print(m['tips'],m['cut'])
