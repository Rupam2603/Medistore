import path from 'path';

export function getUploadsRoot(): string {
  return process.env.VERCEL
    ? path.join('/tmp', 'medistore-uploads')
    : path.resolve(__dirname, '../../uploads');
}
