import { StrictMode, useEffect, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import Viewer from "./viewer";

const onHash = (cb: () => void) => { window.addEventListener("hashchange", cb); return () => window.removeEventListener("hashchange", cb); };

function Root() {
  const hash = useSyncExternalStore(onHash, () => location.hash);
  const viewer = hash.startsWith("#/viewer");
  useEffect(() => window.scrollTo(0, 0), [viewer]);
  if (viewer) return <Viewer />;
  return <App />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
