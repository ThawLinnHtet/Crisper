# Check Crisper’s motion on a phone

Follow [local setup](../README.md#run-locally) with the demo provider. Use a test account and a sample photo. The demo provider returns fixed ingredients. Check both themes.

| Action | Expected result |
| --- | --- |
| Step through onboarding and open an empty pantry | The tomato changes expression. Leave the app and return to check that the idle loop resumes. |
| Open Sign in and Create account. Tap each field, use Next, and dismiss the keyboard twice. | Next focuses Password. The focused field stays above the keyboard and the actions are reachable by scrolling. Dismissal restores the layout without a gap. |
| Collapse Add item and tap Ingredient. Switch to Expiry date. Repeat in a scan correction. | The sheet expands. The header clears the focused input and the save action is reachable with the keyboard open. |
| Type in the shopping list and profile name fields | The floating tabs hide during input. Add and Save name are reachable. Dismissing the keyboard restores navigation. |
| Allow camera access, then scan or choose a photo | The camera frame sweeps while active. Review lists candidate ingredients and leaves low-confidence entries unchecked. Outlines appear only for valid coordinates returned by the provider. |
| Change the selection and confirm | After a successful save, chips travel toward Pantry. The pantry briefly highlights saved entries. The red badge counts items due within three days. |
| Scan duplicate foods with conflicting counts, then review a suggested date | Duplicates start unchecked with no disputed count. A suggested date requires acceptance in the editor. Add missing items or retry the photo if needed. |
| Save without a date, then add and clear one | The item appears under Date unknown without a ring or a reminder. Setting a date changes its group. Clearing it restores Date unknown after sync. |
| Disconnect the API during a test scan | Check the error feedback and the retry and manual entry controls. Restore the connection before retrying. |
| Edit an expiry date, then scroll down and up | Check the ring, remaining days, group and badge. The tab bar hides on downward scroll and returns on upward scroll or at the end. |
| Drag a recipe a short distance, then past the threshold | A short drag springs back. Swipe right to save or left to skip. Check the next card and the Saved tab. Save and Skip also work by tap. |
| Open a recipe from Recipes and from Saved | The dish expands into the detail header. Drag the handle between 40% and 90% height. The arrow changes height and Close dismisses the sheet. |
| Scroll to “I cooked this” and tap it | The ingredient checklist starts at the top. Only checked items should be marked as used on confirmation. |
| Save a recipe and check off a shopping item | Look for the bookmark reaction, confirmation toast and checked state. A slow content load should show a placeholder after 300 ms. |
| Enable reduced motion, then repeat | Loops stop. Use buttons for swipes and sheet heights. The recipe artwork and scan results appear without travel. Toggle haptics off separately and verify that feedback stays silent. |

Repeat the keyboard checks at 130% text size. Check the top and bottom edges with gesture navigation and Android's three-button navigation.

Use a physical device to check camera permissions, vibration, one-handed gestures, screen reader labels and increased text size. Profile a release build on a mid-range Android phone before making frame-rate claims. Browser previews can verify layout and transitions, but cannot establish those device results.
