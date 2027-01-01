// Forwards microphone samples to the composer without routing them to the speakers.
class DictationProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const samples = inputs[0]?.[0];
    if (samples?.length) {
      const chunk = samples.slice();
      this.port.postMessage(chunk, [chunk.buffer]);
    }
    return true;
  }
}

registerProcessor("dictation", DictationProcessor);
