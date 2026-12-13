// The island's brain, in its own thread so the launcher never stutters: Whisper turns speech into text (any accent or
// language) and Gemma answers. Both run only on this computer. The launcher closes this thread when nobody talks,
// which gives all of its memory (and graphics memory) back.
import { Tensor, env, pipeline, type AutomaticSpeechRecognitionPipeline, type TextGenerationPipeline } from '@huggingface/transformers';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import wasmModuleUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';

const EAR_MODEL = 'onnx-community/whisper-small';
const THINK_MODEL = 'onnx-community/gemma-3-1b-it-ONNX';

// Code comes from the launcher itself, never from a CDN; only the model files are downloaded (from Hugging Face).
env.allowLocalModels = false;
env.useBrowserCache = true;
const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown; numThreads?: number }; webgpu?: { powerPreference?: string } };
if (onnx.wasm) {
  onnx.wasm.wasmPaths = { wasm: new URL(wasmUrl, self.location.href).href, mjs: new URL(wasmModuleUrl, self.location.href).href };
  // One thread on the processor, so the game keeps its cores.
  onnx.wasm.numThreads = 1;
}
// On laptops this picks the built-in graphics, so the game keeps the fast card.
if (onnx.webgpu) onnx.webgpu.powerPreference = 'low-power';

type Request =
  | { id: number; type: 'load'; download: boolean }
  | { id: number; type: 'hear'; audio: Float32Array; language: string; choices: string[] }
  | { id: number; type: 'think'; messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> };

let device: 'webgpu' | 'wasm' | undefined;
let ear: Promise<AutomaticSpeechRecognitionPipeline> | undefined;
let brain: Promise<TextGenerationPipeline> | undefined;

async function pickDevice() {
  if (device) return device;
  try {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter(options?: object): Promise<unknown> } }).gpu;
    device = gpu && await gpu.requestAdapter({ powerPreference: 'low-power' }) ? 'webgpu' : 'wasm';
  } catch {
    device = 'wasm';
  }
  return device;
}

const progress = (id: number) => (event: { status?: string; file?: string; loaded?: number; total?: number }) => {
  if (event.status === 'progress' && event.file) postMessage({ id, type: 'progress', file: event.file, loaded: event.loaded ?? 0, total: event.total ?? 0 });
};

async function load(id: number, download: boolean) {
  const on = await pickDevice();
  // Saved files come from the browser cache; the launcher only starts this after the player agreed to the download.
  void download;
  ear ??= pipeline('automatic-speech-recognition', EAR_MODEL, {
    device: on,
    dtype: on === 'webgpu' ? { encoder_model: 'fp16', decoder_model_merged: 'q4' } : { encoder_model: 'q8', decoder_model_merged: 'q8' },
    progress_callback: progress(id),
  }) as Promise<AutomaticSpeechRecognitionPipeline>;
  brain ??= pipeline('text-generation', THINK_MODEL, {
    device: on,
    dtype: on === 'webgpu' ? 'q4f16' : 'q4',
    progress_callback: progress(id),
  }) as Promise<TextGenerationPipeline>;
  try {
    await Promise.all([ear, brain]);
  } catch (error) {
    ear = undefined;
    brain = undefined;
    throw error;
  }
  return on;
}

/**
 * Which of the given languages (Whisper codes like "pl") was spoken: Whisper's own first guess after
 * <|startoftranscript|>, compared only between the languages the launcher offers.
 */
async function detectLanguage(listener: AutomaticSpeechRecognitionPipeline, audio: Float32Array, choices: string[]) {
  try {
    const model = listener.model as unknown as { generation_config: { decoder_start_token_id: number; lang_to_id: Record<string, number> }; (inputs: Record<string, unknown>): Promise<{ logits: Tensor }> };
    const config = model.generation_config;
    const features = await (listener.processor as unknown as (audio: Float32Array) => Promise<Record<string, unknown>>)(audio);
    const start = new Tensor('int64', BigInt64Array.from([BigInt(config.decoder_start_token_id)]), [1, 1]);
    const { logits } = await model({ ...features, decoder_input_ids: start });
    const vocabulary = logits.dims.at(-1)!;
    const scores = (logits.data as Float32Array).subarray(logits.data.length - vocabulary);
    let best = choices[0];
    let bestScore = -Infinity;
    for (const code of choices) {
      const token = config.lang_to_id['<|' + code + '|>'];
      if (token !== undefined && scores[token] > bestScore) { best = code; bestScore = scores[token]; }
    }
    return best;
  } catch {
    return choices[0];
  }
}

self.onmessage = async (event: MessageEvent<Request>) => {
  const request = event.data;
  try {
    if (request.type === 'load') {
      postMessage({ id: request.id, type: 'done', value: await load(request.id, request.download) });
    } else if (request.type === 'hear') {
      await load(request.id, false);
      const listener = await ear!;
      const language = request.language === 'auto' ? await detectLanguage(listener, request.audio, request.choices) : request.language;
      // Written down in the language spoken (never translated).
      const result = await listener(request.audio, { chunk_length_s: 30, return_timestamps: false, task: 'transcribe', language }) as { text?: string };
      postMessage({ id: request.id, type: 'done', value: String(result.text ?? '').trim(), language });
    } else if (request.type === 'think') {
      await load(request.id, false);
      const output = await (await brain!)(request.messages, { max_new_tokens: 64, do_sample: true, temperature: 0.3, top_p: 0.8, repetition_penalty: 1.1 }) as Array<{ generated_text: Array<{ role: string; content: string }> | string }>;
      const text = output[0]?.generated_text;
      const answer = Array.isArray(text) ? text.at(-1)?.content ?? '' : String(text ?? '');
      postMessage({ id: request.id, type: 'done', value: answer.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim() });
    }
  } catch (error) {
    postMessage({ id: request.id, type: 'error', value: error instanceof Error ? error.message : String(error) });
  }
};
