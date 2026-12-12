import fs from 'fs';
import path from 'path';

const prismaDir = path.resolve(__dirname, '../../prisma');
const devDbPath = path.join(prismaDir, 'dev.db');
const testDbPath = path.join(prismaDir, 'test.db');

fs.copyFileSync(devDbPath, testDbPath);
process.env.DATABASE_URL = `file:${testDbPath.replace(/\\/g, '/')}`;
