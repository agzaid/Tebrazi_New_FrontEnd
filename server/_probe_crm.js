
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.campaignDelivery.createMany({ data: [{campaignId:'x', clinicPatientId:'y', patientUserId:null, patientName:'n', phone:'123', status:'PENDING'}], skipDuplicates: true })
  .then(r => console.log('NO_VALIDATION_ERROR', JSON.stringify(r)))
  .catch(e => console.log('ERRTYPE=' + e.constructor.name, '\nMSG=' + String(e.message).slice(0, 700)))
  .finally(() => p.$disconnect());
