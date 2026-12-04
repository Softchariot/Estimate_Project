# Functionality – Logic of Copy Abstract

**Copy Abstract** is on the Estimation screen, immediately to the left of **IMPORT**. The button is visible to every user. It is enabled only for SuperAdmin, and only after a work is selected.

## What the button does

1. The selected work name is read.
2. A confirmation asks whether to create `Copy Of` that work name. Cancel stops, and nothing is written.
3. OK creates the copy in one step. If any part fails, nothing from the copy is kept.

The new work is stored as follows:

| Record | What is copied |
| --- | --- |
| Work | Name `Copy Of` plus the source name. Project is copied. The signed-in user owns the new work. Remarks are blank. It is not marked for deletion. Creation date is today. |
| Sub-works | Each sub-work that is not marked for deletion, with the same name and sequence. |
| Abstract items | Project, work, sub-work, item, sequence, and whether it is a rate-analysis item. |

**Final Rate** on each copied item is the item’s current completed rate, not the rate stored on the source abstract.

These fields are left blank on the copy:

- Rate string
- Quantity
- Comment
- Group
- Group percentage
- Group sequence

Measurements, leads, materials, and standard additions are not copied.

4. The screen says **Abstract Copy of Selected Work successfully created**, then refreshes the work list.

The server checks again that the signed-in user is SuperAdmin before the copy starts.
