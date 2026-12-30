"""Encode synchronized video, poster frames and real decoder responses. See README."""
from pathlib import Path
import os, sys, csv, json, time
import numpy as np
import cv2, imageio_ffmpeg as ff
from infer import N,FPS,DATA,SCENES,source_frames,remove_color

WEB=Path(os.environ.get('DD_WEB',str(Path(__file__).resolve().parent.parent/'dist')))
IMG=WEB/'img'
VID=WEB/'media'
for d in [IMG,VID]: d.mkdir(exist_ok=True,parents=True)
WIDTH,HEIGHT = 1024,576

def encode(target,w,h,fps,crf):
    writer=ff.write_frames(str(target),(w,h),pix_fmt_in='bgr24',fps=fps,
          codec='libx264',quality=None,macro_block_size=2,
          output_params=['-crf',str(crf),'-preset','fast','-g',str(fps),'-threads','3','-movflags','+faststart'])
    writer.send(None)
    return writer

def write(name,bgr,quality=88):
    ok,buffer=cv2.imencode('.webp',bgr,[cv2.IMWRITE_WEBP_QUALITY,quality])
    assert ok
    (IMG/f'{name}.webp').write_bytes(buffer.tobytes())

def sample(k):
    for j,src in enumerate(source_frames(k)):
        bgr=cv2.imread(str(DATA/k/f'{j:03d}.png'))
        assert bgr is not None
        yield remove_color(src),bgr,src

def diagnostic(k):
    # A sigmoid on the query/feature dot product follows the paper's Sec. 4.4.
    # Rank by spatial variation after smoothing. Select diverse channels on this frame only.
    raw=np.load(DATA/k/'queries.npy')
    masks=1/(1+np.exp(-np.clip(raw,-40,40)))
    small=np.array([cv2.resize(a,(20,20),interpolation=cv2.INTER_AREA) for a in masks]).reshape(len(raw),-1)
    V=small.std(1)
    corr=np.abs(np.corrcoef(small))
    picks=[]
    for j in range(4):
        scores=V if not picks else V*(1-corr[picks].max(axis=0)**2)
        picks.append(int(scores.argmax()))
    colors=np.array([[62,57,157],[50,137,236],[80,230,212],[255,219,78],[241,66,86]],np.float32)
    lut=np.array([np.interp(np.linspace(0,4,256),np.arange(5),c) for c in colors.T]).T.astype('uint8')[:,::-1]
    def expand(a): return cv2.resize(a,(672,378),interpolation=cv2.INTER_LINEAR)
    for j,q in enumerate(picks):
        values=(expand(masks[q])*255).round().astype('uint8')
        write(f'{k}-q{j}',lut[values],91)
    pixel=expand(np.load(DATA/k/'pixel.npy'))
    lo,hi=np.percentile(pixel,[1,99])
    values=np.clip((pixel-lo)/(hi-lo),0,1)**.68
    pixel_rgb=np.stack([42+values*210, 29+values*211, 30+values*178],axis=-1)
    write(k+'-pixel',pixel_rgb.round().astype('uint8'))
    return picks

def make(k,overwrite=True):
    dest=VID/f'{k}.mp4'
    if overwrite or not dest.exists():
        start=time.perf_counter()
        stream=encode(dest,WIDTH,HEIGHT*3,FPS,20 if k!='city' else 22)
        try:
            for j,triple in enumerate(sample(k)):
                if j==0:
                    for label,img in zip(('gray','model','ref'),triple):
                        write(k+'-'+label,img,91 if k=='parrots' else 85)
                    write(k+'-thumb',cv2.resize(triple[1],(352,198),interpolation=cv2.INTER_AREA))
                pack=np.vstack([cv2.resize(a,(WIDTH,HEIGHT),interpolation=cv2.INTER_AREA) for a in triple])
                stream.send(pack.tobytes())
        finally:
            stream.close()
        test=cv2.VideoCapture(os.path.relpath(dest))
        assert test.get(cv2.CAP_PROP_FRAME_COUNT)==N
        test.release()
        print(k,'video',round(dest.stat().st_size/1e6,2),'MB',round(time.perf_counter()-start,1),'s',flush=True)
    picks=diagnostic(k)
    rows=json.loads((DATA/k/'stats.json').read_text(encoding='utf-8'))
    assert len(rows)==N
    vals={s:round(float(np.mean([r[s] for r in rows if s in r])),8) for s in rows[-1] if s!='frame'}
    print(k,picks,vals,flush=True)
    return dict(queries=picks,**vals)

def main():
    cv2.setNumThreads(2)
    args = sys.argv[1:]
    subset = [k for k in SCENES if k in args] or list(SCENES)
    data={}
    for k in subset:
        data[k]=make(k,'--replace' in args)
    if len(data)==len(SCENES):
        (WEB/'measurements.js').write_text('window.MEASURED = '+json.dumps(data,indent=2)+';\n',encoding='utf-8')
        with (WEB/'per-frame.csv').open('w',newline='',encoding='utf-8') as f:
            w=csv.writer(f)
            w.writerow(['clip','mixkit_id','sample','time_s','gray_CIE76','DDColor_CIE76','original_delta_ab','DDColor_delta_ab'])
            for k,(number,t) in SCENES.items():
                for row in json.loads((DATA/k/'stats.json').read_text(encoding='utf-8')):
                    w.writerow([k,number,row['frame'],round(row['frame']/FPS,5),row['gray'],row['model'],row.get('refStep',''),row.get('modelStep','')])

if __name__=='__main__':
    main()
