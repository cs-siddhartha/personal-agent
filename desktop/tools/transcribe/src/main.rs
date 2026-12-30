use std::{env, error::Error, path::Path};

use hound::{SampleFormat, WavReader};
use transcribe::{Recognizer, SAMPLE_RATE};

/// Runs local speech recognition on a WAV file to verify the model setup before desktop integration.
fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<_> = env::args_os().skip(1).collect();
    let [model_path, vad_path, wav_path] = args.as_slice() else {
        return Err("usage: transcribe <english-model.tzf> <silero_vad.onnx> <audio.wav>".into());
    };

    let audio = read_wav_samples(Path::new(wav_path))?;
    let recognizer = Recognizer::load(Path::new(model_path), Path::new(vad_path))?;
    println!("{}", recognizer.transcribe(&audio));
    Ok(())
}

/// Validates the WAV format and normalizes signed PCM samples for TinyASR.
fn read_wav_samples(path: &Path) -> Result<Vec<f32>, Box<dyn Error>> {
    let mut wav = WavReader::open(path)?;
    let spec = wav.spec();
    if spec.channels != 1
        || spec.sample_rate != SAMPLE_RATE
        || spec.sample_format != SampleFormat::Int
        || spec.bits_per_sample != 16
    {
        return Err("expected a 16 kHz mono WAV with signed 16-bit PCM samples".into());
    }
    Ok(wav
        .samples::<i16>()
        .map(|sample| sample.map(|value| f32::from(value) / 32768.0))
        .collect::<Result<Vec<_>, _>>()?)
}
