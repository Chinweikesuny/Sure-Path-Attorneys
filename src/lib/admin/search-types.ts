export type AdminSearchItem = {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  badge?: string;
};

export type AdminSearchGroup = {
  key: string;
  label: string;
  href?: string;
  items: AdminSearchItem[];
};

export type AdminSearchResponse = {
  query: string;
  groups: AdminSearchGroup[];
};
