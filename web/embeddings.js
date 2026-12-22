// Keep third-party embedding code in a worker, outside the page's DOM.
let encoder;
self.onmessage = async ({ data }) => {
  try {
    if (!encoder) {
      const { pipeline, env } =
        await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1");
      env.allowLocalModels = false;
      env.backends.onnx.wasm.numThreads = 1;
      encoder = await pipeline(
        "feature-extraction",
        "Xenova/all-MiniLM-L6-v2",
        { dtype: "q8", device: "wasm" },
      );
    }
    self.postMessage(
      (await encoder(data, { pooling: "mean", normalize: true })).tolist(),
    );
  } catch {
    self.postMessage(null);
  }
};
