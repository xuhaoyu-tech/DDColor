"""Assemble a silent 30 second research reel from the same 450 frames."""
from pathlib import Path
import sys, os
import cv2, numpy as np
from PIL import Image,ImageDraw,ImageFont
from pack import encode, sample, VID, SCENES, FPS, N

W,H = 1280,720
NAMES=['林间鹦鹉','风中花瓣','城市列车','热气球','山间湖泊','威尼斯之夜']
ZH=os.getenv('DD_FONT','C:/Windows/Fonts/msyhbd.ttc')
EN=os.getenv('DD_LATIN','C:/Windows/Fonts/segoeuib.ttf')
def font(size,zh=False): return ImageFont.truetype(ZH if zh else EN,size)
def overlay(idx,title,which):
    layer=Image.new('RGBA',(W,H))
    d=ImageDraw.Draw(layer)
    # Keep the full picture and make the captions readable on both light and dark scenes.
    for y in range(145):
        a=int(155*(1-y/145)**1.8)
        d.line((0,y,W,y),(11,15,25,a))
        d.line((0,H-1-y,W,H-1-y),(11,15,25,int(a*1.22)))
    for i,c in enumerate(('#50d3ee','#ab84fe','#ff7794','#ffb954')):
        d.rounded_rectangle((40+i*8,36-(i%2)*5,45+i*8,55-(i%2)*5),3,fill=c)
    d.text((81,44),'DDColor',anchor='lm',font=font(29),fill='white')
    d.text((1238,44),'0%s   /   06'%(idx+1),anchor='rm',font=font(19),fill='white')
    d.text((42,658),title,anchor='lm',font=font(28,True),fill='white')
    d.text((43,693),'DDCOLOR-TINY     /     FRAME-BY-FRAME',anchor='lb',font=font(13),fill=(255,255,255,213))
    def badge(x,t):
        w=int(d.textlength(t,font=font(18,True)))+32
        d.rounded_rectangle((x-w/2,90,x+w/2,131),21,fill=(14,19,32,157))
        d.text((x,109),t,font=font(18,True),anchor='mm',fill='white')
    if which in (0,1):badge(113,'灰度输入')
    if which in (1,2):badge(1167,'模型上色')
    if which in (3,4):badge(113,'模型上色')
    if which in (3,4):badge(1167,'实拍原色')
    raw=np.asarray(layer)
    alpha=raw[:,:,3:]/255.
    return (raw[:,:,2::-1]*alpha).astype('float32'),(1-alpha).astype('float32')

def ease(t):
    t=max(0,min(1,t))
    return (3-2*t)*t*t

def main():
    cv2.setNumThreads(2)
    final=VID/'DDColor-Showcase.mp4'
    writer=encode(final,W,H,2*FPS,19)
    try:
        for idx,k in enumerate(SCENES):
            layers=[overlay(idx,NAMES[idx],i) for i in range(5)]
            for j,(gray,model,ref) in enumerate(sample(k)):
                for half in (0,1):
                    t=(j+half*.5)/FPS
                    if t<3:
                        x=round(W*(1-ease((t-.45)/1.5)))
                        frame=np.concatenate((gray[:,:x],model[:,x:]),axis=1)
                        lab=0 if x>W-200 else (1 if x>195 else 2)
                    else:
                        x=round(W*(1-.5*ease((t-3)/.86)))
                        frame=np.concatenate((model[:,:x],ref[:,x:]),axis=1)
                        lab=2 if x>W-190 else 3
                    if 0<x<W: cv2.line(frame,(x,0),(x,H),(255,255,255),3)
                    fg,transmission=layers[lab]
                    f=(frame*transmission+fg).astype('uint8')
                    p=(idx*N+j+half/2+0.5)/(len(SCENES)*N)
                    cv2.line(f,(0,H-2),(round(p*W),H-2),(254,240,218),3)
                    writer.send(f.tobytes())
            print(k,flush=True)
    finally:
        writer.close()
    print('video MB',round(final.stat().st_size/1e6,2))
if __name__=='__main__':main()
