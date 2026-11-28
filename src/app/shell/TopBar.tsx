import { BrandMark } from '../../components/BrandMark';
import { MainNavigation } from './MainNavigation';
import { SessionUser } from './SessionUser';
import { ShellContainer } from './ShellContainer';

export function TopBar() {
  return (
    <header className="pt-4 sm:pt-6">
      <ShellContainer>
        <div className="shell-inset flex flex-wrap items-center justify-between gap-x-8 gap-y-2 rounded-xl bg-oglab-green py-3">
          <BrandMark />
          <div className="order-last w-full xl:order-none xl:w-auto">
            <MainNavigation />
          </div>
          <SessionUser />
        </div>
      </ShellContainer>
    </header>
  );
}
