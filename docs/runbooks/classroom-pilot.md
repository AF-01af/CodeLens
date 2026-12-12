# Classroom pilot

## Rehearse on a separate database

Use the same deployment and database from both browsers. Start PostgreSQL and the web app with the documented development command. Seed demo accounts only on a disposable development deployment. Keep the database running while seeding.

Sign in as student-a and student-b in separate browser profiles. Each student saves a distinctive multiline draft, closes the profile, signs in again and submits the restored code. Each reviews the other's work. Save a range comment, refresh, finalize and open the received feedback as its author. Check that the professor sees both students covered and that draft content stays private. Repeat with the network disconnected during a save and with another tab holding an older revision.

For a rubric assignment, save points 3/4, 0/3 and 2/3 privately. The author should see no grade until publication. Increase the first score privately. The author should still see 5/10. Preview and publish again to expose 6/10.

Before upgrading a shared deployment, restore its backup to a separate database, record counts of submissions and reviews, apply the new migrations and compare counts and representative text. Confirm existing grades and feedback with the instructor before opening the upgraded site to students.

## Classroom sign-off

Record the deployment owner, support contact, backup location and instructor-approved sign-in and AI data-sharing choices. Keep the optional runner unconfigured until its operator verifies isolation, disabled outbound networking, time and memory limits, and bounded output in the independent runner environment. Record a successful run in each offered language, a syntax error and a timeout. Have the instructor assess hints on course examples for accuracy and excessive solution detail.

Ask two students unfamiliar with the interface and one instructor to attempt the exchange without coaching. Record completion time, where each person hesitated, whether they recovered from a failed save, and whether they could find the exact lines behind the feedback. Record feedback without copying student source or private review text. Use the pilot to decide whether to add email delivery, threaded replies or automatic allocation.
