import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./App";
import { TestingCanvas } from "./TestingCanvas";

const isCanvasMode =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("canvas") === "1";

createRoot(document.getElementById("root")!).render(
  <StrictMode>{isCanvasMode ? <TestingCanvas /> : <App />}</StrictMode>
);
