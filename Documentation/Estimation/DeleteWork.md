# Functionality – Logic of Delete Work

**DELETE WORK** is on the Estimation screen, to the left of **Copy Abstract**. The button is visible to every user. It can be used only by SuperAdmin. For every other role it stays disabled.

## What the button does

1. A window opens to select an organisation.
2. After an organisation is chosen, its works are listed as `(User Name) Work Name`.
3. Choosing a work asks for confirmation. The warning states that the work’s sub-works, items, measurements, materials, leads, and standard additions will be permanently deleted.
4. Cancel leaves the work unchanged.
5. OK deletes that work and its related records, in this order:

- Work measurement groups
- Work measurements
- Work materials
- Work leads
- Work standard additions
- Work abstract
- Sub-works
- The work itself

6. The screen then says the work has been deleted.

If the deleted work was the one selected on the Estimation screen, the work and sub-work selection is cleared. The work list is refreshed.

The server checks again that the signed-in user is SuperAdmin before anything is deleted.
