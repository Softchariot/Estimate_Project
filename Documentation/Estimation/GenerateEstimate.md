# Functionality – Logic of Generate Estimate

**Generate Estimate** builds the rate for the selected work. The click itself mostly loads the panel. The tables change when you save the three steps that follow.

The button stays disabled until a work is selected. The sub-work on the screen is not used. Every abstract item on the work is included. A wait message stays up until the load finishes.

## 1. Opening the panel

The screen refuses a missing work, and a work marked for deletion. It then does two writes before showing the panel:

- It deletes a row in **WorkStandardAddition** when that SSR region no longer has any abstract item on the work.
- If a saved addition no longer matches a master addition by description and percentage, it clears **ApplyLabourCess** and **LabourCess** on that row.

Nothing else is written at this point. **WorkLead**, **WorkMaterial**, and **FinalRate** are left as they are.

The panel is filled from the work’s abstract items:

- One standard-addition row for each SSR region on those items. The choices are the master additions for that region and for the SSR years used by the items. A previously saved addition is selected again when its description and percentage still match. **Apply for Lead** defaults to yes.
- One lead row for each material that appears as a rate-analysis component of those items and whose **MaterialLoadFactor** is greater than 0. Saved quarry, kilometres, remarks, and lead are shown when they already exist. If kilometres are present, the lead amount is calculated again.

If the work has no additions and no such materials, the panel still opens and says so.

**Lead amount.** The work’s creation date picks the cost-per-trip schedule: the manual schedule when the material is manual, otherwise the normal schedule. The rate for the entered kilometres is interpolated. Lead is that cost divided by the material load factor. A missing material, a missing schedule, or a zero load factor leaves the lead blank.

## 2. Save Standard Additions

This replaces every **WorkStandardAddition** for the work. Existing rows are deleted, then one row is inserted for each region where a description and percentage were chosen. A region left blank is not saved. If every region is blank, confirming the save clears all standard additions for the work.

Each saved row stores the region, description, percentage, whether the percentage applies to lead, and labour cess. Labour cess is stored only when it is set to Yes, and then a percentage is required. Otherwise cess is stored as not applied.

After this save, **Save / Update Lead Details** is enabled. If the work has no lead materials, that step is treated as already done and work material can be populated next.

## 3. Save / Update Lead Details

Every lead row must have kilometres. The screen then deletes all **WorkLead** rows for the work and inserts them again.

Each new row stores the work, material, the material’s unit, quarry name, remarks, kilometres, and the lead amount. If the lead amount is blank, it is calculated with the same cost-per-trip rule. A material with no unit, or a lead that cannot be calculated, stops the save and keeps the previous lead rows.

The panel is loaded again after a successful save, without clearing the steps already completed.

## 4. Populate / Update Work Material

This is the step that writes the estimate rates. It runs in one transaction.

It reads the saved standard additions and leads. A region with no saved addition is treated as 0 percent, lead not applied, and no labour cess.

All existing **WorkMaterial** rows for the work are deleted and built again. A material line is created only for a rate-analysis component whose material load factor is greater than 0. For each of those materials:

- Component quantity is the component figure times the material conversion factor.
- Amount is that quantity times the saved lead.
- **WorkMaterial** stores the work, sub-work, item, sequence, material, component, unit, kilometres, lead, and amount.

An item with at least one such material is marked as a rate-analysis item.

**WorkAbstract** is then rewritten for each item:

- Quantity is the sum of **WorkMeasurement.Quantity**.
- If measurements belong to measurement groups, the item is split into one abstract row with no group and one row per group that has measurements. A group row’s starting rate is the item completed rate increased by that group’s percentage.
- **FinalRate** and **RateString** are calculated from the completed rate, the addition, labour cess, and, for a rate-analysis item, the material lead total.
- Abstract rows for that item which are no longer needed are removed. Their measurements are moved onto the remaining row first.
- Sequences are numbered again from 1 inside each sub-work.

The rate rules are:

| Case | When | Final rate |
| --- | --- | --- |
| C1 | Region 1, not rate analysis, no cess | Completed rate plus the addition percent |
| C2 | Region 1, not rate analysis, with cess | Completed rate, cess deducted, then the addition percent, with cess described as added back |
| C3 | Region 2, not rate analysis, no cess | Completed rate multiplied by the saved factor |
| C4 | Region 2, not rate analysis, with cess | Cess deducted, then multiplied by the factor |
| C5 | Any other region, not rate analysis | Completed rate unchanged |
| C6 | Rate analysis, lead applied, no cess | (Completed rate + lead total) increased by the addition percent |
| C7 | Rate analysis, lead not applied, no cess | Completed rate + lead total + addition percent of the completed rate only |
| C8 | Rate analysis, lead applied, with cess | Completed rate + lead total, then the addition percent on the cess-reduced rate plus the lead total |
| C9 | Rate analysis, lead not applied, with cess | Completed rate + lead total + addition percent of the cess-reduced rate |

A group row uses the group-adjusted completed rate in the same rule, and the rate text notes the group percentage.

## What the button does not change

Generate Estimate does not download a report, does not insert measurements, and does not change the selected work. Master item rates stay as they are. Only the work’s own **FinalRate** and **RateString** are replaced, and only when work material is populated.
