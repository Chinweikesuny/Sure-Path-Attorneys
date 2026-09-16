import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import { getAdminSettings } from "@/lib/admin/settings";
import { toFormValues } from "@/lib/admin/settings-form";
import { getPickerItem } from "@/lib/admin/media-picker";
import { isHeroPosition } from "@/lib/home/hero-positions";
import { heroSlides } from "@/components/home/hero-slides";
import { AdminPageHeader } from "@/components/admin/ui/admin-page-header";
import { AdminCard } from "@/components/admin/ui/admin-card";
import { SettingsEditor } from "@/components/admin/settings/settings-editor";
import type { CoverSlot } from "@/components/admin/settings/cover-images-section";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminSettingsPage() {
  const current = await requirePermission("SITE_SETTINGS_VIEW");
  const canEdit = hasPermission(current.admin.role, "SITE_SETTINGS_EDIT");
  const allowUpload = hasPermission(current.admin.role, "MEDIA_UPLOAD");
  const settings = await getAdminSettings();

  const logoItem = settings.logo.mediaId ? await getPickerItem(settings.logo.mediaId) : null;

  const heroSlots: CoverSlot[] = [];
  for (const slide of heroSlides) {
    if (!isHeroPosition(slide.id)) continue;
    const override = settings.heroImageOverrides.find((candidate) => candidate.position === slide.id) ?? null;
    const currentItem = override ? await getPickerItem(override.mediaId) : null;
    heroSlots.push({
      position: slide.id,
      eyebrow: slide.eyebrow,
      defaultImageUrl: slide.image.src,
      defaultAlt: slide.alt,
      current: currentItem,
      changedAt: override?.changedAt ?? null,
    });
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminPageHeader
        title="Site Settings"
        description="Manage site-wide content shown across the public site — branding, contact details, social profiles, the legal disclaimer and the homepage hero covers."
      />
      <AdminCard className="p-5 sm:p-8">
        <SettingsEditor
          initial={toFormValues(settings)}
          canEdit={canEdit}
          url={settings.url}
          locale={settings.locale}
          heroSlots={heroSlots}
          logoItem={logoItem}
          allowUpload={allowUpload}
        />
      </AdminCard>
    </div>
  );
}