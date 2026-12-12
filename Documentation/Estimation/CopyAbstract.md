# Functionality – Logic of Copy Work

**Copy Work** is on the Estimation screen, immediately to the left of **IMPORT**. The button is visible and usable for every signed-in user after a work is selected.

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

After the abstract rows are written, the source work’s other records are copied onto the new work:

- Each measurement in `WorkMeasurement` is copied onto the matching abstract line. Description, quantity, remarks, number, length, breadth, height, sequence, and measurement group are copied. The new rows point at the copied abstract.
- Each lead in `WorkLead` is copied, with the same material, lead, unit, quarry, remarks, and distance.
- Each material in `WorkMaterial` is copied onto the matching sub-work, with the same item, sequence, component, unit, lead, amount, and remarks.
- Each standard addition in `WorkStandardAddition` is copied, with the same region, description, percentage, lead flag, and labour cess.

4. The screen says **Copy of Selected Work successfully created**, then refreshes the work list.

A user can copy a work they created. An Organisation Admin can also copy a work created by a user in their organisation. SuperAdmin can copy any selected work. The server checks the signed-in user before the copy starts.
