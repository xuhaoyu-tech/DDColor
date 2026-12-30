"""Recreate the DDColor experiment. Run from the data directory, not the web root."""
from pathlib import Path
import sys, time, json, hashlib
sys.path.insert(0,str(Path(__file__).resolve().parent / 'upstream'))
import cv2
import numpy as np
import torch
from ddcolor import DDColor, ColorizationPipeline, build_ddcolor_model

# (Mixkit ID, starting time in seconds)
SCENES = dict(parrots=(4649, 0.2), bloom=(2562, 0.5), city=(40791, 1.0),
              balloon=(4056, 0), lake=(39719, 3.0), venice=(4691, 1.0))
FPS, DURATION = 15, 5
N = FPS * DURATION
DATA = Path('frames')
MODEL = Path('ddcolor_paper_tiny.pth')
SHA = '81dd643904f4664c3718513e3320ae3db0c567f0d3e18398606659adee7bfc17'

def to_lab(bgr):
    return cv2.cvtColor(bgr.astype(np.float32) / 255, cv2.COLOR_BGR2Lab)

def remove_color(bgr):
    neutral = to_lab(bgr)
    neutral[:,:,1:] = 0
    return (cv2.cvtColor(neutral,cv2.COLOR_Lab2BGR)*255).round().astype(np.uint8)

def distance(x, y):
    return float(np.linalg.norm(x-y, axis=-1).mean(dtype=np.float64))

def source_frames(k):
    number, start = SCENES[k]
    clip = cv2.VideoCapture('photos/%s.mp4'%number)
    assert clip.isOpened(), 'Missing video %s'%number
    fps = clip.get(cv2.CAP_PROP_FPS)
    pos = -1
    for j in range(N):
        frame = round((start + j/FPS)*fps)
        while pos < frame:
            assert clip.grab(), (number, frame)
            pos += 1
        ok, img = clip.retrieve()
        assert ok and img.shape == (720,1280,3), (number, frame)
        yield img
    clip.release()

def main():
    assert hashlib.sha256(MODEL.read_bytes()).hexdigest() == SHA
    torch.set_num_threads(4)
    torch.set_num_interop_threads(1)
    cv2.setNumThreads(2)
    m = build_ddcolor_model(DDColor,model_path=str(MODEL),model_size='tiny',input_size=256,device='cpu')
    pipe = ColorizationPipeline(m,input_size=256,device='cpu')
    for k in (sys.argv[1:] or SCENES):
        folder = DATA/k
        folder.mkdir(exist_ok=True,parents=True)
        measurements = []
        start = time.perf_counter()
        def save_queries(module, inp, output):
            np.save(folder/'queries.npy',output[0].cpu().numpy())
            np.save(folder/'pixel.npy',inp[1][0].float().square().mean(0).sqrt().cpu().numpy())
        for j, src in enumerate(source_frames(k)):
            gray = remove_color(src)
            dest = folder/('%03d.png'%j)
            if j == 0:
                hook = m.decoder.color_decoder.register_forward_hook(save_queries)
            if dest.exists() and j:
                pred = cv2.imread(str(dest))
            else:
                pred = pipe.process(gray)
                assert cv2.imwrite(str(dest),pred,[cv2.IMWRITE_PNG_COMPRESSION,1])
            if j == 0:
                hook.remove()
            lab, out, base = map(to_lab, (src,pred,gray))
            row = dict(frame=j, gray=distance(base,lab), model=distance(out,lab))
            if j:
                row.update(refStep=distance(lab[:,:,1:],last_ref),modelStep=distance(out[:,:,1:],last_out))
            last_ref,last_out=lab[:,:,1:],out[:,:,1:]
            measurements.append(row)
            if j%15==0: print(k,j,'%.2f s'%(time.perf_counter()-start),flush=True)
        (folder/'stats.json').write_text(json.dumps(measurements,indent=2),encoding='utf-8')
        print(k,'done',(time.perf_counter()-start),flush=True)

if __name__=='__main__':
    main()
