import { ArchitectureMap } from "@/components/portal/architecture-map";
import { CliQuickStart } from "@/components/portal/cli-quick-start";
import { HeroSection } from "@/components/portal/hero-section";

export default function PortalHomePage() {
  return (
    <>
      <HeroSection />
      <ArchitectureMap />
      <CliQuickStart />
    </>
  );
}
