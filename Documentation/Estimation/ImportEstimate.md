# Functionality – Logic of Import Estimate

**IMPORT Estimate** is on the Estimation screen, immediately to the right of **IMPORT**. It can be used by SuperAdmin, Organisation Admin, and user category 3. For every other role the button stays disabled.

This import reads an exported text folder. It does not open the Civil Estimate database.

## The folder

The folder name must be `ExportedWorks_<work code>_<dd-Mon-yy-hh-mm-ss>`.

These files must all be present:

- `AEMWORK.txt`
- `AEMSUBWORK.txt`
- `AEMMEASUREMENT.txt`
- `AEDMEASUREMENT.txt`
- `HEADER.txt`
- `ABSTRACT.txt`

If any file is missing, the screen says **Unable to proceed, the Folder has incomplete Files** and stops when OK is clicked. Nothing is written.

## Before anything is saved

1. The screen says **Select the Folder to be Imported …..**
2. It then shows a bold line, built from `HEADER.txt`: the user name, organisation, and city, followed by **have decided to IMPORT the work**.
3. The work name and each sub-work name are shown.
4. **Cancel** writes nothing and says **You have decided to Quit the IMPORT**.
5. **OK** writes the work, sub-works, abstract items, and measurements together. If the write fails, none of those records are kept.

## What is written

- The work name comes from `AEMWORK.txt`. The signed-in user owns the work. The project is left blank.
- Remarks are `Work Imported by -` followed by the user, organisation, and city, and then the import time in India time.
- Sub-works come from `AEMSUBWORK.txt`, numbered in file order, and are linked to the new work.
- Abstract items follow the same matching used by **IMPORT**. The item number in the export is matched to the online item. The abstract description from `ABSTRACT.txt` is added to any item that cannot be matched.
- An item that is not in the online software is skipped. The message is: **The ITEMNO {number} -- {page reference} {description} could NOT be imported since this item does not exist in the online Software.**
- Measurements come from `AEDMEASUREMENT.txt`. A calculation that uses only multiplication is split into Number, Length, Breadth, and Height. Any other calculation is stored in Number. The quantity is stored separately.

## When it finishes

The screen says **Works and Sub Works are Created and Items - Measurements inserted in respective tables**, then either **With NO Issues,** or **With Following Issues,** and lists each skipped item.
