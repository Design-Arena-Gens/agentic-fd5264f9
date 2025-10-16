"use client";

import type { ChangeEvent, DragEvent, MutableRefObject } from "react";
import { useCallback, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import NextImage from "next/image";

type FeatureMetrics = {
  meanIntensity: number;
  variance: number;
  highIntensityRatio: number;
  lowIntensityRatio: number;
  edgeDensity: number;
};

type AnalysisResult = {
  label: "CT Scan Signature" | "MRI Signature";
  probability: number;
  confidence: "high" | "medium" | "low";
  metrics: FeatureMetrics;
  narrative: string[];
};

type AnalyzerState = {
  previewUrl: string;
  fileName: string;
  previewDimensions: { width: number; height: number } | null;
  analysis: AnalysisResult | null;
  error: string | null;
  isProcessing: boolean;
};

const INITIAL_STATE: AnalyzerState = {
  previewUrl: "",
  fileName: "",
  previewDimensions: null,
  analysis: null,
  error: null,
  isProcessing: false,
};

export default function Analyzer() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [state, setState] = useState<AnalyzerState>(INITIAL_STATE);

  const handleReset = useCallback(() => {
    setState(INITIAL_STATE);
  }, []);

  const handleFile = useCallback(async (file: File) => {
    setState((prev) => ({
      ...prev,
      isProcessing: true,
      error: null,
      analysis: null,
      fileName: file.name,
    }));

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setState((prev) => ({
        ...prev,
        previewUrl: dataUrl,
        previewDimensions: null,
      }));

      const image = await loadImage(dataUrl);
      const metrics = analyzeImageMetrics(image, canvasRef);
      const analysis = buildAnalysis(metrics);

      setState((prev) => ({
        ...prev,
        analysis,
        previewDimensions: {
          width: image.naturalWidth || image.width,
          height: image.naturalHeight || image.height,
        },
        isProcessing: false,
      }));
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unexpected error while analyzing the image.";
      setState((prev) => ({
        ...prev,
        error: message,
        isProcessing: false,
      }));
    }
  }, []);

  const handleSelect = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) {
        return;
      }
      await handleFile(file);
    },
    [handleFile],
  );

  const handleDrop = useCallback(
    async (event: DragEvent<HTMLLabelElement>) => {
      event.preventDefault();
      const file = event.dataTransfer.files?.[0];
      if (!file) {
        return;
      }
      await handleFile(file);
    },
    [handleFile],
  );

  const dropLabel = useMemo(() => {
    if (state.isProcessing) {
      return "Analyzing slices with quant radiomics...";
    }
    if (state.previewUrl) {
      return "Upload another DICOM export or drag & drop a new image";
    }
    return "Upload or drop a CT / MRI slice (JPG, PNG, WEBP)";
  }, [state.isProcessing, state.previewUrl]);

  return (
    <section className="analyzer">
      <div className="panel">
        <header className="panel__header">
          <div>
            <p className="eyebrow">CT vs MRI Classifier</p>
            <h1>Contrast-Aware Imaging Intelligence</h1>
          </div>
          <p className="lede">
            Upload a single anatomical slice to run our lightweight
            radiomics-inspired model. It grades attenuation, soft-tissue
            gradients, and edge density to estimate whether the study expresses
            a CT or MRI signature.
          </p>
        </header>

        <label
          className={clsx("dropzone", state.isProcessing && "dropzone--busy")}
          onDragOver={(event) => event.preventDefault()}
          onDrop={handleDrop}
        >
          <input
            className="dropzone__input"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleSelect}
            disabled={state.isProcessing}
          />
          <svg
            aria-hidden="true"
            className="dropzone__icon"
            viewBox="0 0 24 24"
          >
            <path
              fill="currentColor"
              d="M12 3a5 5 0 0 0-5 5v3H6a4 4 0 0 0 0 8h12a4 4 0 0 0 0-8h-1V8a5 5 0 0 0-5-5Zm0 2a3 3 0 0 1 3 3v3h-6V8a3 3 0 0 1 3-3Zm0 7.5 2.5 2.5h-1.5V18h-2v-3h-1.5L12 12.5Z"
            />
          </svg>
          <span className="dropzone__label">{dropLabel}</span>
          <span className="dropzone__hint">
            Works best with axial slices, 512×512 or similar
          </span>
        </label>

        {state.error ? (
          <p className="error">{state.error}</p>
        ) : (
          <></>
        )}

        {state.previewUrl ? (
          <article className="results">
            <div className="results__preview">
              <NextImage
                src={state.previewUrl}
                alt={state.fileName || "Uploaded slice"}
                width={state.previewDimensions?.width ?? 512}
                height={state.previewDimensions?.height ?? 512}
                className="results__image"
                unoptimized
                priority
              />
              <button
                type="button"
                className="button button--ghost"
                onClick={handleReset}
                disabled={state.isProcessing}
              >
                Reset
              </button>
            </div>

            {state.analysis ? (
              <div className="results__analysis">
                <OutcomeCard analysis={state.analysis} />
                <FeatureGrid metrics={state.analysis.metrics} />
                <Narrative narrative={state.analysis.narrative} />
              </div>
            ) : state.isProcessing ? (
              <div className="results__analysis">
                <p className="loader">Extracting voxel statistics…</p>
              </div>
            ) : null}
          </article>
        ) : null}
      </div>

      <canvas
        ref={canvasRef}
        className="hidden-canvas"
        aria-hidden="true"
        width={512}
        height={512}
      />
    </section>
  );
}

function OutcomeCard({ analysis }: { analysis: AnalysisResult }) {
  const confidenceLabel =
    analysis.confidence === "high"
      ? "High confidence"
      : analysis.confidence === "medium"
      ? "Moderate confidence"
      : "Low confidence";

  return (
    <section className="card card--primary">
      <header>
        <p className="card__eyebrow">AI Verdict</p>
        <h2>{analysis.label}</h2>
      </header>
      <p className="card__metric">
        {(analysis.probability * 100).toFixed(1)}% probability
      </p>
      <p className="card__meta">{confidenceLabel}</p>
      <p className="card__footnote">
        Lightweight heuristic model approximating radiodensity and soft tissue
        signal. Not for clinical decision making.
      </p>
    </section>
  );
}

function FeatureGrid({ metrics }: { metrics: FeatureMetrics }) {
  const featureDescriptors: { label: string; value: number; hint: string }[] = [
    {
      label: "Attenuation (mean)",
      value: metrics.meanIntensity,
      hint: "Higher = dense structures common in CT",
    },
    {
      label: "Signal variance",
      value: metrics.variance,
      hint: "MRI tends to show broader soft-tissue variance",
    },
    {
      label: "Hyperdense voxels",
      value: metrics.highIntensityRatio,
      hint: "Bright pixels ratio (proxy for bone/windows)",
    },
    {
      label: "Hypodense voxels",
      value: metrics.lowIntensityRatio,
      hint: "Very dark regions suggest T2 MRI fluid signal",
    },
    {
      label: "Edge density",
      value: metrics.edgeDensity,
      hint: "CT usually outlines structures with crisp edges",
    },
  ];

  return (
    <section className="card">
      <header>
        <p className="card__eyebrow">Feature Radar</p>
        <h2>Quantitative Signals</h2>
      </header>
      <ul className="feature-grid">
        {featureDescriptors.map((feature) => (
          <li key={feature.label}>
            <h3>{feature.label}</h3>
            <meter
              min={0}
              max={1}
              low={0.25}
              high={0.75}
              optimum={0.5}
              value={clamp(feature.value, 0, 1)}
            />
            <p>{feature.hint}</p>
            <span className="feature-grid__value">
              {(feature.value * 100).toFixed(0)} pct
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Narrative({ narrative }: { narrative: string[] }) {
  return (
    <section className="card">
      <header>
        <p className="card__eyebrow">Explainable AI</p>
        <h2>Decision Narrative</h2>
      </header>
      <ol className="narrative">
        {narrative.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ol>
    </section>
  );
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read file payload as Data URL."));
      }
    };
    reader.onerror = () => {
      reject(new Error("Failed to read the selected file."));
    };
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load the image payload."));
    img.src = src;
  });
}

function analyzeImageMetrics(
  image: HTMLImageElement,
  canvasRef: MutableRefObject<HTMLCanvasElement | null>,
): FeatureMetrics {
  const canvas = canvasRef.current;
  if (!canvas) {
    throw new Error("Canvas context is unavailable.");
  }
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas rendering context is unavailable.");
  }

  const targetSize = 384;
  const scale = Math.min(targetSize / image.width, targetSize / image.height);
  const width = Math.floor(image.width * scale);
  const height = Math.floor(image.height * scale);

  canvas.width = width;
  canvas.height = height;
  context.drawImage(image, 0, 0, width, height);

  const imageData = context.getImageData(0, 0, width, height);
  const { data } = imageData;

  let sum = 0;
  let sumSquares = 0;
  let highIntensity = 0;
  let lowIntensity = 0;
  let edgeCount = 0;
  let total = 0;

  const grayscale = new Float32Array(width * height);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;

    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    grayscale[total] = gray;

    sum += gray;
    sumSquares += gray * gray;

    if (gray > 0.72) {
      highIntensity += 1;
    } else if (gray < 0.28) {
      lowIntensity += 1;
    }

    total += 1;
  }

  for (let y = 0; y < height - 1; y += 1) {
    for (let x = 0; x < width - 1; x += 1) {
      const idx = y * width + x;
      const gx = Math.abs(grayscale[idx] - grayscale[idx + 1]);
      const gy = Math.abs(grayscale[idx] - grayscale[idx + width]);
      const gradient = Math.sqrt(gx * gx + gy * gy);
      if (gradient > 0.12) {
        edgeCount += 1;
      }
    }
  }

  const mean = sum / total;
  const variance = Math.max(sumSquares / total - mean * mean, 0);
  const highRatio = highIntensity / total;
  const lowRatio = lowIntensity / total;
  const edgeDensity = edgeCount / total;

  return {
    meanIntensity: mean,
    variance,
    highIntensityRatio: highRatio,
    lowIntensityRatio: lowRatio,
    edgeDensity,
  };
}

function buildAnalysis(metrics: FeatureMetrics): AnalysisResult {
  const contrastFactor = metrics.highIntensityRatio - metrics.lowIntensityRatio;
  const densitySignature =
    1.25 * metrics.highIntensityRatio +
    0.65 * metrics.edgeDensity +
    0.35 * (metrics.meanIntensity - 0.45) -
    0.45 * metrics.lowIntensityRatio -
    0.25 * metrics.variance;

  const rawScore = densitySignature + 0.5 * contrastFactor;
  const probability = sigmoid(rawScore * 3.5);

  const label =
    probability >= 0.5 ? "CT Scan Signature" : "MRI Signature";

  const confidenceDistance = Math.abs(probability - 0.5);
  const confidence: AnalysisResult["confidence"] =
    confidenceDistance > 0.32
      ? "high"
      : confidenceDistance > 0.18
        ? "medium"
        : "low";

  const narrative: string[] = [
    contrastFactor > 0
      ? "Elevated bright voxel ratio supports CT-style bone windowing."
      : "Soft-tissue dominance and limited hyperdensities align with MRI tone profiles.",
    metrics.edgeDensity > 0.06
      ? "Crisp cortical edges detected, matching computed tomography characteristics."
      : "Lower edge density indicates smoother gradients common in MRI modalities.",
    metrics.variance > 0.055
      ? "Signal variance spans wide dynamic range, often produced by MRI sequences."
      : "Tighter variance implies attenuation-centric CT acquisition.",
  ];

  return {
    label,
    probability: clamp(probability, 0.02, 0.98),
    confidence,
    metrics,
    narrative,
  };
}

function sigmoid(value: number) {
  return 1 / (1 + Math.exp(-value));
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}
