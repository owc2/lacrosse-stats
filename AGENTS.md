# Project instructions

Preserve the security, privacy, truthful-content, and accessibility baseline in SECURITY.md on every edit. These instructions apply to all files and generated code.

- Keep edits focused. Search with rg and read only relevant files. Batch reads, reuse results, and use local deterministic checks. Do not launch agents, add AI calls, or run broad repeated audits for routine edits.
- Keep credentials server-side and out of Git, build output, logs, and browser bundles. Public database keys are safe only with tested server-side authorization and row policies. Rotate exposed secrets before considering coordinated history cleanup; never rewrite history silently.
- A public demo must use fictional data. New accounts, APIs, databases, uploads, payments, analytics, and embeds require the corresponding controls and updated privacy terms before release. Client checks never replace server authorization, field allowlists, validation, parameterized queries, rate limits, bot protection, secure sessions, and password hashing by a maintained identity provider.
- Escape dynamic HTML, return only authorized fields, keep HTTPS/security headers, and check dependency advisories when dependencies change. Keep keyboard labels, focus, contrast, image alternatives, and reduced motion working.
- Do not invent company details, reviews, results, certifications, benchmarks, image rights, or refund promises. Label prototypes and illustrations. Check applicable jurisdiction and required business disclosures before commercial launch.
- Run the repository checks listed in SECURITY.md after relevant changes. Document anything unverified or inapplicable honestly. Update tests and notices when behavior changes; do not disable a guard to make CI pass.
