"use client";

import Analyzer from "./components/Analyzer";

export default function Page() {
  return (
    <main className="page">
      <Analyzer />
      <footer className="page__footer">
        <p>
          Prototype AI triage tool differentiating CT and MRI imaging signals.
          Validate with real radiologist oversight before any clinical use.
        </p>
      </footer>
    </main>
  );
}
