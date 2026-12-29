# Authenticated payment recovery

Future Wix Pricing Plans orders may remain PENDING after an eCommerce payment succeeds. A Pricing Plans status or list price is insufficient proof.

The import worker now searches eCommerce orders for the exact member and released plan, checks cycle and initial submission, and corroborates the subscription billing ID, transaction ID, currency and actual paid amount using authenticated read APIs. MEMBER uses the recurring four-week contract; FLEX requires one four-week nonrenewing billing cycle. Search Orders is a read-only POST; payment, refund and cancellation mutation paths remain excluded from the private app transport.

Recovered payment identities are stored with source `authenticated_api`, without claiming signed webhook delivery. Processed and review-state paid notices are checked hourly by the existing five-minute cloud worker, with new pending notices taking priority. Full refunds must match the original transaction and succeeded refund totals. The actual refund ID is the idempotency key. A later payment updatedDate retains the first journal timestamp after all financial identity fields match.

The journal retains original paid events and original entitlement amounts. Full refunds update net booking revenue, cancel the affected entitlement and reservation, and block future attendance access. No participant, attendance or BEAT-OUT rows are deleted. Refunds are marked processed within the existing journal trigger, so the positive enrollment worker cannot re-enroll them.

Verification: regression suite, isolated SQL/worker/course-list flow, repeated refund processing, retained nonempty attendance and BEAT-OUT histories, and isolated replay of the actual first TRAIN FLEX Monday and TRAIN MEMBER Wednesday purchases. Private snapshots remain under `.local-tools`, outside git. No purchases, charges, refunds or Wix configuration changes are issued by these checks.

Emergency stop: existing model gates remain active; `WIX_ECOM_RECOVERY_DISABLED=true` disables discovery after redeployment. The additive migration replaces only three existing invoker functions and adds one index, retaining their restricted service-role execution rights.
