import Image from "next/image";

export function BrandLogo() {
  return (
    <Image
      src="/brand/launchguard-logo.png"
      alt=""
      width={36}
      height={36}
      priority
      className="h-9 w-9 shrink-0 object-contain"
    />
  );
}
