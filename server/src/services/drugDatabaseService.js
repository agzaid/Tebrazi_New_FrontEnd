/**
 * Drug Database Service
 * Loads drug reference JSON and provides search + dosage lookups.
 */

const drugs = require('../../prisma/seeds/drugs_common.json');

/**
 * Search drugs by name (fuzzy prefix match).
 */
function searchDrugs(query, limit = 10) {
  if (!query || query.length < 2) return [];
  const q = query.toLowerCase();
  return drugs
    .filter(d => d.name.toLowerCase().includes(q))
    .slice(0, limit)
    .map(d => ({
      name: d.name,
      category: d.category,
      forms: d.forms
    }));
}

/**
 * Get dosage forms for a specific drug.
 */
function getDrugForms(drugName) {
  const drug = drugs.find(d => d.name.toLowerCase() === drugName.toLowerCase());
  return drug ? drug.forms : [];
}

/**
 * Get all drug categories for filtering.
 */
function getCategories() {
  const categories = [...new Set(drugs.map(d => d.category))];
  return categories.sort();
}

module.exports = { searchDrugs, getDrugForms, getCategories };
