/**
 * Singleton PrismaClient
 * All route files import from here instead of creating their own instance.
 * This avoids 28+ connection pools and keeps one shared pool of ~5 connections.
 */
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

module.exports = prisma;
