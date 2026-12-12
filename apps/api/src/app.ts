import fs from 'fs';
import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { getUploadsRoot } from './lib/uploads';
import authRoutes from './routes/auth';
import catalogueRoutes from './routes/catalogue';
import cartRoutes from './routes/cart';
import orderRoutes from './routes/orders';
import prescriptionRoutes from './routes/prescriptions';
import wholesaleRoutes from './routes/wholesale';
import inventoryRoutes from './routes/inventory';
import invoiceRoutes from './routes/invoices';
import deliveryRoutes from './routes/delivery';
import adminRoutes from './routes/admin';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
  app.use(express.json({ limit: '5mb' }));

  const uploadsDir = getUploadsRoot();
  fs.mkdirSync(path.join(uploadsDir, 'banners'), { recursive: true });
  fs.mkdirSync(path.join(uploadsDir, 'products'), { recursive: true });
  app.use('/api/uploads', express.static(uploadsDir));

  const webPublicDir = path.resolve(__dirname, '../../web/public');
  const webProductsDir = path.join(webPublicDir, 'products');
  const webBannersDir = path.join(webPublicDir, 'banners');
  const webCategoriesDir = path.join(webPublicDir, 'categories');
  if (fs.existsSync(webProductsDir)) {
    app.use('/products', express.static(webProductsDir));
  }
  if (fs.existsSync(webBannersDir)) {
    app.use('/banners', express.static(webBannersDir));
  }
  if (fs.existsSync(webCategoriesDir)) {
    app.use('/categories', express.static(webCategoriesDir));
  }

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'SubhOne MediStore API', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/catalogue', catalogueRoutes);
  app.use('/api/cart', cartRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/prescriptions', prescriptionRoutes);
  app.use('/api/wholesale', wholesaleRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api/invoices', invoiceRoutes);
  app.use('/api/delivery', deliveryRoutes);
  app.use('/api/admin', adminRoutes);

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
  });

  return app;
}
