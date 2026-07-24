import Image from "next/image";

export function WorkspaceProjectsHeroIllustration() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none hidden h-48 w-[30rem] shrink-0 lg:block xl:w-[34rem]"
    >
      <Image
        src="/images/workspace-projects-hero.webp"
        alt=""
        width={2103}
        height={748}
        priority
        className="h-full w-full object-contain drop-shadow-[0_18px_22px_rgba(109,61,245,0.18)]"
      />
    </div>
  );
}
