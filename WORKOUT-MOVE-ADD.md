# Quiet Spaces v0.2.5 — Small Sick day control and easy workout scheduling

## Sick day journal option
- Replace the large green Sick day card with a small checkbox, subtle text and a 16 px **thermometer SVG line icon**.
- No emoji, full-width card or explanatory text in the entry editor.
- All sick-day behavior is preserved: optional routines, no workout on a marked sick day, notification suppression and private encrypted date flags.

## Exercise → Move workout / Add a workout
The Exercise tab has two immediate actions and a target-date picker.

**Move this workout**
1. Select the source date in the Exercise date toolbar.
2. Press **Move this workout**. This also works if the source is marked Sick day: the paused underlying workout can be moved.
3. Choose a destination date and press **Move workout**.
4. The source date becomes a rest day; the workout is assigned to the target date. The usual weekly plan is not changed.

**Add a workout**
1. Press **Add a workout**.
2. Choose Strength A, Strength B or Yoga, and select a date.
3. Press **Add workout**. The original date and your normal weekly plan are unchanged.

For a target date already containing a workout, Quiet Spaces asks for confirmation before replacing that day's scheduled session (its completed exercise history is never deleted). Sick target dates are not accepted. **Restore usual schedule for this day** removes the date-specific adjustment.

For your illness week, one useful sequence is to move Thursday December 3's Strength B session to Saturday December 5, then move Monday November 30's paused Strength A session to Thursday December 3. This avoids changing the normal weekday schedule. The two changes can be made directly from the Exercise tab without editing your global preferences.

## Data integrity and updates
- Both moves and additions are stored in the existing `routines.workoutOverrides` map in the encrypted journal vault. The underlying Monday/Thursday weekly strength plan is preserved.
- The action saves through the existing encrypted IndexedDB vault, and updates pending native notifications.
- On a failed save, prior overrides are restored in memory and an error message is shown.
- No new native plugins or Android permissions: a web-only OTA release, v0.2.5.

## Tests
- `tests/workout-transfer.test.mjs`: moving to a new date, moving from a sick date, adding, conflicts, confirmation and restoring the usual plan.
- `tests/sick-days.test.mjs`: compact accessible control and existing sickness behavior.
- Existing Progress, Meditation and Local Notifications regression tests.
- Android build and Capgo OTA ZIP/manifest smoke test in GitHub Actions.
