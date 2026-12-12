import 'dotenv/config';
import { createApp } from './app';

const PORT = Number(process.env.PORT) || 4000;
const app = createApp();

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`SubhOne MediStore API listening on http://localhost:${PORT}`);
  });
}

export default app;
