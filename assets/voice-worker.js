/* 🔊 Нейроголос — фоновий потік (Web Worker), щоб сторінка не «підвисала», поки модель говорить.
   Модель: Piper «ukrainian_tts» (medium; дикторів троє — Лада, Микита, Тетяна; набір даних CC0, Piper — MIT),
   рушій: onnxruntime-web (WebAssembly). Модель завантажує voice.js і передає сюди її байти й налаштування.
   Повідомлення:
     → {type:'init', model:ArrayBuffer, config}   ← {type:'ready'} | {type:'error', message}
     → {type:'speak', id, ids:number[], sid}        ← {type:'audio', id, pcm:Float32Array, rate} | {type:'error', id, message} */
'use strict';

const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/';
let ort = null;
let session = null;
let config = null;

self.onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'init') {
      ort = await import(`${ORT}esm/ort.wasm.min.js`);
      ort.env.wasm.wasmPaths = ORT;
      ort.env.wasm.numThreads = 1;   // GitHub Pages не дає «cross-origin isolation», без неї потоків немає
      config = m.config;
      session = await ort.InferenceSession.create(new Uint8Array(m.model), { executionProviders: ['wasm'] });
      self.postMessage({ type: 'ready' });
    } else if (m.type === 'speak') {
      const { noise_scale, length_scale, noise_w } = config.inference;
      const feeds = {
        input: new ort.Tensor('int64', BigInt64Array.from(m.ids, BigInt), [1, m.ids.length]),
        input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(m.ids.length)]), [1]),
        scales: new ort.Tensor('float32', Float32Array.from([noise_scale, length_scale * (m.slow || 1), noise_w]), [3]),
      };
      if (config.num_speakers > 1) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([BigInt(m.sid || 0)]), [1]);
      const out = await session.run(feeds);
      const pcm = new Float32Array(out.output.data);
      self.postMessage({ type: 'audio', id: m.id, pcm, rate: config.audio.sample_rate }, [pcm.buffer]);
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: m.id, message: String(err?.message || err) });
  }
};
