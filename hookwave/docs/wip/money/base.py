import sys;from opt import *
def f(a):
    sk,i=a;MG.clear();MG.update({5});return one14((sk,i,{'six':CF['AB'][1]}))
if __name__=='__main__':
    with Pool(4) as Q:
        for sk in('普通',):line(sk,Q.map(f,[(sk,i) for i in range(20)],1))
