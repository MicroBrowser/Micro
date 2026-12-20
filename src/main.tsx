import React from "react";
import ReactDOM from "react-dom/client";
import Player from "./shell/components/Player";
import App from "./shell/App";
import "./App.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {location.hash==="#player"?<Player/>:<App />}
  </React.StrictMode>,
);
