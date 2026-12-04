"""Готує нейроголос для сайту: assets/voice/uk_tts.onnx — модель Piper «ukrainian_tts» (medium) з вагами у 16 біт.

Оригінал (76,7 МБ, rhasspy/piper-voices на HuggingFace; дані CC0, Piper — MIT) важить удвічі більше.
Ваги зберігаються як float16, а перед обчисленням перетворюються назад у float32 (вузли Cast),
тож звук практично той самий (схожість спектра 0,9999), а файл — 38,8 МБ. Стиснення в int8 пробували — голос псується.

Запуск: python tools/voice_fp16.py <оригінал.onnx>      (потрібно: pip install onnx numpy)
"""
import sys

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

src = sys.argv[1]
model = onnx.load(src)
g = model.graph
inits, casts = [], []
for t in g.initializer:
    a = numpy_helper.to_array(t)
    if a.dtype == np.float32 and a.size >= 256:
        inits.append(numpy_helper.from_array(a.astype(np.float16), t.name + "__f16"))
        casts.append(helper.make_node("Cast", [t.name + "__f16"], [t.name], to=TensorProto.FLOAT, name=t.name + "__cast"))
    else:
        inits.append(t)
del g.initializer[:]
g.initializer.extend(inits)
nodes = casts + list(g.node)
del g.node[:]
g.node.extend(nodes)
onnx.save(model, "assets/voice/uk_tts.onnx")
print(f"готово: {len(casts)} ваг у 16 біт → assets/voice/uk_tts.onnx")
