import type { User } from 'firebase/auth';
import Fresh from './Fresh';
import Schedule from './Schedule';
import Supplies from './Supplies';
import type { View } from './types';

export default function Portal({ user, onOpen }: { user: User | null; onOpen: (view: View) => void }) {
  return (
    <>
      <h1 className="sr-only">今日</h1>
      <div className="grid items-start gap-4 pt-4 sm:gap-6 lg:grid-cols-2">
        <Schedule user={user} />

        <div className="grid gap-4 sm:gap-6">
          <Fresh user={user} onOpen={onOpen} />
          <Supplies user={user} />
        </div>
      </div>
    </>
  );
}
