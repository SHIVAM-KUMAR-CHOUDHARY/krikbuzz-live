import { moderate } from "./ai.js";

try {
  if (!process.env.GEMINI_API_KEY?.trim()) {
    console.error("Missing GEMINI_API_KEY in .env");
    process.exitCode = 1;
  } else if (await moderate("Great shot by Kolkata!") === "ALLOW") {
    console.log("PASS: Gemini returned ALLOW for a friendly cricket message.");
  } else {
    console.error("FAIL: Gemini did not return the expected ALLOW decision.");
    process.exitCode = 1;
  }
} catch (err) {
  const detail = /^Gemini HTTP [0-9]{3}$|^Invalid Gemini model$/.test(err.message)
    ? err.message : err.name === "TimeoutError" ? "Timeout" : "Connection or response error";
  console.error("FAIL: " + detail);
  process.exitCode = 1;
}
