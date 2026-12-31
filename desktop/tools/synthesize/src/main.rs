use std::{env, path::Path};

use sherpa_onnx::{
    GenerationConfig, OfflineTts, OfflineTtsConfig, OfflineTtsKokoroModelConfig,
    OfflineTtsModelConfig,
};

const ENGLISH_SPEAKER_ID: i32 = 3; // af_heart in the Kokoro 1.0 model pack.

/// Renders sample text to a WAV so local speech synthesis can be verified independently.
fn main() -> Result<(), String> {
    let args: Vec<_> = env::args().skip(1).collect();
    let [model_dir, output_path, text] = args.as_slice() else {
        return Err("usage: synthesize <kokoro-model-dir> <output.wav> <text>".into());
    };
    if text.trim().is_empty() {
        return Err("Enter some text to synthesize.".into());
    }

    let tts = load_kokoro(Path::new(model_dir))?;
    synthesize_wav(&tts, text.trim(), output_path)?;
    println!("Wrote {output_path}");
    Ok(())
}

/// Checks the model pack before passing its paths to the native engine.
fn validate_model_pack(model_dir: &Path) -> Result<(), String> {
    for name in [
        "model.onnx",
        "voices.bin",
        "tokens.txt",
        "lexicon-us-en.txt",
    ] {
        let path = model_dir.join(name);
        if !path.is_file() {
            return Err(format!("Missing Kokoro model file: {}", path.display()));
        }
    }
    let data = model_dir.join("espeak-ng-data");
    if !data.is_dir() {
        return Err(format!(
            "Missing phonemizer data directory: {}",
            data.display()
        ));
    }
    Ok(())
}

/// Loads the Kokoro 1.0 pack with the CPU runtime and the English lexicon.
fn load_kokoro(model_dir: &Path) -> Result<OfflineTts, String> {
    validate_model_pack(model_dir)?;
    let asset = |name: &str| Some(model_dir.join(name).to_string_lossy().into_owned());
    let config = OfflineTtsConfig {
        model: OfflineTtsModelConfig {
            kokoro: OfflineTtsKokoroModelConfig {
                model: asset("model.onnx"),
                voices: asset("voices.bin"),
                tokens: asset("tokens.txt"),
                lexicon: asset("lexicon-us-en.txt"),
                data_dir: asset("espeak-ng-data"),
                ..Default::default()
            },
            num_threads: 2,
            ..Default::default()
        },
        ..Default::default()
    };
    OfflineTts::create(&config).ok_or_else(|| "Could not load the Kokoro model.".into())
}

/// Generates speech with the sample voice and writes the playback file.
fn synthesize_wav(tts: &OfflineTts, text: &str, output_path: &str) -> Result<(), String> {
    let config = GenerationConfig {
        sid: ENGLISH_SPEAKER_ID,
        ..Default::default()
    };
    let audio = tts
        .generate_with_config(text, &config, None::<fn(&[f32], f32) -> bool>)
        .ok_or("Kokoro could not generate speech.")?;
    if audio.samples().is_empty() || audio.samples().iter().any(|sample| !sample.is_finite()) {
        return Err("Kokoro returned invalid audio.".into());
    }
    if !audio.save(output_path) {
        return Err(format!("Could not write WAV file: {output_path}"));
    }
    Ok(())
}
