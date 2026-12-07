# Quiet Spaces v0.2.4 — Sick days, flexible workouts and activity icons

## What changed

- **Journaling → Sick day**: a checkbox associated with the selected journal date. You can check it for a past day, even without writing any title, body or mood. It is saved in the existing **encrypted** journal entry as `sick: true`. No medical details are required.
- **Progress calendar**: replaces tiny colored dots with compact, accessible symbols:
  - 📖 Journal (an entry written)
  - 💪 Exercise (at least one exercise marked done)
  - 🧴 Skincare / haircare (at least one application marked done)
  - 🪷 Meditation (at least one duration recorded)
  - 🤢 Sick day (the journal sickness checkbox is checked)
- **Sick days** are displayed in the calendar even without journal text or other activity. They get a separate monthly total and do not count toward the *active days* total by themselves. Other logged activity remains displayed if completed during a sick day.
- **Sick day → workouts removed**: the Exercise tab shows `Sick day · Rest & recover` with no workout to complete, regardless of the normal day or an override. Existing exercise completion history remains intact.
- **Other routines optional**: self-care tasks can still be marked done or skipped if you want, but an unmarked application on a sick day displays `Optional · Sick day` rather than `Missed`.
- **Android reminders**: for dates marked sick, neither the AM/PM routine reminders nor the workout reminder is scheduled. Updating the flag triggers resynchronization of pending native notifications while the application is active.

## One-off workout shifts

Under **Exercise → Workout for this date**, choose one of `Use normal weekly plan`, `Strength A`, `Strength B`, `Yoga`, or `Rest / recovery day`. This changes only the date shown in the routine date toolbar. It does **not** change your ongoing Monday/Thursday strength or yoga day preferences.

Example based on your recent illness:

| Day | Action |
|---|---|
| Sunday, November 29, 2026 | Check Sick day in Journaling |
| Monday, November 30, 2026 | Check Sick day; scheduled strength is suppressed |
| Tuesday, December 1, 2026 | Check Sick day; yoga is suppressed |
| Wednesday, December 2, 2026 | Optionally check Sick day if you still consider it an illness/rest day |
| Thursday, December 3, 2026 | In Exercise, choose **Strength A** |
| Saturday, December 5, 2026 | In Exercise, choose **Strength B** |

These are suggested actions, **not prefilled personal medical records**. Quiet Spaces makes no assumption about when you were well enough to return to training. Workouts remain optional on all days and should resume based on recovery rather than a target schedule.

## Privacy and backup compatibility

- All sick days and date-specific workout overrides remain inside the existing encrypted vault and encrypted backup file. No cleartext health data or notes are uploaded to GitHub, the OTA server or any external service.
- `vault.version: 1` and `routines.version: 1` are unchanged.
- Old entries without `sick` are interpreted as not sick. Old routines without `workoutOverrides` start with an empty map.
- Invalid override dates or values are ignored while validating restored encrypted routines.
- No journal, routine, or workout history is erased when marking a day sick, clearing a sick flag, or moving a workout.

## OTA and testing

This feature can be delivered as **v0.2.4 OTA** to the existing Capacitor Android APK. It needs no new native plugins or Android permissions.

Regression checks:
- `npm run test:sick-days`: encrypted journal entry migration, empty sick-only dates, progress stats, per-day overrides and notification suppression.
- `npm run test:progress`: meditation and calendar history.
- `npm run test:notifications`: consent-based Android scheduling.
- The Android CI workflow also verifies JavaScript parsing, the APK build and OTA ZIP checksum/manifest preparation.

To use the update: **Settings → Reminders & exercise → About & updates → Check for updates → Update now**, then unlock the journal.
