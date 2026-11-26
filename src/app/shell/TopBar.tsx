import { BrandMark } from './BrandMark';
import { MainNavigation } from './MainNavigation';
import { ProfilePlaceholder } from './ProfilePlaceholder';
import { ShellContainer } from './ShellContainer';

export function TopBar() {
  return (
    <header className="pt-4 sm:pt-6">
      <ShellContainer>
        <div className="shell-inset flex flex-wrap items-center justify-between gap-x-8 gap-y-2 rounded-xl bg-oglab-green py-3">
          <BrandMark />
          <div className="order-last w-full lg:order-none lg:w-auto">
            <MainNavigation />
          </div>
          <ProfilePlaceholder />
        </div>
      </ShellContainer>
    </header>
  );
}
