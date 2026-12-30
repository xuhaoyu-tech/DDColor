"""Capture real multiscale feature and cross-attention maps for the animated diagram.

Run after pack.py. Inputs, weights, and sampling match infer.py exactly.
"""
from pathlib import Path
import hashlib, json, os
import cv2
import numpy as np
import torch
from infer import MODEL, SHA, SCENES, DATA, source_frames, remove_color
from ddcolor import DDColor, ColorizationPipeline, build_ddcolor_model

ROOT = Path(__file__).resolve().parent.parent
WEB = Path(os.environ.get('DD_WEB', str(ROOT if (ROOT/'index.html').exists() else ROOT/'dist')))


def small(x, n, attn=False):
    # Box-average to the displayed grid. For attention use a square root to
    # make low responses visible. Scaling is per map, not comparable across maps.
    z = cv2.resize(x.detach().float().cpu().numpy(), (n, n), interpolation=cv2.INTER_AREA)
    if attn:
        z = np.sqrt(np.maximum(z, 0))
    lo, hi = z.min(), z.max()
    return np.rint((z-lo)/max(hi-lo, 1e-12)*255).astype(np.uint8).tobytes().hex()


def trace(net, pipe, key, query_ids):
    grid = {'q': query_ids, 'cross': [], 'features': []}
    handles = []

    def on_attention(module, inputs, result):
        # torch.nn.MultiheadAttention returns weights averaged over eight heads.
        weights = result[1][0]
        d = [16, 32, 64][len(grid['cross']) % 3]
        assert weights.shape == (100, d*d)
        assert torch.allclose(weights.sum(1), torch.ones(100), atol=2e-5)
        grid['cross'].append([small(weights[k].reshape(d, d), 8, True) for k in query_ids])

    def on_color(module, inputs, result):
        pyramid = [net.encoder.hooks[-1].feature, *inputs[0], inputs[1]]
        assert [f.shape[-1] for f in pyramid] == [8, 16, 32, 64, 256]
        for n, f in zip((8, 6, 8, 10, 12), pyramid):
            magnitude = f[0].float().square().mean(0).sqrt()
            grid['features'].append(small(magnitude, n))
        assert result.shape == (1, 100, 256, 256)

    decoder = net.decoder.color_decoder
    for layer in decoder.transformer_cross_attention_layers:
        handles.append(layer.multihead_attn.register_forward_hook(on_attention))
    handles.append(decoder.register_forward_hook(on_color))
    try:
        gray = remove_color(next(source_frames(key)))
        prediction = pipe.process(gray)
        source = DATA/key/'000.png'
        if source.exists():
            previous = cv2.imread(str(source))
            assert np.max(np.abs(previous.astype(np.int16)-prediction)) <= 1
    finally:
        for handle in handles:
            handle.remove()
    assert len(grid['cross']) == 9 and len(grid['features']) == 5
    return grid


def main():
    assert hashlib.sha256(MODEL.read_bytes()).hexdigest() == SHA
    torch.set_num_threads(4)
    torch.set_num_interop_threads(1)
    cv2.setNumThreads(2)
    model = build_ddcolor_model(DDColor, model_path=str(MODEL), model_size='tiny',
                                input_size=256, device='cpu')
    pipe = ColorizationPipeline(model, input_size=256, device='cpu')
    existing = (WEB/'measurements.js').read_text(encoding='utf8').partition('=')[2].strip()
    meta = json.loads(existing.rstrip(';'))
    output = {}
    for name in SCENES:
        output[name] = trace(model, pipe, name, meta[name]['queries'])
        print(name, output[name]['q'], '9 layers verified', flush=True)
    dest = WEB/'trace-data.js'
    dest.write_text('window.DDC_TRACE = '+json.dumps(output, separators=(',', ':'))+';\n', encoding='utf8')


if __name__ == '__main__':
    main()
