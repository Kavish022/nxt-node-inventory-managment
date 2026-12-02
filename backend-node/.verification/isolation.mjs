import { PrismaClient } from '@prisma/client';
import { readFile } from 'node:fs/promises';
const record = JSON.parse(await readFile('.verification/database.json','utf8'));
const db = new PrismaClient({ datasources: { db: { url: record.url } } });
try { await db.$transaction(async (tx) => { await tx.$queryRaw`SELECT 1`; }, { isolationLevel: 'Serializable' }); console.log('Serializable isolation supported'); }
catch (error) { console.log(JSON.stringify({ code:error.code, message:error.message })); }
finally { await db.$disconnect(); }
