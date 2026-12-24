# Grocery scan checks

The live test uses a QA account, shelf mode and public photos. Never include a private photo, session token or identifying receipt in Git. The scanner caps starts at ten per account per day and Groq can throttle requests before that. Include failures in reports and stop when the provider is busy.

## Reference photos

| Fixture | Source | Target foods |
| --- | --- | --- |
| bench-1 | [Fruit assortment](https://commons.wikimedia.org/wiki/File:Apples,_oranges,_bananas_and_mangoes.jpg) | Apple, orange, banana, mango |
| bench-2 | [Sliced vegetables](https://commons.wikimedia.org/wiki/File:Sliced_cucumbers_and_tomatoes.JPG) | Cucumber, tomato |
| bench-3 | [Produce crate](https://commons.wikimedia.org/wiki/File:Sorting_fresh_garlic_and_onions_in_a_wooden_crate.jpg) | Garlic, onion |
| fridge-cc0 | Existing local QA fixture `.local/fridge-cc0.jpg` | Egg, cheese, yogurt, juice, orange drink, flavored water |

Use the same 960 px photos in each run. Time each upload from the upload URL request through the first completed scan response, including upload and polling. This excludes camera processing and rendering. Store successful responses under the Git-ignored `.local` directory as `before-bench-1.json` etc. Each JSON object contains `ms` (elapsed milliseconds) and `rows` (the response's result array). Choose a fresh prefix for each run to prevent mixing results.

Run `node --require tsx/cjs apps/mobile/scripts/score-scans.cjs .local before` from the repository root. The script makes no network requests. It compares distinct target names, then matches remaining targets to one-tap corrections using the checked-out mobile code and empty correction history. A row can satisfy only one target. Reruns with different mobile versions may have different suggestions.

## Baseline before the scan changes

Three of four photos completed. The crate was throttled on both attempts. Fruit took 2,208 ms, sliced vegetables 2,113 ms and the fridge 4,114 ms. Ten of twelve target foods matched directly. The two missed targets were orange drink and flavored water. Eight other rows were outside the target set, including background items and uncertain guesses. They need manual review and are not automatically false positives.

This small, manually labeled sample measures target coverage only. It cannot establish the project's 85% accuracy goal. It does not score individual quantities, dates or real Myanmar packaging. Use independently labeled shelf and package photos for those checks.
