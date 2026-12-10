import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { PayCurveProvider } from "./bridge";
import "@fontsource-variable/inter/wght.css";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <PayCurveProvider><App /></PayCurveProvider>
  </React.StrictMode>,
);
