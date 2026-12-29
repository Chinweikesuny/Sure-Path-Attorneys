/**
 * Static image module declarations. next-env.d.ts is generated locally and is
 * intentionally gitignored, so keep these declarations in source control for
 * clean CI typechecks that run before next build.
 */
declare module "*.jpg" {
  import type { StaticImageData } from "next/image";
  const image: StaticImageData;
  export default image;
}
declare module "*.jpeg" {
  import type { StaticImageData } from "next/image";
  const image: StaticImageData;
  export default image;
}
declare module "*.png" {
  import type { StaticImageData } from "next/image";
  const image: StaticImageData;
  export default image;
}
declare module "*.webp" {
  import type { StaticImageData } from "next/image";
  const image: StaticImageData;
  export default image;
}
