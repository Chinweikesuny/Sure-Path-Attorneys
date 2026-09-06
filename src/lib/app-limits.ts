/**
 * Shared, authoritative upper bounds for public form fields.
 *
 * Server actions enforce these limits on every submission; client inputs carry
 * matching `maxLength` attributes for convenience only. Keeping them in one
 * plain module keeps them importable by unit tests without bundling server code.
 */

export const APP_LIMITS = {
  /** Public job application form (admin/application-form mirrors these). */
  application: {
    fullName: 200,
    email: 254,
    phone: 40,
    coverLetter: 5000,
  },
  /** Public contact/enquiry form (admin/enquiry-form mirrors these). */
  contact: {
    name: 120,
    email: 254,
    phone: 40,
    subject: 200,
    message: 5000,
  },
} as const;