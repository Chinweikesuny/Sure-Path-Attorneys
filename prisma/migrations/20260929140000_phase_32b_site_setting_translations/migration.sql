-- Phase 32b: localized prose for the singleton site settings row.
--
-- Only prose columns are translated. contactPhone / contactEmail /
-- contactCareersEmail and the social handles are intentionally omitted: a
-- phone number or email address is identical in every language, and translating
-- them would risk corrupting `tel:` and `mailto:` links.
CREATE TABLE "site_setting_translations" (
    "id" TEXT NOT NULL,
    "siteSettingId" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "tagline" TEXT,
    "description" TEXT,
    "businessHours" TEXT,
    "contactAddress" TEXT,
    "legalDisclaimer" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "site_setting_translations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "site_setting_translations_siteSettingId_locale_key" ON "site_setting_translations"("siteSettingId", "locale");

CREATE INDEX "site_setting_translations_locale_idx" ON "site_setting_translations"("locale");

-- AddForeignKey
ALTER TABLE "site_setting_translations" ADD CONSTRAINT "site_setting_translations_siteSettingId_fkey" FOREIGN KEY ("siteSettingId") REFERENCES "site_settings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
