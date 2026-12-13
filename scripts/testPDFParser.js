import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pdf = require("pdf-parse");

const testPDF = async () => {
  try {
    const buffer = await readFile(
  "./uploads/knowledge-base/01608380-5c30-4889-be9a-5e43fcded917/88905ca5-241f-4faa-b518-3464ccaee3bc.pdf"
);

    const result = await pdf(buffer);

    console.log("PDF extraction successful!");
    console.log("Pages:", result.numpages);
    console.log("Characters:", result.text.length);
    console.log(result.text.slice(0, 1000));
  } catch (error) {
    console.error("PDF parser test failed:", error);
  }
};

testPDF();