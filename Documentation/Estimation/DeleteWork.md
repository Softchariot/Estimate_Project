# Functionality – Logic of Delete Work

**DELETE WORK** is on the Estimation screen, to the left of **Copy Work**. The button is visible and usable for every signed-in user. What it does depends on the role.

## SuperAdmin

1. A window opens. Select an organisation, then a user. Works are listed only after both are chosen. The list is that user’s works from `MasterWork`, including works already marked for deletion, ordered by work name.
2. Choosing a work asks for confirmation. The warning says that the work’s sub-works, items, measurements, materials, leads, and standard additions will be permanently deleted.
3. Cancel leaves the work unchanged.
4. OK permanently deletes that work and its related records, in this order:

- Work measurement groups
- Work measurements
- Work materials
- Work leads
- Work standard additions
- Work abstract
- Sub-works
- The work itself

5. If any delete fails, the whole deletion is undone and the work remains. If it succeeds, the screen says the work has been deleted.

If the deleted work was the one selected on the Estimation screen, the work and sub-work selection is cleared and the work list is refreshed.

The server checks again that the signed-in user is SuperAdmin before the list is shown and again before anything is deleted.

## Every other user

The button uses the work already chosen in **Select Work**. If no work is selected, the screen says “Select Work first.”

Confirmation asks: “Do you really want to Delete the Work and its associated data”. **Cancel** leaves the work unchanged. **OK** continues.

OK updates only `MasterWork` and sets `MarkForDeletion` to true. Sub-works, items, measurements, materials, leads, and standard additions are not deleted.

A user can do this for a work they created. An Organisation Admin can also do it for a work created by a user in their organisation. The server checks the signed-in user before the update.

The work then leaves the Estimation list. It remains in Work Master with Mark for deletion set. The work and sub-work selection on the Estimation screen is cleared.

The screen then shows the name of the work followed by “has been Deleted”.
