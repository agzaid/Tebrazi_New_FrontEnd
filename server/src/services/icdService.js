/**
 * ICD-10 Code Service
 * Provides search against common ICD-10 codes for diagnosis coding.
 */

const icdCodes = require('../../prisma/seeds/icd10_common.json');

/**
 * Search ICD-10 codes by code prefix or description keyword.
 */
function searchICD(query, limit = 10) {
  if (!query || query.length < 2) return [];
  const q = query.toLowerCase();
  return icdCodes
    .filter(c =>
      c.code.toLowerCase().startsWith(q) ||
      c.description.toLowerCase().includes(q)
    )
    .slice(0, limit);
}

/**
 * Validate that a code exists.
 */
function validateCode(code) {
  return icdCodes.find(c => c.code === code) || null;
}

module.exports = { searchICD, validateCode };
