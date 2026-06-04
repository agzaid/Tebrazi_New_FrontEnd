const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    const omar = await prisma.user.findFirst({ where: { displayName: { contains: 'Omar' } } });
    console.log('Omar userId:', omar.id);

    const phys = await prisma.physicianProfile.findUnique({ where: { userId: omar.id } });
    console.log('PhysicianId:', phys.id);

    // Simulate the exact same query the API does
    const clinicId = '85544fd1-b18a-4b2c-8859-1c17409d1625';
    
    const where = { physicianId: phys.id };
    where.clinicId = clinicId;
    
    console.log('\nQuery WHERE:', JSON.stringify(where));

    const appointments = await prisma.appointment.findMany({
        where,
        include: {
            clinic: { select: { name: true, address: true, phone: true } },
            physician: {
                select: { specialty: true, user: { select: { displayName: true } } }
            },
        },
        orderBy: { appointmentDate: 'asc' }
    });

    console.log(`\nResults: ${appointments.length} appointments`);
    appointments.forEach(a => {
        console.log(`  ${a.id} | ${a.status} | ${a.appointmentDate.toISOString()} | ${a.startTime} | clinic=${a.clinic?.name} | patient=${a.patientUserId}`);
    });

    // Also test without clinicId filter
    const allAppts = await prisma.appointment.findMany({
        where: { physicianId: phys.id },
        orderBy: { appointmentDate: 'asc' }
    });
    console.log(`\nAll appointments (no clinic filter): ${allAppts.length}`);
    allAppts.forEach(a => console.log(`  ${a.id} | ${a.status} | clinicId=${a.clinicId}`));

    await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });
