import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

// Side-effect module: load env before any module that reads process.env at load
// time (e.g. @agora/common's config). Import this FIRST.
// Package .env wins (loaded first; dotenv won't override); the repo-root .env
// fills shared values (NETWORK, FACILITATOR_URL, CDP_API_KEY_*, ANTHROPIC_*).
const here = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(here, "../.env") });
config({ path: resolve(here, "../../../.env") });
