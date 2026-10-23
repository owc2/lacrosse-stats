import { copyFile, mkdir } from "node:fs/promises";

// The app uses hash routes under /lacrosse/. Give Pages a real directory index,
// just like the information pages, instead of rewriting everything to the SPA.
await mkdir("dist/lacrosse", { recursive: true });
await copyFile("dist/index.html", "dist/lacrosse/index.html");
