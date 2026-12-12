import 'dotenv/config';

const rawUrl = process.env.DATABASE_URL || '';
if (rawUrl.startsWith('postgres')) {
  process.env.DATABASE_URL = rawUrl.includes('schema=')
    ? rawUrl.replace(/schema=[^&]+/, 'schema=medistore_test')
    : `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}schema=medistore_test`;
}
