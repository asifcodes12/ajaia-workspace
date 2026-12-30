import { createApp } from './app.js';
const port = process.env.PORT || 4000;
createApp().listen(port, () => console.log(`Ajaia Workspace API running on http://localhost:${port}`));
