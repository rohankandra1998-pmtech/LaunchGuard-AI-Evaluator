import Image from "next/image";

export function PromptVersionsHeroIllustration() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none hidden h-36 w-[27rem] shrink-0 xl:block 2xl:w-[31rem]"
    >
      <Image
        src="/images/prompt-versions-hero.webp"
        alt=""
        width={1863}
        height={621}
        priority
        className="h-full w-full object-contain drop-shadow-[0_16px_20px_rgba(109,61,245,0.13)]"
      />
    </div>
  );
}
