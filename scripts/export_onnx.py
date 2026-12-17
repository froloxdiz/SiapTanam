"""Convert models/soil_model.keras to models/soil_model.onnx (run again after you retrain the model).

The backend runs the ONNX file with onnxruntime, so the server does not need TensorFlow. Data augmentation layers
(RandomFlip, RandomRotation, ...) are left out because they do nothing at prediction time and ONNX cannot store them.

    pip install tensorflow tf2onnx onnx onnxscript
    python scripts/export_onnx.py
    python scripts/export_onnx.py --keras models/soil_model.keras --out models/soil_model.onnx

The script checks that ONNX and Keras give the same probabilities before it finishes.
"""
import argparse
import os
from pathlib import Path

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
import keras
import numpy as np

ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--keras", default=str(ROOT / "models" / "soil_model.keras"))
    ap.add_argument("--out", default=str(ROOT / "models" / "soil_model.onnx"))
    args = ap.parse_args()

    model = keras.saving.load_model(args.keras, compile=False)
    shape = tuple(model.input_shape[1:])
    keep = [l for l in model.layers if not l.__class__.__name__.startswith("Random")]
    inference = keras.Sequential([keras.Input(shape), *keep])
    print("Layers kept:", [l.__class__.__name__ for l in keep])

    x = np.random.RandomState(0).randint(0, 255, (4, *shape)).astype("float32")
    ref = model.predict(x, verbose=0)
    assert np.allclose(ref, inference.predict(x, verbose=0), atol=1e-5), "inference copy differs from the original"

    inference.export(args.out, format="onnx")

    import onnxruntime as ort
    session = ort.InferenceSession(args.out, providers=["CPUExecutionProvider"])
    got = session.run(None, {session.get_inputs()[0].name: x})[0]
    diff = float(np.abs(got - ref).max())
    print(f"Wrote {args.out}. Largest difference from the Keras model: {diff:.2e}")
    assert diff < 1e-3, "ONNX output differs from Keras"


if __name__ == "__main__":
    main()
