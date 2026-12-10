import { GoalNavigator } from "@/components/landing/goal-navigator";
import { LearningJourney } from "@/components/landing/learning-journey";
import { ValuePillars } from "@/components/landing/value-pillars";
import { CliQuickStart } from "@/components/portal/cli-quick-start";
import { HeroSection } from "@/components/portal/hero-section";

export default function PortalHomePage() {
  return (
    <>
      <HeroSection />
      <GoalNavigator />
      <LearningJourney />
      <ValuePillars />
      <CliQuickStart />
    </>
  );
}
