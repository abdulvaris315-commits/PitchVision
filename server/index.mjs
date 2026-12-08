import { createPitchVisionServer } from './app.mjs';

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';

const server = createPitchVisionServer({ serveStatic: true });
server.listen(PORT, HOST, () => {
  console.log(`PITCHVISION Platform & API listening on http://${HOST}:${PORT}`);
});
