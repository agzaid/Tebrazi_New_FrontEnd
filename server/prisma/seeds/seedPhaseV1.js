/**
 * Phase V1 Seed Runner
 * Seeds global visit templates and investigation panels.
 * Drug and ICD data are loaded at runtime by their services (not seeded to DB).
 */

const { PrismaClient } = require('@prisma/client');
const visitTemplates = require('./visit_templates_global.json');
const investigationPanels = require('./investigation_panels.json');

const prisma = new PrismaClient();

async function main() {
  console.log('[Seed] Seeding Phase V1 reference data...');

  // Seed global visit templates
  for (const tpl of visitTemplates) {
    await prisma.visitTemplate.upsert({
      where: { id: `global-${tpl.name.toLowerCase().replace(/\s+/g, '-')}` },
      update: {},
      create: {
        id: `global-${tpl.name.toLowerCase().replace(/\s+/g, '-')}`,
        physicianUserId: 'SYSTEM',
        name: tpl.name,
        specialty: tpl.specialty,
        chiefComplaint: tpl.chiefComplaint,
        subjective: tpl.subjective,
        objective: tpl.objective,
        assessment: tpl.assessment,
        plan: tpl.plan,
        isGlobal: true
      }
    });
    console.log(`  ✓ Visit Template: ${tpl.name}`);
  }

  // Seed global investigation templates
  for (const panel of investigationPanels) {
    await prisma.investigationTemplate.upsert({
      where: { id: `global-${panel.name.toLowerCase().replace(/\s+/g, '-')}` },
      update: {},
      create: {
        id: `global-${panel.name.toLowerCase().replace(/\s+/g, '-')}`,
        physicianUserId: 'SYSTEM',
        name: panel.name,
        type: panel.type,
        items: panel.items,
        isGlobal: true
      }
    });
    console.log(`  ✓ Investigation Template: ${panel.name}`);
  }

  console.log('[Seed] ✅ Phase V1 seeding complete.');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
