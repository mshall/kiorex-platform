# Reference catalogue fixtures: TEST ONLY

Every row in this folder is SYNTHETIC and labelled TEST. None of it is, or may ever be presented as, the national medicine list or the LOINC table. The fixtures exist for automated tests and are imported
only with the licence code `TEST_FIXTURE`, which the platform refuses outside a test run (`NODE_ENV=test` or `REFERENCE_ALLOW_TEST_FIXTURE=true` on a private test stack). They are never shipped as content.
Registration numbers, GTINs and LOINC-shaped codes here carry valid check digits only so that the validators can be exercised; they identify nothing.

Contracts 1.70.0 adds `TEST-radplaybook-v1.csv` (LOINC-shaped TEST codes and fake RPID990xxx identifiers, not the Radiology Playbook) and `TEST-dental-v1.csv` / `TEST-dental-bad.csv` (KXD-9xxx TEST codes, not a dental procedure list).
