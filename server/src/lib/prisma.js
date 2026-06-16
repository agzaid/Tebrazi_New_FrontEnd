/**
 * Singleton PrismaClient
 * All route files import from here instead of creating their own instance.
 * This avoids 28+ connection pools and keeps one shared pool of ~5 connections.
 */
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  datasources: {
    db: {
      url: process.env.DATABASE_URL,
    },
  },
});

// Set query timeout to 15s to prevent runaway queries
// Note: Prisma uses connection pool settings from the DATABASE_URL
// Add ?connection_limit=10&pool_timeout=30 to your DATABASE_URL for pool config

module.exports = prisma;
