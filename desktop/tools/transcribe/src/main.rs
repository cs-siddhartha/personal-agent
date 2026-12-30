use std::{env, error::Error, fs};

use hound::{SampleFormat, WavReader};
use tinyasr::{DEFAULT_BEAM, Files, Models, SAMPLE_RATE, Transcription};

/// Runs local speech recognition on a WAV file to verify the model setup before desktop integration.
fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<_> = env::args_os().skip(1).collect();
    let [model_path, vad_path, wav_path] = args.as_slice() else {
        return Err("usage: transcribe <english-model.tzf> <silero_vad.onnx> <audio.wav>".into());
    };

    let mut wav = WavReader::open(wav_path)?;
    let spec = wav.spec();
    if spec.channels != 1
        || spec.sample_rate != SAMPLE_RATE
        || spec.sample_format != SampleFormat::Int
        || spec.bits_per_sample != 16
    {
        return Err("expected a 16 kHz mono WAV with signed 16-bit PCM samples".into());
    }
    let audio = wav
        .samples::<i16>()
        .map(|sample| sample.map(|value| f32::from(value) / 32768.0))
        .collect::<Result<Vec<_>, _>>()?;

    let models = Models::load(Files {
        asr: &fs::read(model_path)?,
        vad: &fs::read(vad_path)?,
    })?;
    if !models.langs().contains(&"en") {
        return Err("the TinyASR model must support English (en)".into());
    }
    let transcription = Transcription::new(&models, &audio, &["en"], DEFAULT_BEAM);

    let mut text = String::new();
    for word in transcription.flatten() {
        if !text.is_empty() && !word.join {
            text.push(' ');
        }
        text.push_str(&word.text);
    }
    println!("{text}");
    Ok(())
}
