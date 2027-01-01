use std::{env, fs, path::Path};

use synthesize::Synthesizer;

/// Renders sample text to a WAV so local speech synthesis can be verified independently.
fn main() -> Result<(), String> {
    let args: Vec<_> = env::args().skip(1).collect();
    let [model_dir, output_path, text] = args.as_slice() else {
        return Err("usage: synthesize <kokoro-model-dir> <output.wav> <text>".into());
    };
    if text.trim().is_empty() {
        return Err("Enter some text to synthesize.".into());
    }

    write_sample(Path::new(model_dir), text.trim(), output_path)?;
    println!("Wrote {output_path}");
    Ok(())
}

/// Writes the same WAV format that the desktop app plays in memory.
fn write_sample(model_dir: &Path, text: &str, output_path: &str) -> Result<(), String> {
    let tts = Synthesizer::load(model_dir)?;
    let wav = tts.synthesize_wav(text)?;
    fs::write(output_path, wav).map_err(|error| format!("Could not write {output_path}: {error}"))
}
