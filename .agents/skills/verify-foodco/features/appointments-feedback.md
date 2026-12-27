# Appointments and feedback

A user books a viewing for a free stall and the admin approves or rejects it; a user rates a stall; the admin deletes feedback with an undo countdown. Admin decisions and deletes use TanStack DB optimistic updates that commit after the undo window.

## Sub-features

- `appointment-book` user, stall dialog on `/dashboard/stall-availability`.
- `appointment-approve` / `appointment-reject` admin, `/dashboard/admin-appointment`.
- `feedback-send` user, `/dashboard/send-feedback`.
- `feedback-delete-undo` admin, `/dashboard/feedback`.

## How to get to it (user POV)

- User: sidebar `Stall availability` → a free stall card → `Make Appointment`; sidebar `Feedback` (send).
- Admin: sidebar `Stall appointments`; sidebar `Feedback`.

## Driving it

Preconditions: doctor OK, fresh seed (one feedback #1 on stall 1, no appointments).

- **journey-appointment.mjs.** As `user`: button `/^3 Vacant/` → dialog `Stall 3: Vacant` → button `Pick a date` → last enabled grid day → button `Make Appointment`. Expect `POST /api/notifications` 201 and a `"Notifications"` row `3||user@verify.test`. As `admin`: row `Verify User 3 I want to make appointment for Stall 3 …` → button `Approve`. Expect `POST /api/notifications/update-appoitmentStatus` 201 and the row becomes `3|t|user@verify.test`.
- **journey-send-feedback.mjs.** As `user`: first mood button in the form (happiness 4), combobox `Select Stall...` → option `Stall 2`, message textbox, button `Submit`. Expect `POST /api/feedbacks` 201 and a `"Feedbacks"` row `2|4|<message>`.
- **journey-feedback-delete.mjs.** As `admin`: button `Delete feedback 1`. Expect `DELETE /api/feedbacks/1` 200 once the undo window closes, and no `"Feedbacks"` row with id 1.

## Gotchas

- The server request for approve/reject/delete fires only when the undo window ends; wait for the response, not for the row to vanish from the UI (that happens instantly and proves nothing).
- In the appointment date popover, past days (and today) are disabled and clicking `Go to the Next Month` closes the popover, so the journey picks the last enabled day on show (a next-month outside day). It has no day to pick only when today is the last day of a month that ends on a Saturday.
- The four mood buttons are icon-only with no accessible name, and the message textbox is named by its placeholder (`This is awesoooome`) because its `Message` label is not associated.
