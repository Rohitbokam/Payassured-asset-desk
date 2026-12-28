# Maintenance notes

## 2026-12-28 — offboarding and demo reliability

- Prevented employee offboarding while they still hold hardware; after releasing the devices the employee can be marked inactive. Both the demo and Flask API enforce this rule. The API locks the employee row during assignment and status changes.
- Fixed demo employee lookup by employee code and email. Reject invalid asset status changes and duplicate unassign operations instead of silently accepting them.
- Replaced the Pages workflow's source-code rewrite with a named Vite demo build, so the same UI source can be built and checked for both environments.
- Added regression tests and a dedicated PostgreSQL integration check in CI. See README for the reproducible scenario.

Verified locally: the Node demo suite and Python calculation suite. PostgreSQL integration tests require the dedicated test database; consult CI for actual results. This is an AI-assisted maintenance update, not evidence of production adoption.

### Follow-up browser smoke test

- Fixed a rendering crash discovered by opening employee details in the published demo: the previous empty result could render before the new fetch completed. Responses are now keyed to their query and refresh version.
- Added a visible employee search box, supporting name, employee code and email. Added tests covering stale results during selection and refresh.
