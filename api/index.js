// Vercel serverless entry: exports the Express app (no listen()).
// All /api/* requests are routed here by vercel.json rewrites.
import { createApp } from '../backend/src/app.js';

export default createApp();
