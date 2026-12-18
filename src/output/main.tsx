import { createRoot } from "react-dom/client";
import { OutputApp } from "./OutputApp";
import "../styles/slide.css";
import "../styles/output.css";

createRoot(document.getElementById("root")!).render(<OutputApp />);
