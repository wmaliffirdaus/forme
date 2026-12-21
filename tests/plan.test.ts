import { describe, expect, it } from 'vitest';
import { db } from '../src/lib/db';
import { completeOnboarding } from '../src/lib/plan';
import type { Profile } from '../src/domain/types';

const USER = '22222222-2222-2222-2222-222222222222';
const TS = '2026-12-21T08:00:00.000Z';
const profile: Profile = {
  id: USER, user_id: USER, created_at: TS, updated_at: TS, deleted_at: null, display_name: 'Sam',
  experience: 'returning', goals: ['Build strength'], equipment: ['dumbbells', 'machines', 'cables', 'bodyweight'],
  training_days: [1, 4, 6], units: 'kg', theme: 'dark', reminders: false, onboarded: true
};

describe('onboarding', () => {
  it('saves the profile and one plan, queued for upload', async () => {
    await completeOnboarding(profile, '2026-12-21');
    expect((await db.profiles.get(USER))?.onboarded).toBe(true);
    expect(await db.programs.count()).toBe(1);
    expect(await db.program_workouts.count()).toBe(3);
    const queued = await db.outbox.count();
    expect(queued).toBe(1 + 1 + 3 + (await db.program_exercises.count()));
  });

  it('running it again does not create a second plan', async () => {
    await completeOnboarding(profile, '2026-12-21');
    expect(await db.programs.count()).toBe(1);
  });
});
