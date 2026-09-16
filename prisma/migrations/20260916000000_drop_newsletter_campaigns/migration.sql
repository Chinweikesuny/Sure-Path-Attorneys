-- Drop the newsletter campaign feature (Phase 23/24 removal).
-- Tables first, then the enum types they referenced.
DROP TABLE "campaign_recipients";
DROP TABLE "campaigns";
DROP TYPE "CampaignStatus";
DROP TYPE "CampaignRecipientStatus";