/**
 * Campaign Worker
 * 
 * Background processor for CRM campaigns.
 * Handles SMS and WhatsApp delivery via Twilio,
 * tracking delivery status for each recipient.
 *
 * Usage (from CRM route):
 *   const { processCampaign } = require('../services/campaignWorker');
 *   processCampaign(campaignId, physicianUserId); // fire-and-forget
 */

const prisma = require('../lib/prisma');
const twilioService = require('./twilioService');

/**
 * Process a campaign — send messages to all resolved recipients.
 * Runs asynchronously; updates delivery status in real-time.
 */
async function processCampaign(campaignId, physicianUserId) {
    try {
        const campaign = await prisma.campaign.findUnique({
            where: { id: campaignId },
            include: { segment: true }
        });

        if (!campaign || campaign.physicianUserId !== physicianUserId) {
            console.error(`[CampaignWorker] Campaign ${campaignId} not found`);
            return;
        }

        // Mark as SENDING
        await prisma.campaign.update({
            where: { id: campaignId },
            data: { status: 'SENDING' }
        });

        // Get pending deliveries
        const deliveries = await prisma.campaignDelivery.findMany({
            where: { campaignId, status: 'PENDING' }
        });

        if (deliveries.length === 0) {
            console.log(`[CampaignWorker] No pending deliveries for campaign ${campaignId}`);
            await prisma.campaign.update({
                where: { id: campaignId },
                data: { status: 'COMPLETED', sentAt: new Date(), recipientCount: 0, deliveredCount: 0 }
            });
            return;
        }

        console.log(`[CampaignWorker] Processing ${deliveries.length} deliveries for campaign "${campaign.name}"`);

        let sentCount = 0;
        let failedCount = 0;

        for (const delivery of deliveries) {
            try {
                const personalizedMsg = campaign.messageTemplate
                    .replace(/\{\{patientName\}\}/g, delivery.patientName || 'Patient');

                if (campaign.channel === 'SMS' && delivery.phone) {
                    // Send SMS via Twilio
                    const result = await twilioService.sendMessage('SMS', delivery.phone, personalizedMsg);
                    await prisma.campaignDelivery.update({
                        where: { id: delivery.id },
                        data: {
                            status: 'SENT',
                            sentAt: new Date(),
                            externalId: result?.sid || null
                        }
                    });
                    sentCount++;

                } else if (campaign.channel === 'WHATSAPP' && delivery.phone) {
                    // Send WhatsApp via Twilio
                    const result = await twilioService.sendMessage('WHATSAPP', delivery.phone, personalizedMsg);
                    await prisma.campaignDelivery.update({
                        where: { id: delivery.id },
                        data: {
                            status: 'SENT',
                            sentAt: new Date(),
                            externalId: result?.sid || null
                        }
                    });
                    sentCount++;

                } else if (campaign.channel === 'IN_APP' && delivery.patientUserId) {
                    // In-app notification
                    const { createNotification } = require('./notificationService');
                    await createNotification({
                        userId: delivery.patientUserId,
                        type: 'CAMPAIGN_MESSAGE',
                        title: campaign.name,
                        message: personalizedMsg,
                        data: { campaignId }
                    });
                    await prisma.campaignDelivery.update({
                        where: { id: delivery.id },
                        data: { status: 'SENT', sentAt: new Date() }
                    });
                    sentCount++;

                } else {
                    // No valid channel/contact for this recipient
                    await prisma.campaignDelivery.update({
                        where: { id: delivery.id },
                        data: { status: 'FAILED', errorMessage: 'No valid contact for this channel' }
                    });
                    failedCount++;
                }

                // Rate limiting — 1 message per 100ms to avoid Twilio throttling
                if (campaign.channel !== 'IN_APP') {
                    await new Promise(r => setTimeout(r, 100));
                }

            } catch (err) {
                console.error(`[CampaignWorker] Delivery ${delivery.id} failed:`, err.message);
                await prisma.campaignDelivery.update({
                    where: { id: delivery.id },
                    data: { status: 'FAILED', errorMessage: err.message?.slice(0, 500) }
                }).catch(() => {});
                failedCount++;
            }
        }

        // Update campaign with final stats
        await prisma.campaign.update({
            where: { id: campaignId },
            data: {
                status: 'COMPLETED',
                sentAt: new Date(),
                recipientCount: deliveries.length,
                deliveredCount: sentCount
            }
        });

        console.log(`[CampaignWorker] ✅ Campaign "${campaign.name}" complete: ${sentCount} sent, ${failedCount} failed`);

    } catch (error) {
        console.error(`[CampaignWorker] Fatal error processing campaign ${campaignId}:`, error);
        // Mark campaign as failed
        await prisma.campaign.update({
            where: { id: campaignId },
            data: { status: 'FAILED' }
        }).catch(() => {});
    }
}

module.exports = { processCampaign };
